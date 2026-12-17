"use client";

import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function WhatsappLayout({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="integ.whatsapp">{children}</GuardaPlano>;
}
