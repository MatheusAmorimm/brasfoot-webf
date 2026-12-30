import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brasfoot Web — Gerenciador de Futebol",
  description:
    "Gerenciador de futebol leve para navegador com modo clássico e realista, calendário regionalizado e clima dinâmico.",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-BR" data-theme="dark">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

