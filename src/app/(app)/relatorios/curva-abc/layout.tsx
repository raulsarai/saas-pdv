import type { ReactNode } from "react";
import GuardaPlano from "../../../components/GuardaPlano";

export default function LayoutCurvaAbc({ children }: { children: ReactNode }) {
  return <GuardaPlano recurso="rel.curva_abc">{children}</GuardaPlano>;
}
