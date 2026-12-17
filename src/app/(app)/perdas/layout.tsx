"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function PerdasLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="estoque.perdas">{children}</GuardaPlano>;
}
