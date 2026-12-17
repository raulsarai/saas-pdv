"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function ReposicaoLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.reposicao">{children}</GuardaPlano>;
}
