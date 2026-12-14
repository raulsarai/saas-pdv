"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";

type Sugestao = {
  variant_id: string;
  product_id: string;
  produto: string;
  sku: string | null;
  atributos: Record<string, string> | null;
  estoque: number;
  minimo: number;
  vendidos: number;
  media_diaria: number;
  dias_restantes: number | null;
  sugestao: number;
  fornecedor: string | null;
  prazo: number;
};

export default function ReposicaoPage() {
  const [itens, setItens] = useState<Sugestao[]>([]);
  const [dias, setDias] = useState("90");
  const [tenantId, setTenantId] = useState("");
  const [minimos, setMinimos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async (janela: string) => {
    setCarregando(true);
    setErro("");

    const { data: lojas } = await supabaseBrowser
      .from("tenant_members")
      .select("tenant_id")
      .limit(1);

    const loja = lojas?.[0]?.tenant_id ?? "";
    setTenantId(loja);

    if (!loja) {
      setErro("Nenhuma loja vinculada a este usuário.");
      setCarregando(false);
      return;
    }

    const { data, error } = await supabaseBrowser.rpc("purchase_suggestions", {
      p_tenant_id: loja,
      p_days: Number(janela) || 90,
    });

    if (error) {
      setErro(`Não foi possível calcular a reposição: ${error.message}`);
      setCarregando(false);
      return;
    }

    const lista = (data ?? []) as Sugestao[];
    setItens(lista);
    setMinimos(Object.fromEntries(lista.map((item) => [item.variant_id, String(item.minimo)])));
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar(dias);
  }, [carregar, dias]);

  async function salvarMinimo(item: Sugestao) {
    setErro("");
    setAviso("");

    const valor = Number(minimos[item.variant_id] ?? item.minimo);

    if (!Number.isFinite(valor) || valor < 0) {
      setErro("Estoque mínimo inválido.");
      return;
    }

    const { error } = await supabaseBrowser.rpc("set_variant_min_stock", {
      p_variant_id: item.variant_id,
      p_min_stock: Math.round(valor),
    });

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(`Mínimo de ${item.produto} atualizado para ${Math.round(valor)}.`);
    await carregar(dias);
  }

  const totalUnidades = itens.reduce((soma, item) => soma + item.sugestao, 0);
  const semFornecedor = itens.filter((item) => !item.fornecedor).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-slate-800">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reposição de estoque</h1>
          <p className="text-sm text-slate-500">
            Sugestão calculada pelo giro de vendas, prazo do fornecedor e estoque mínimo de cada variação.
          </p>
        </div>

        <div className="flex items-end gap-2">
          <div>
            <label className="text-xs font-medium text-slate-600">Janela de vendas</label>
            <select
              value={dias}
              onChange={(evento) => setDias(evento.target.value)}
              className={classeInput}
            >
              <option value="30">30 dias</option>
              <option value="60">60 dias</option>
              <option value="90">90 dias</option>
              <option value="180">180 dias</option>
            </select>
          </div>
          <button
            onClick={() => carregar(dias)}
            className="rounded-xl bg-purple-600 px-4 py-2 font-semibold text-white"
          >
            Recalcular
          </button>
        </div>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Itens para repor</p>
          <p className="text-2xl font-bold text-slate-900">{itens.length}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Unidades sugeridas</p>
          <p className="text-2xl font-bold text-purple-700">{totalUnidades}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500">Sem fornecedor vinculado</p>
          <p className="text-2xl font-bold text-amber-600">{semFornecedor}</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {carregando ? (
          <p className="p-6 text-sm text-slate-500">Calculando...</p>
        ) : itens.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            Nenhum item precisa de reposição com a janela de {dias} dias.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Produto</th>
                  <th className="px-4 py-3">Estoque</th>
                  <th className="px-4 py-3">Mínimo</th>
                  <th className="px-4 py-3">Vendas</th>
                  <th className="px-4 py-3">Dias restantes</th>
                  <th className="px-4 py-3">Comprar</th>
                  <th className="px-4 py-3">Fornecedor</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((item) => (
                  <tr key={item.variant_id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{item.produto}</p>
                      <p className="text-xs text-slate-500">
                        {Object.values(item.atributos ?? {}).filter(Boolean).join(" / ") || "Único"}
                        {item.sku ? ` • ${item.sku}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${
                          item.estoque <= 0
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.estoque} un.
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <input
                          inputMode="numeric"
                          value={minimos[item.variant_id] ?? ""}
                          onChange={(evento) =>
                            setMinimos((atual) => ({ ...atual, [item.variant_id]: evento.target.value }))
                          }
                          className={`${classeInput} w-16`}
                        />
                        <button
                          onClick={() => salvarMinimo(item)}
                          className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700"
                        >
                          Salvar
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.vendidos} un.
                      <span className="block text-xs text-slate-400">
                        {item.media_diaria}/dia
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.dias_restantes === null ? "—" : `${item.dias_restantes} dias`}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-purple-50 px-2 py-1 text-xs font-bold text-purple-700">
                        {item.sugestao} un.
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {item.fornecedor ?? "—"}
                      <span className="block text-xs text-slate-400">prazo {item.prazo} dias</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Fórmula: venda média diária × (prazo de entrega + 7 dias de segurança) + estoque mínimo − saldo atual.
        O mínimo padrão é 5 quando a variação não tem valor próprio.
      </p>
    </div>
  );
}
