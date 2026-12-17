"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../components/GuardaPlano";

export default function FidelidadeLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="cli.fidelidade">{children}</GuardaPlano>;
}
