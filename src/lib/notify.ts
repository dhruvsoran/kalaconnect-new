// Server-only: small transactional emails (commissions, gifting enquiries).
// Everything user-written is HTML-escaped; sending is best-effort and never
// throws into the request that triggered it.
import { resend, SENDER_EMAIL } from '@/lib/resend';

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.kalaconnect.me').replace(/\/$/, '');

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Strip CR/LF so user text can't inject extra email headers via the subject. */
function oneLine(value: string, max = 120): string {
  return value.replace(/[\r\n]+/g, ' ').slice(0, max);
}

type Row = [label: string, value: unknown];

function layout(title: string, intro: string, rows: Row[], cta?: { label: string; path: string }): string {
  const body = rows
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#6b5a4e;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:6px 0;color:#2a1f1a;white-space:pre-line">${escapeHtml(v)}</td></tr>`)
    .join('');
  const button = cta
    ? `<p style="margin:24px 0"><a href="${SITE}${cta.path}" style="background:#B4411A;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(cta.label)}</a></p>`
    : '';
  return `<!DOCTYPE html><html><body style="margin:0;background:#FBF4EC;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:28px 20px">
    <p style="font-size:20px;font-weight:700;color:#B4411A;margin:0 0 16px">कलाConnect</p>
    <div style="background:#fff;border-radius:12px;padding:24px;border:1px solid #eadccb">
      <h1 style="font-size:18px;color:#2a1f1a;margin:0 0 8px">${escapeHtml(title)}</h1>
      <p style="color:#4a3b31;margin:0 0 12px">${escapeHtml(intro)}</p>
      <table style="border-collapse:collapse;font-size:14px">${body}</table>
      ${button}
    </div>
    <p style="font-size:12px;color:#8a7a6e;margin-top:16px">You are receiving this because of activity on your कलाConnect account.</p>
  </div></body></html>`;
}

export async function sendNotification(params: {
  to: string | null | undefined;
  subject: string;
  title: string;
  intro: string;
  rows?: Row[];
  cta?: { label: string; path: string };
}) {
  const to = typeof params.to === 'string' ? params.to.trim() : '';
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return;
  try {
    await resend.emails.send({
      from: SENDER_EMAIL,
      to,
      subject: oneLine(`${params.subject} · कलाConnect`),
      html: layout(params.title, params.intro, params.rows || [], params.cta),
    });
  } catch (e) {
    console.error('[notify] email failed:', (e as Error)?.message);
  }
}

/** Where internal alerts (gifting enquiries) go. */
export function teamInbox(): string {
  return process.env.TEAM_NOTIFY_EMAIL || process.env.ADMIN_NOTIFY_EMAIL || SENDER_EMAIL;
}
