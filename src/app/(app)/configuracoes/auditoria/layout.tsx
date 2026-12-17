"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function AuditoriaLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="equipe.auditoria">{children}</GuardaPlano>;
}
