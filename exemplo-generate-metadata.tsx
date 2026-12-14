// Cole este bloco no topo de src/app/catalogo/[endereco]/page.tsx
// Ajuste os nomes das colunas para os do seu banco.

import type { Metadata } from "next";
import { adminClient } from "@/server/supabase-admin";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ endereco: string }>;
}): Promise<Metadata> {
  const { endereco } = await params;
  const admin = adminClient();

  if (!admin) return { title: "Catálogo" };

  const { data } = await admin
    .from("catalog_settings")
    .select("nome_exibicao, tenant:tenants!inner(nome)")
    .eq("public_slug", endereco)
    .maybeSingle();

  const registro = data as
    | { nome_exibicao?: string | null; tenant?: { nome?: string | null } }
    | null;

  const nome = registro?.nome_exibicao ?? registro?.tenant?.nome ?? "Catálogo";

  return {
    title: nome,
    description: `Catálogo de ${nome}`,
  };
}
