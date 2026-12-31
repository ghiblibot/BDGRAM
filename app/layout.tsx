import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BDGRAM — One App. Many Worlds.",
  description: "Connect, create, and explore with BDGRAM.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
