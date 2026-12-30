import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PwaRegister } from "@/presentation/components/pwa-register";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brasfoot Web — Gerenciador de Futebol",
  description:
    "Gerenciador de futebol leve para navegador com modo clássico e realista, calendário regionalizado e clima dinâmico.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#10b981",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
