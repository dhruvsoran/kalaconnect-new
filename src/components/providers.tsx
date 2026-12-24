'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ThemeProvider } from '@/components/theme-provider';
import { AuthClientProvider } from '@/auth';
import { Toaster } from '@/components/ui/toaster';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import CookieConsent from '@/components/cookie-consent';

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboardPage = pathname.startsWith('/dashboard');

  return (
    <AuthClientProvider>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <div className="fixed inset-0 -z-50 liquid-background" />
        {/* No backdrop-blur here: a 60px blur over an animated full-screen layer
            was the main cause of scroll jank and slow paints on phones */}
        <div className="fixed inset-0 -z-40 liquid-overlay" />
        
        <div className={cn(
          "relative z-10 flex flex-col min-h-screen",
          !isDashboardPage && "bg-transparent"
        )}>
          {!isDashboardPage && <div className="print:hidden contents"><SiteHeader /></div>}
          <main className="flex-grow">{children}</main>
          {!isDashboardPage && <div className="print:hidden"><SiteFooter /></div>}
          <div className="print:hidden"><CookieConsent /></div>
        </div>
        <Toaster />
      </ThemeProvider>
    </AuthClientProvider>
  );
}
