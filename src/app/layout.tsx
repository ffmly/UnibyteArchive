import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Tracking from "@/components/Tracking";

export const metadata: Metadata = {
  title: "Unibyte Archive",
  description: "Browse exam subjects by system, year, semester, and module.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`antialiased selection:bg-primary-800 selection:text-primary-50 bg-gradient-to-br from-primary-50/50 via-white to-white flex flex-col min-h-screen font-sans relative`}
      >
        <div
          className="fixed inset-0 z-0 pointer-events-none"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(127, 6, 121, 0.06) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(127, 6, 121, 0.06) 1px, transparent 1px),
              radial-gradient(circle 300px at 20% 20%, rgba(127, 6, 121, 0.1), transparent),
              radial-gradient(circle 500px at 80% 80%, rgba(127, 6, 121, 0.1), transparent),
              radial-gradient(circle 400px at 100% 40%, rgba(248, 109, 242, 0.03), transparent)
            `,
            backgroundSize: "60px 60px, 60px 60px, 100% 100%, 100% 100%, 100% 100%",
            animation: "blobFloat 20s infinite alternate ease-in-out",
          }}
        />
        <Navbar />
        <main className="flex-1 w-full flex flex-col relative z-10">
          <Tracking />
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
