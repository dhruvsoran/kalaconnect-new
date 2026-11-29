import { NextResponse } from 'next/server';
import { getDb } from '@/lib/mongodb';
import { hashPassword } from '@/lib/password';
import { validatePassword } from '@/lib/password-validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateEmail, validateName, sanitizeInput, getClientIp } from '@/lib/validation';
import { createVerificationToken, sendVerificationEmail } from '@/lib/verification';

async function logAuth(level: string, message: string, details: string, extra?: Record<string, any>) {
  try {
    const db = await getDb();
    await db.collection('systemLogs').insertOne({ level, category: 'auth', message, details, ...extra, createdAt: new Date() });
  } catch (e) { /* silent */ }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { email, password, name, role } = body;
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) return NextResponse.json({ error: 'Missing fields' }, { status: 400 });

  if (!validateEmail(email)) {
    return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
  }

  if (name !== undefined && name !== null && name !== '' && !validateName(name)) {
    return NextResponse.json({ error: 'Invalid name format' }, { status: 400 });
  }

  const sanitizedEmail = sanitizeInput(email).toLowerCase();
  const sanitizedName = name ? sanitizeInput(name) : null;

  const clientIp = getClientIp(req);
  const rateLimitResult = await checkRateLimit(`register:${clientIp}`);
  if (!rateLimitResult.success) {
    logAuth('warn', 'Rate limit exceeded on registration', `IP: ${clientIp}`);
    return NextResponse.json(
      { error: 'Too many registration attempts. Please try again later.' },
      { status: 429, headers: { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(rateLimitResult.reset) } }
    );
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.valid) {
    return NextResponse.json({
      error: 'Password does not meet requirements',
      requirements: passwordCheck.errors,
    }, { status: 400 });
  }

  const db = await getDb();
  const users = db.collection('users');
  const existing = await users.findOne({ email: sanitizedEmail });
  
  if (existing) {
    logAuth('warn', 'Registration attempt with existing email', `Email: ${sanitizedEmail}`);
    return NextResponse.json(
      {
        error: 'This email is already registered. Please log in or reset your password.',
        alreadyRegistered: true,
      },
      { status: 409 }
    );
  }

  const allowedRoles = ['buyer', 'artisan'];
  const userRole = allowedRoles.includes(role) ? role : 'buyer';

  const hash = hashPassword(password);
  let res;
  try {
    res = await users.insertOne({
      email: sanitizedEmail,
      password: hash,
      name: sanitizedName,
      role: userRole,
      emailVerified: false,
      createdAt: new Date(),
    });
  } catch (e: any) {
    // Handle duplicate key error (race condition protection)
    if (e?.code === 11000) {
      logAuth('warn', 'Duplicate email registration blocked (unique index)', `Email: ${sanitizedEmail}`);
      return NextResponse.json(
        {
          error: 'This email is already registered. Please log in or reset your password.',
          alreadyRegistered: true,
        },
        { status: 409 }
      );
    }
    throw e;
  }

  const userId = res.insertedId?.toString?.() || '';

  if (userId) {
    try {
      const token = await createVerificationToken(userId, sanitizedEmail);
      await sendVerificationEmail(sanitizedEmail, token, sanitizedName || undefined);
    } catch (e) {
      console.error('Failed to send verification email:', e);
    }
  }

  const user = { id: userId, email: sanitizedEmail, name: sanitizedName, role: userRole, emailVerified: false };

  logAuth('success', 'New user registered', `Email: ${sanitizedEmail}, Role: ${userRole}, Name: ${sanitizedName || 'N/A'}`, {
    userId, userEmail: sanitizedEmail, userRole,
  });

  return NextResponse.json({
    message: 'Account created. Please check your email to verify your account.',
    needsVerification: true,
    // No session token until the email is verified (the verification link logs the user in)
    user,
  });
}
