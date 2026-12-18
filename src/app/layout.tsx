import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import GuardaLogin from "./components/GuardaLogin";
import BarraSalvar from "./components/BarraSalvar";
import ModalConfirmacao from "./components/ModalConfirmacao";
import RastreadorLeads from "./components/RastreadorLeads";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PDV e Precificação",
  description: "Precificação, estoque e vendas para o seu negócio.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><Suspense fallback={<div className="min-h-screen bg-slate-100" />}><GuardaLogin>{children}</GuardaLogin><BarraSalvar />
        <ModalConfirmacao />
        <RastreadorLeads /></Suspense></body>
    </html>
  );
}
