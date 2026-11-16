import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { HrmProvider } from "@/lib/demo/store";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Quán Nướng · Nhân sự",
  description: "Xếp ca, chấm công, tính lương cho quán nướng Thái",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Nhân sự", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#1c1714",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body className={`${beVietnam.variable} antialiased`}>
        <HrmProvider>{children}</HrmProvider>
      </body>
    </html>
  );
}
