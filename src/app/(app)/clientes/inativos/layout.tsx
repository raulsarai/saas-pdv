"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function InativosLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="cli.inativos">{children}</GuardaPlano>;
}
