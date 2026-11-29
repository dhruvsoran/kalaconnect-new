import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Login to KalaConnect — Access Your Account',
  description: 'Sign in to your कलाConnect account to manage orders, track shipments, or manage your artisan shop.',
  openGraph: {
    title: 'Login | KalaConnect',
    description: 'Sign in to your कलाConnect account.',
    url: 'https://www.kalaconnect.me/login',
    type: 'website',
  },
  alternates: {
    canonical: 'https://www.kalaconnect.me/login',
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
