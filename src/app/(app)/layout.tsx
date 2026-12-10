import type { ReactNode } from "react";
import { DadosProvider } from "../dados/DadosProvider";
import Shell from "../components/Shell";

export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DadosProvider>
      <Shell>{children}</Shell>
    </DadosProvider>
  );
}
