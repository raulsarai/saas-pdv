import type { ReactNode } from "react";
import "./admin-escuro.css";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="admin-escuro min-h-screen">{children}</div>;
}
