"use client";

import { createClient } from "../(app)/lib/supabase/client";

export type ItemCompra = {
  variant_id: string;
  quantidade: number;
  custo_unitario: number;
};

export type DadosCompra = {
  tenantId: string;
  supplierId: string | null;
  documento: string;
  serie: string;
  numero: string;
  data: string;
  frete: number;
  desconto: number;
  observacoes: string;
  itens: ItemCompra[];
  chave: string;
};

export async function registrarCompra(dados: DadosCompra) {
  const supabase = createClient();
  let tenantId = dados.tenantId;

  if (!tenantId) {
    const { data: vinculo, error: erroVinculo } = await supabase
      .from("tenant_members")
      .select("tenant_id")
      .limit(1)
      .maybeSingle();

    if (erroVinculo || !vinculo?.tenant_id) {
      throw new Error("Não foi possível identificar a loja do usuário.");
    }

    tenantId = vinculo.tenant_id as string;
  }

  const { data, error } = await supabase.rpc("registrar_compra", {
    p_tenant_id: tenantId,
    p_supplier_id: dados.supplierId,
    p_document: dados.documento,
    p_serie: dados.serie,
    p_numero: dados.numero,
    p_issued_at: dados.data,
    p_freight: dados.frete,
    p_discount: dados.desconto,
    p_notes: dados.observacoes,
    p_items: dados.itens.map((item) => ({
      variant_id: item.variant_id,
      quantidade: item.quantidade,
      custo_unitario: item.custo_unitario,
    })),
    p_idempotency_key: dados.chave,
  });

  if (error) throw new Error(error.message);

  return data as string;
}
