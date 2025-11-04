import "./globals.css";
import type { Metadata } from "next";
import { Share_Tech_Mono } from "next/font/google";

const shareTechMono = Share_Tech_Mono({
  subsets: ["latin"],
  weight: "400"
});

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head />
      <body className={shareTechMono.className}>{children}</body>
    </html>
  );
}

export const metadata: Metadata = {
  title: "Vent Horror",
  description: "Crawl the vents and survive the terror."
};
