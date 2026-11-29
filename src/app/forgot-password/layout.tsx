import type { Metadata } from 'next';

// Private / transactional page: keep it out of Google's index
export const metadata: Metadata = {
  title: 'Forgot Password',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
