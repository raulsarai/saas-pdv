"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function GoogleAgendaLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="integ.google_agenda">{children}</GuardaPlano>;
}
