"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { brl, classeInput } from "../../../lib/dominio";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

const motivos: Record<string, string> = {
  quebra: "Quebra",
  validade: "Vencimento / validade",
  avaria: "Avaria",
  extravio: "Furto ou extravio",
  defeito: "Defeito de fábrica",
  outro: "Outro",
};

type Perda = {
  id: string;
  produto: string;
  variacao: string;
  sku: string;
  quantidade: number;
  custoTotal: number;
  motivo: string;
  observacao: string;
  usuario: string;
  papel: string;
  criadoEm: string;
};

function hojeLocal() {
  return new Date().toLocaleDateString("en-CA");
}

export default function RelatorioPerdas() {
  const [de, setDe] = useState(() => hojeLocal().slice(0, 8) + "01");
  const [ate, setAte] = useState(hojeLocal);
  const [perdas, setPerdas] = useState<Perda[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [truncado, setTruncado] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/stock/losses?de=${de}&ate=${ate}`, { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível carregar as perdas.");
        setPerdas([]);
        return;
      }

      setPerdas((corpo?.perdas ?? []) as Perda[]);
      setTruncado(Boolean(corpo?.truncado));
    } catch {
      setErro("Falha de conexão ao carregar as perdas.");
    } finally {
      setCarregando(false);
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const resumo = useMemo(() => {
    const porMotivo = new Map<string, { quantidade: number; custo: number; registros: number }>();
    const porProduto = new Map<string, { quantidade: number; custo: number }>();
    let unidades = 0;
    let custo = 0;

    perdas.forEach((item) => {
      unidades += item.quantidade;
      custo += item.custoTotal;

      const motivo = porMotivo.get(item.motivo) ?? { quantidade: 0, custo: 0, registros: 0 };

      motivo.quantidade += item.quantidade;
      motivo.custo += item.custoTotal;
      motivo.registros += 1;
      porMotivo.set(item.motivo, motivo);

      const produto = porProduto.get(item.produto) ?? { quantidade: 0, custo: 0 };

      produto.quantidade += item.quantidade;
      produto.custo += item.custoTotal;
      porProduto.set(item.produto, produto);
    });

    return {
      unidades,
      custo,
      motivos: [...porMotivo.entries()].sort((a, b) => b[1].custo - a[1].custo),
      produtos: [...porProduto.entries()].sort((a, b) => b[1].custo - a[1].custo).slice(0, 10),
    };
  }, [perdas]);

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `perdas-${de}-a-${ate}`,
      titulo: "Perdas de estoque",
      periodo: `Período: ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`,
      resumo: [
        { rotulo: "Baixas registradas", valor: String(perdas.length) },
        { rotulo: "Unidades perdidas", valor: String(resumo.unidades) },
        { rotulo: "Custo das perdas", valor: brl.format(resumo.custo) },
      ],
      colunas: [
        { titulo: "Data" },
        { titulo: "Produto" },
        { titulo: "Variação" },
        { titulo: "SKU" },
        { titulo: "Qtd.", tipo: "inteiro" },
        { titulo: "Motivo" },
        { titulo: "Observação" },
        { titulo: "Usuário" },
        { titulo: "Custo", tipo: "moeda" },
      ],
      linhas: perdas.map((item) => [
        new Date(item.criadoEm).toLocaleDateString("pt-BR"),
        item.produto,
        item.variacao,
        item.sku,
        item.quantidade,
        motivos[item.motivo] ?? item.motivo,
        item.observacao,
        item.usuario,
        item.custoTotal,
      ]),
      total: ["Total", "", "", "", resumo.unidades, "", "", "", resumo.custo],
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Perdas de estoque</h2>
        <p className="mt-1 text-xs text-slate-500">
          Custo real das baixas por quebra, validade, avaria e extravio. O valor é o custo do
          produto, não o preço de venda.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            De
            <input type="date" value={de} max={ate} onChange={(evento) => setDe(evento.target.value)} className={classeInput} />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Até
            <input type="date" value={ate} min={de} onChange={(evento) => setAte(evento.target.value)} className={classeInput} />
          </label>
          <BotoesExportar dados={montarExportacao} desabilitado={perdas.length === 0} />
        </div>

        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando…</p> : null}
        {truncado ? <p className="mt-4 text-xs text-amber-700">Mostrando os 2.000 registros mais recentes do período.</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Baixas registradas</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{perdas.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Unidades perdidas</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{resumo.unidades}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Custo das perdas</p>
          <p className="mt-2 text-2xl font-bold text-rose-600">{brl.format(resumo.custo)}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Por motivo</h2>
          {resumo.motivos.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhuma perda no período.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {resumo.motivos.map(([chave, dados]) => (
                <li key={chave} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2">
                  <span className="text-slate-700">
                    {motivos[chave] ?? chave} · {dados.quantidade} un.
                  </span>
                  <span className="font-semibold text-rose-700">{brl.format(dados.custo)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Produtos com maior perda</h2>
          {resumo.produtos.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhuma perda no período.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {resumo.produtos.map(([nome, dados]) => (
                <li key={nome} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2">
                  <span className="min-w-0 truncate text-slate-700">
                    {nome} · {dados.quantidade} un.
                  </span>
                  <span className="shrink-0 font-semibold text-rose-700">{brl.format(dados.custo)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Detalhe das baixas</h2>
        {perdas.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhuma perda no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Data</th>
                  <th className="py-2">Produto</th>
                  <th className="py-2">Qtd.</th>
                  <th className="py-2">Motivo</th>
                  <th className="py-2">Usuário</th>
                  <th className="py-2 text-right">Custo</th>
                </tr>
              </thead>
              <tbody>
                {perdas.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 align-top text-slate-700">
                    <td className="py-2">{new Date(item.criadoEm).toLocaleDateString("pt-BR")}</td>
                    <td className="py-2">
                      {item.produto}
                      {item.variacao ? <span className="text-xs text-slate-500"> · {item.variacao}</span> : null}
                      {item.observacao ? <p className="text-xs text-slate-500">{item.observacao}</p> : null}
                    </td>
                    <td className="py-2">{item.quantidade}</td>
                    <td className="py-2">{motivos[item.motivo] ?? item.motivo}</td>
                    <td className="py-2">{item.usuario}</td>
                    <td className="py-2 text-right font-semibold text-rose-700">{brl.format(item.custoTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
