import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KR Social Search — Çoklu Platform Video Arama",
  description:
    "YouTube, TikTok, Instagram ve X üzerinde Gemini (agy) destekli akıllı video arama paneli.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
