"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function ComissoesLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="comissoes.modulo">{children}</GuardaPlano>;
}
