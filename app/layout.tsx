import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Surplus Funds Platform",
  description: "Verified foreclosure & tax-deed surplus leads with compliant claim packet generation",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <Link href="/leads" className="text-lg font-semibold tracking-tight text-slate-900">
              SurplusRecovery
            </Link>
            <nav className="flex items-center gap-6 text-sm font-medium text-slate-600">
              <Link href="/leads" className="hover:text-slate-900">
                Leads
              </Link>
              <Link href="/billing" className="hover:text-slate-900">
                Credits &amp; Billing
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
