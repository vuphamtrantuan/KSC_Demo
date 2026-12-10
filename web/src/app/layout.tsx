import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";

const body = Inter({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "AVI Realty · Giám sát truyền thông",
  description: "Đề 05 MVP — broker social media monitoring",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={`${body.variable} h-full`}>
      <body className="min-h-full antialiased">
        <Suspense fallback={<div className="wrap">Đang tải…</div>}>
          {children}
        </Suspense>
      </body>
    </html>
  );
}
