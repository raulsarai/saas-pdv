"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function InsumosLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.insumos">{children}</GuardaPlano>;
}
