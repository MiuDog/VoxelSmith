import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VoxelSmith — Custom Buildings for Minecraft",
  description:
    "Your shapes. A world of detail. Paint custom buildings and towns with simple procedural brushes and export directly to Minecraft.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-[#294a2b] selection:text-[#fff8e8]">
        {children}
      </body>
    </html>
  );
}
