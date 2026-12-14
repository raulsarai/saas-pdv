"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { brl, classeInput } from "../../../lib/dominio";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

type Cancelada = {
  id: string;
  numero: number;
  cliente: string;
  total: number;
  custo: number;
  cortesia: boolean;
  vendidaEm: string;
  canceladaEm: string;
  canceladaPor: string;
  papel: string;
  motivo: string;
  itens: { nome: string; quantidade: number; total: number }[];
};

const papeis: Record<string, string> = { owner: "Proprietário", manager: "Gerente", cashier: "Funcionário" };

function hojeLocal() {
  return new Date().toLocaleDateString("en-CA");
}

export default function RelatorioCancelamentos() {
  const [de, setDe] = useState(() => hojeLocal().slice(0, 8) + "01");
  const [ate, setAte] = useState(hojeLocal);
  const [vendas, setVendas] = useState<Cancelada[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/sales/canceled?de=${de}&ate=${ate}`, { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível carregar os cancelamentos.");
        setVendas([]);
        return;
      }

      setVendas((corpo?.vendas ?? []) as Cancelada[]);
    } catch {
      setErro("Falha de conexão ao carregar os cancelamentos.");
    } finally {
      setCarregando(false);
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const resumo = useMemo(() => {
    const porMotivo = new Map<string, { quantidade: number; valor: number }>();
    const porPessoa = new Map<string, { quantidade: number; valor: number }>();
    let valor = 0;

    vendas.forEach((item) => {
      valor += item.total;

      const chaveMotivo = item.motivo.trim().toLowerCase() || "sem motivo";
      const motivo = porMotivo.get(chaveMotivo) ?? { quantidade: 0, valor: 0 };

      motivo.quantidade += 1;
      motivo.valor += item.total;
      porMotivo.set(chaveMotivo, motivo);

      const pessoa = porPessoa.get(item.canceladaPor || "—") ?? { quantidade: 0, valor: 0 };

      pessoa.quantidade += 1;
      pessoa.valor += item.total;
      porPessoa.set(item.canceladaPor || "—", pessoa);
    });

    return {
      valor,
      motivos: [...porMotivo.entries()].sort((a, b) => b[1].valor - a[1].valor).slice(0, 8),
      pessoas: [...porPessoa.entries()].sort((a, b) => b[1].quantidade - a[1].quantidade),
    };
  }, [vendas]);

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `cancelamentos-${de}-a-${ate}`,
      titulo: "Vendas canceladas",
      periodo: `Período (data do cancelamento): ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`,
      resumo: [
        { rotulo: "Vendas canceladas", valor: String(vendas.length) },
        { rotulo: "Valor revertido", valor: brl.format(resumo.valor) },
      ],
      colunas: [
        { titulo: "Cupom" },
        { titulo: "Vendida em" },
        { titulo: "Cancelada em" },
        { titulo: "Cliente" },
        { titulo: "Itens" },
        { titulo: "Valor", tipo: "moeda" },
        { titulo: "Motivo" },
        { titulo: "Cancelada por" },
        { titulo: "Perfil" },
      ],
      linhas: vendas.map((item) => [
        String(item.numero).padStart(6, "0"),
        new Date(item.vendidaEm).toLocaleString("pt-BR"),
        new Date(item.canceladaEm).toLocaleString("pt-BR"),
        item.cliente,
        item.itens.map((linha) => `${linha.nome} x${linha.quantidade}`).join(" | "),
        item.total,
        item.motivo,
        item.canceladaPor,
        papeis[item.papel] ?? item.papel,
      ]),
      total: ["Total", "", "", "", "", resumo.valor, "", "", ""],
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Vendas canceladas</h2>
        <p className="mt-1 text-xs text-slate-500">
          Vendas canceladas saem do faturamento, do lucro e do estoque vendido. Aqui ficam o motivo,
          quem cancelou e o valor que foi revertido.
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
          <BotoesExportar dados={montarExportacao} desabilitado={vendas.length === 0} />
        </div>

        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando…</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Vendas canceladas</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{vendas.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-500">Valor revertido</p>
          <p className="mt-2 text-2xl font-bold text-rose-600">{brl.format(resumo.valor)}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Motivos mais comuns</h2>
          {resumo.motivos.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhum cancelamento no período.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {resumo.motivos.map(([chave, dados]) => (
                <li key={chave} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2">
                  <span className="min-w-0 truncate capitalize text-slate-700">
                    {chave} · {dados.quantidade}
                  </span>
                  <span className="shrink-0 font-semibold text-rose-700">{brl.format(dados.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Quem cancelou</h2>
          {resumo.pessoas.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Nenhum cancelamento no período.</p>
          ) : (
            <ul className="mt-4 space-y-2 text-sm">
              {resumo.pessoas.map(([pessoa, dados]) => (
                <li key={pessoa} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-2">
                  <span className="min-w-0 truncate text-slate-700">
                    {pessoa} · {dados.quantidade}
                  </span>
                  <span className="shrink-0 font-semibold text-rose-700">{brl.format(dados.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Detalhe dos cancelamentos</h2>
        {vendas.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nenhum cancelamento no período.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {vendas.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      Cupom {String(item.numero).padStart(6, "0")}
                      {item.cortesia ? <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">USO INTERNO</span> : null}
                    </p>
                    <p className="text-xs text-slate-500">
                      Vendida em {new Date(item.vendidaEm).toLocaleString("pt-BR")} · cancelada em{" "}
                      {new Date(item.canceladaEm).toLocaleString("pt-BR")}
                    </p>
                    <p className="text-xs text-slate-500">
                      Por {item.canceladaPor || "—"} ({papeis[item.papel] ?? item.papel})
                      {item.cliente ? ` · cliente ${item.cliente}` : ""}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-rose-700">{brl.format(item.total)}</p>
                </div>
                <p className="mt-2 text-sm text-slate-700">Motivo: {item.motivo || "—"}</p>
                <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                  {item.itens.map((linha, indice) => (
                    <li key={linha.nome + indice}>
                      {linha.quantidade} × {linha.nome}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
