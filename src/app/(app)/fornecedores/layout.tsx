"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function FornecedoresLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.fornecedores">{children}</GuardaPlano>;
}
