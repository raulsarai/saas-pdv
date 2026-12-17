"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function PromocoesLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.promocoes">{children}</GuardaPlano>;
}
