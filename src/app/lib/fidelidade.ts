"use client";

import { createClient } from "../(app)/lib/supabase/client";

export async function obterTenantId() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .limit(1)
    .maybeSingle();

  if (error || !data?.tenant_id) {
    throw new Error("Não foi possível identificar a loja do usuário.");
  }

  return data.tenant_id as string;
}

export type ConfigFidelidade = {
  enabled: boolean;
  percentual: number;
  validade_dias: number;
  minimo_resgate: number;
};

export type MovimentoCashback = {
  id: string;
  customer_id: string;
  tipo: "credito" | "debito" | "expiracao";
  valor: number;
  validade: string | null;
  descricao: string | null;
  created_at: string;
};

export type PublicoCampanha = "todos" | "aniversariantes" | "inativos" | "top";

export type ContatoCampanha = {
  id: string;
  nome: string;
  telefone: string | null;
  ultima: string | null;
};

export async function carregarFidelidade(tenantId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("loyalty_settings")
    .select("enabled, percentual, validade_dias, minimo_resgate")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return (data ?? {
    enabled: false,
    percentual: 5,
    validade_dias: 60,
    minimo_resgate: 5,
  }) as ConfigFidelidade;
}

export async function salvarFidelidade(tenantId: string, config: ConfigFidelidade) {
  const supabase = createClient();
  const { error } = await supabase
    .from("loyalty_settings")
    .upsert({ tenant_id: tenantId, ...config, updated_at: new Date().toISOString() });

  if (error) throw new Error(error.message);
}

export async function listarMovimentos() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("cashback_movimentos")
    .select("id, customer_id, tipo, valor, validade, descricao, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);

  return (data ?? []) as MovimentoCashback[];
}

export async function publicoDaCampanha(publico: PublicoCampanha) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("publico_campanha", { p_publico: publico });

  if (error) throw new Error(error.message);

  return (data ?? []) as ContatoCampanha[];
}

export async function criarCampanha(dados: {
  tenantId: string;
  nome: string;
  mensagem: string;
  publico: PublicoCampanha;
}) {
  const supabase = createClient();
  const { error } = await supabase.from("campaigns").insert({
    tenant_id: dados.tenantId,
    nome: dados.nome,
    mensagem: dados.mensagem,
    publico: dados.publico,
  });

  if (error) throw new Error(error.message);
}

export async function listarCampanhas() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, nome, mensagem, publico, ativo, created_at")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return data ?? [];
}

export async function atualizarCampanha(
  id: string,
  dados: { nome: string; mensagem: string; publico: PublicoCampanha },
) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .update(dados)
    .eq("id", id)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Campanha não encontrada ou sem permissão.");
}

export async function alternarCampanha(id: string, ativo: boolean) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .update({ ativo })
    .eq("id", id)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Campanha não encontrada ou sem permissão.");
}

export async function excluirCampanha(id: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .delete()
    .eq("id", id)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Campanha não encontrada ou sem permissão.");
}
