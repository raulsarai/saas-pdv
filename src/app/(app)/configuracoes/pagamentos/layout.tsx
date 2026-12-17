"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function PagamentosLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="integ.pagamentos">{children}</GuardaPlano>;
}
