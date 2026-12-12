"use client";

import { createClient } from "../(app)/lib/supabase/client";

export type VendaHistorico = {
  id: string;
  numero: number;
  data: string;
  total: number;
  status: string;
  itens: string[];
};

export type ResumoCliente = {
  compras: number;
  total: number;
  ticket: number;
  ultima: string | null;
};

export type Historico = {
  cliente: string;
  resumo: ResumoCliente;
  vendas: VendaHistorico[];
};

export type Aniversariante = {
  id: string;
  nome: string;
  telefone: string | null;
  nascimento: string;
  proximo: string;
  idade: number;
};

export type MetricasCrm = {
  clientes: number;
  opt_in: number;
  aniversariantes: number;
  inativos: number;
  receita_30: number;
  ticket_30: number;
};

export async function buscarHistorico(clienteId: string) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("historico_cliente", {
    p_customer_id: clienteId,
    p_limit: 20,
  });

  if (error) throw new Error(error.message);

  return data as Historico;
}

export async function buscarAniversariantes(dias = 30) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("aniversariantes", { p_dias: dias });

  if (error) throw new Error(error.message);

  return (data ?? []) as Aniversariante[];
}

export async function registrarConsentimento(clienteId: string, aceite: boolean) {
  const supabase = createClient();
  const { error } = await supabase.rpc("registrar_consentimento", {
    p_customer_id: clienteId,
    p_aceite: aceite,
  });

  if (error) throw new Error(error.message);
}

export async function buscarMetricasCrm() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("metricas_crm");

  if (error) throw new Error(error.message);

  return data as MetricasCrm;
}
