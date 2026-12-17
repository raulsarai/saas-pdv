"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function PapeisLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="equipe.papeis">{children}</GuardaPlano>;
}
