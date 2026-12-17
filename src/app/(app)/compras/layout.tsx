"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function ComprasLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.compras">{children}</GuardaPlano>;
}
