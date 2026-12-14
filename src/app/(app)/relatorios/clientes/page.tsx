"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import FiltroPeriodo from "../../../components/FiltroPeriodo";
import {
  dataLocal,
  formatarData,
  isoHoje,
  moeda,
  primeiroDoMes,
} from "../../../lib/relatorios";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

type Cupom = { id: string; dataHora: string; cliente: string; total: number };
type Cliente = { id: string; nome: string; telefone: string };

export default function RelatorioClientes() {
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [cadastrados, setCadastrados] = useState<Cliente[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    Promise.all([
      fetch("/api/v1/sales", { cache: "no-store" }),
      fetch("/api/v1/customers", { cache: "no-store" }),
    ])
      .then(async ([vendas, clientes]) => {
        const corpoVendas = await vendas.json().catch(() => null);
        const corpoClientes = await clientes.json().catch(() => null);

        if (!vendas.ok) throw new Error(corpoVendas?.message ?? "Não foi possível carregar as vendas.");
        if (!clientes.ok) throw new Error(corpoClientes?.message ?? "Não foi possível carregar os clientes.");
        if (cancelado) return;

        setCupons(((corpoVendas.cupons ?? []) as Cupom[]).filter((cupom) => !(cupom as { cancelada?: boolean }).cancelada));
        setCadastrados(corpoClientes.clientes ?? []);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, []);

  const ranking = useMemo(() => {
    const mapa = new Map<string, { nome: string; compras: number; total: number; ultima: string }>();

    cupons.forEach((cupom) => {
      const nome = (cupom.cliente ?? "").trim();
      const dia = dataLocal(cupom.dataHora);

      if (!nome || dia < de || dia > ate) return;

      const chave = nome.toLowerCase();
      const atual = mapa.get(chave) ?? { nome, compras: 0, total: 0, ultima: "" };

      mapa.set(chave, {
        nome: atual.nome,
        compras: atual.compras + 1,
        total: atual.total + cupom.total,
        ultima: dia > atual.ultima ? dia : atual.ultima,
      });
    });

    return Array.from(mapa.values()).sort((a, b) => b.total - a.total);
  }, [cupons, de, ate]);

  const compraram = new Set(ranking.map((item) => item.nome.toLowerCase()));
  const semCompra = cadastrados.filter((cliente) => !compraram.has(cliente.nome.trim().toLowerCase()));
  const faturamento = ranking.reduce((soma, item) => soma + item.total, 0);
  const vendasSemCliente = cupons.filter((cupom) => {
    const dia = dataLocal(cupom.dataHora);

    return dia >= de && dia <= ate && !(cupom.cliente ?? "").trim();
  }).length;

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `clientes-${de}-a-${ate}`,
      titulo: "Ranking de clientes",
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)}`,
      resumo: [
        { rotulo: "Clientes que compraram", valor: String(ranking.length) },
        { rotulo: "Faturamento identificado", valor: moeda(faturamento) },
        { rotulo: "Cadastrados sem compra", valor: String(semCompra.length) },
        { rotulo: "Vendas sem cliente", valor: String(vendasSemCliente) },
      ],
      colunas: [
        { titulo: "Cliente" },
        { titulo: "Compras", tipo: "inteiro" },
        { titulo: "Total", tipo: "moeda" },
        { titulo: "Ticket médio", tipo: "moeda" },
        { titulo: "Última compra" },
      ],
      linhas: ranking.map((item) => [
        item.nome,
        item.compras,
        item.total,
        item.total / item.compras,
        formatarData(item.ultima),
      ]),
    };
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Clientes</h2>
        <p className="mt-1 text-xs text-slate-500">
          Compras identificadas pelo nome do cliente informado no PDV.
        </p>
        <div className="mt-4">
          <FiltroPeriodo de={de} ate={ate} aoMudar={(a, b) => { setDe(a); setAte(b); }} />
        </div>
        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
        ) : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando…</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card titulo="Clientes que compraram" valor={String(ranking.length)} />
        <Card titulo="Faturamento identificado" valor={moeda(faturamento)} />
        <Card titulo="Cadastrados sem compra" valor={String(semCompra.length)} />
        <Card titulo="Vendas sem cliente" valor={String(vendasSemCliente)} />
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Ranking de compradores</h2>
          <BotoesExportar dados={montarExportacao} desabilitado={ranking.length === 0} />
        </div>

        {ranking.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhuma compra identificada no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Cliente</th>
                  <th className="py-2 pr-3 text-right">Compras</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 pr-3 text-right">Ticket médio</th>
                  <th className="py-2 text-right">Última compra</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((item, indice) => (
                  <tr key={item.nome} className="border-b border-slate-100 text-slate-700">
                    <td className="py-3 pr-3 text-slate-500">{indice + 1}</td>
                    <td className="max-w-[240px] truncate py-3 pr-3 font-medium text-slate-900">{item.nome}</td>
                    <td className="py-3 pr-3 text-right">{item.compras}</td>
                    <td className="py-3 pr-3 text-right font-semibold text-slate-900">{moeda(item.total)}</td>
                    <td className="py-3 pr-3 text-right">{moeda(item.total / item.compras)}</td>
                    <td className="py-3 text-right">{formatarData(item.ultima)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {semCompra.length > 0 ? (
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Cadastrados sem compra no período</h2>
          <div className="mt-4 grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {semCompra.map((cliente) => (
              <div key={cliente.id} className="min-w-0 rounded-2xl bg-slate-50 px-3 py-2">
                <p className="truncate text-sm font-medium text-slate-800">{cliente.nome}</p>
                <p className="truncate text-xs text-slate-500">{cliente.telefone || "Sem telefone"}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
