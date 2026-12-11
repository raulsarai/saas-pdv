import type { ReactNode } from "react";
import { DadosProvider } from "../dados/DadosProvider";
import Shell from "../components/Shell";
import { InsumosProvider } from "../dados/InsumosProvider";

export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <DadosProvider>
      <InsumosProvider>
        <Shell>{children}</Shell>
      </InsumosProvider>
    </DadosProvider>
  );
}
