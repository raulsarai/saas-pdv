"use client";

import { createClient } from "../(app)/lib/supabase/client";

export type Automacao = {
  id: string;
  tipo: "aniversario" | "inativo" | "primeira_compra";
  ativo: boolean;
  dias: number;
  mensagem: string;
};

export type ItemFila = {
  id: string;
  customer_id: string;
  tipo: string;
  mensagem: string;
  status: string;
  scheduled_for: string;
};

export async function listarAutomacoes(tenantId: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaign_automations")
    .select("id, tipo, ativo, dias, mensagem")
    .eq("tenant_id", tenantId);

  if (error) throw new Error(error.message);

  return (data ?? []) as Automacao[];
}

export async function salvarAutomacao(
  tenantId: string,
  tipo: Automacao["tipo"],
  dados: { ativo: boolean; dias: number; mensagem: string },
) {
  const supabase = createClient();
  const { error } = await supabase.from("campaign_automations").upsert(
    {
      tenant_id: tenantId,
      tipo,
      ativo: dados.ativo,
      dias: dados.dias,
      mensagem: dados.mensagem,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id,tipo" },
  );

  if (error) throw new Error(error.message);
}

export async function gerarFila() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("gerar_fila_campanhas");

  if (error) throw new Error(error.message);

  return Number(data ?? 0);
}

export async function listarFila() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("campaign_queue")
    .select("id, customer_id, tipo, mensagem, status, scheduled_for")
    .eq("status", "pendente")
    .order("scheduled_for")
    .limit(50);

  if (error) throw new Error(error.message);

  return (data ?? []) as ItemFila[];
}

export async function marcarEnvio(id: string, status: "enviado" | "erro" | "cancelado") {
  const supabase = createClient();
  const { error } = await supabase.rpc("marcar_envio", {
    p_queue_id: id,
    p_status: status,
  });

  if (error) throw new Error(error.message);
}

export async function metricasCampanhas() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("metricas_campanhas");

  if (error) throw new Error(error.message);

  return data as { pendentes: number; enviados: number; receita: number };
}
