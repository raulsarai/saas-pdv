"use client";

export type TipoPromocao = "percentual" | "preco_fixo";

export type Promocao = {
  id: string;
  nome: string;
  tipo: TipoPromocao;
  valor: number;
  inicio: string;
  fim: string | null;
  ativa: boolean;
  max_por_venda: number;
  teto_campanha: number;
  preco_minimo: number;
  promotion_targets: { escopo: string; target_id: string }[];
};

export async function listarPromocoes() {
  const resposta = await fetch("/api/v1/promotions", { cache: "no-store" });
  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error(dados?.message ?? "Falha ao carregar promoções.");

  return (dados?.promocoes ?? []).map((item: Promocao) => ({
    ...item,
    valor: Number(item.valor),
    max_por_venda: Number(item.max_por_venda ?? 0),
    teto_campanha: Number(item.teto_campanha ?? 0),
    preco_minimo: Number(item.preco_minimo ?? 0),
  })) as Promocao[];
}

export async function salvarPromocao(dados: {
  id?: string;
  nome: string;
  tipo: TipoPromocao;
  valor: number;
  inicio: string;
  fim: string | null;
  ativa: boolean;
  max_por_venda: number;
  teto_campanha: number;
  preco_minimo: number;
  escopo: "produto" | "variacao" | "subcategoria" | "categoria";
  alvoId: string;
}) {
  const resposta = await fetch("/api/v1/promotions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
  });
  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error(corpo?.message ?? "Falha ao salvar a promoção.");
}

export async function alternarPromocao(id: string, ativa: boolean) {
  const resposta = await fetch("/api/v1/promotions", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ativa }),
  });
  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error(corpo?.message ?? "Falha ao atualizar a promoção.");
}

export async function excluirPromocao(id: string) {
  const resposta = await fetch("/api/v1/promotions?id=" + encodeURIComponent(id), {
    method: "DELETE",
  });
  const corpo = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error(corpo?.message ?? "Falha ao excluir a promoção.");
}
