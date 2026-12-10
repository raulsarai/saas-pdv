"use client";

import { useCallback, useEffect, useState } from "react";

type Relatorio = {
  resumo: {
    vendas: number;
    faturamento: number;
    descontos: number;
    itens: number;
    ticketMedio: number;
    custo: number;
    lucroBruto: number;
    margem: number;
  };
  porPagamento: { forma: string; valor: number }[];
  porDia: { dia: string; total: number; vendas: number }[];
  topProdutos: { nome: string; quantidade: number; receita: number }[];
};

const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function isoHoje() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export default function RelatoriosPage() {
  const [de, setDe] = useState(() => `${isoHoje().slice(0, 8)}01`);
  const [ate, setAte] = useState(isoHoje);
  const [dados, setDados] = useState<Relatorio | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  const carregar = useCallback(async (inicio: string, fim: string) => {
    setCarregando(true);
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/reports?de=${inicio}&ate=${fim}`, {
        cache: "no-store",
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível gerar o relatório.");
        return;
      }

      setDados(corpo);
    } catch {
      setErro("Não foi possível gerar o relatório.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar(de, ate);
  }, [de, ate, carregar]);

  const cartoes = dados
    ? [
        ["Faturamento", moeda(dados.resumo.faturamento)],
        ["Vendas", String(dados.resumo.vendas)],
        ["Ticket médio", moeda(dados.resumo.ticketMedio)],
        ["Lucro bruto", moeda(dados.resumo.lucroBruto)],
        ["Margem", `${dados.resumo.margem.toFixed(1)}%`],
        ["Itens vendidos", String(dados.resumo.itens)],
      ]
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Relatórios</h1>
        <p className="text-sm text-slate-500">Faturamento, lucro e produtos mais vendidos no período.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm text-slate-600">
          De
          <input
            type="date"
            value={de}
            onChange={(evento) => setDe(evento.target.value)}
            className="mt-1 block rounded-xl border border-slate-200 px-3 py-2"
          />
        </label>
        <label className="text-sm text-slate-600">
          Até
          <input
            type="date"
            value={ate}
            onChange={(evento) => setAte(evento.target.value)}
            className="mt-1 block rounded-xl border border-slate-200 px-3 py-2"
          />
        </label>
        {carregando ? <span className="text-sm text-slate-500">Carregando…</span> : null}
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}

      {dados ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cartoes.map(([rotulo, valor]) => (
              <div key={rotulo} className="rounded-2xl bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500">{rotulo}</p>
                <p className="text-xl font-bold text-slate-900">{valor}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold text-slate-900">Formas de pagamento</h2>
              {dados.porPagamento.length === 0 ? (
                <p className="text-sm text-slate-500">Sem vendas no período.</p>
              ) : (
                dados.porPagamento.map((item) => (
                  <div key={item.forma} className="flex justify-between py-1 text-sm">
                    <span className="text-slate-600">{item.forma}</span>
                    <span className="font-semibold text-slate-900">{moeda(item.valor)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold text-slate-900">Produtos que mais faturaram</h2>
              {dados.topProdutos.length === 0 ? (
                <p className="text-sm text-slate-500">Sem vendas no período.</p>
              ) : (
                dados.topProdutos.slice(0, 8).map((item) => (
                  <div key={item.nome} className="flex justify-between py-1 text-sm">
                    <span className="truncate pr-3 text-slate-600">
                      {item.nome} ({item.quantidade})
                    </span>
                    <span className="font-semibold text-slate-900">{moeda(item.receita)}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">
              Vendas por dia
            </h2>
            {dados.porDia.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">Sem vendas no período.</p>
            ) : (
              dados.porDia.map((dia) => (
                <div key={dia.dia} className="flex justify-between border-b border-slate-50 px-4 py-2 text-sm">
                  <span className="text-slate-600">
                    {new Date(`${dia.dia}T12:00:00`).toLocaleDateString("pt-BR")} • {dia.vendas} venda(s)
                  </span>
                  <span className="font-semibold text-slate-900">{moeda(dia.total)}</span>
                </div>
              ))
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
