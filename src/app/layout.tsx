import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { UnscheduledCount } from "@/components/UnscheduledCount";
import { ResetDemoButton } from "@/components/ResetDemoButton";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PrintChart",
  description: "A dental PMS built around the 3D printer. Demo with synthetic data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
            <nav className="flex items-center gap-6">
              <Link href="/" className="font-semibold tracking-tight">
                PrintChart
              </Link>
              <Link href="/" className="text-sm text-slate-600 hover:text-slate-900">
                Patients
              </Link>
              <Link href="/schedule" className="text-sm text-slate-600 hover:text-slate-900">
                Schedule
              </Link>
              <Link href="/print-queue" className="text-sm text-slate-600 hover:text-slate-900">
                Print queue
              </Link>
              <Link href="/unscheduled" className="text-sm text-slate-600 hover:text-slate-900">
                Unscheduled
                <Suspense fallback={null}>
                  <UnscheduledCount />
                </Suspense>
              </Link>
            </nav>
            <div className="flex items-center gap-3">
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                Demo: synthetic patients only
              </span>
              <ResetDemoButton />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
