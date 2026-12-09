import type { Metadata, Viewport } from "next";
import { Bai_Jamjuree, Be_Vietnam_Pro, Mona_Sans } from "next/font/google";
import { Toaster } from "@/components/toast";
import { SwRegister } from "@/components/sw-register";
import "./globals.css";

const mona = Mona_Sans({ variable: "--font-mona", subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"] });
// Font chữ logo "GHIỀN THÁI" (đồng bộ với Figma: Logo v3)
const logoFont = Be_Vietnam_Pro({ variable: "--font-logo-face", subsets: ["latin", "vietnamese"], weight: ["800"] });
const bai = Bai_Jamjuree({ variable: "--font-bai", subsets: ["latin", "vietnamese"], weight: ["600"] });

export const metadata: Metadata = {
  title: { default: "Ghiền Thái · Nhân sự", template: "%s · Ghiền Thái" },
  description: "Xếp ca, chấm công, phiếu lương cho nhân viên Ghiền Thái",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Ghiền Thái", statusBarStyle: "default" },
  icons: { icon: "/brand/app-icon.svg", apple: "/brand/app-icon-180.png" },
};

export const viewport: Viewport = {
  themeColor: "#facc15",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body className={`${mona.variable} ${logoFont.variable} ${bai.variable} antialiased`}>
        <div className="relative mx-auto min-h-dvh w-full max-w-[480px] bg-muted shadow-[0_0_40px_rgba(0,0,0,0.06)]">{children}</div>
        <Toaster />
        <SwRegister />
      </body>
    </html>
  );
}
