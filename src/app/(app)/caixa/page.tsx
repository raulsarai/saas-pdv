"use client";

import { useCallback, useEffect, useState } from "react";

type Caixa = {
  aberto: boolean;
  caixa: { id: string; abertoEm: string; valorAbertura: number } | null;
  movimentos: {
    id: string;
    tipo: "sangria" | "suprimento";
    valor: number;
    observacao: string;
    criadoEm: string;
  }[];
  resumo: {
    abertura: number;
    suprimentos: number;
    sangrias: number;
    vendasDinheiro: number;
    esperado: number;
  } | null;
};

const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function CaixaPage() {
  const [dados, setDados] = useState<Caixa | null>(null);
  const [valor, setValor] = useState("");
  const [observacao, setObservacao] = useState("");
  const [tipo, setTipo] = useState<"sangria" | "suprimento">("sangria");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/cash", { cache: "no-store" });
    const corpo = await resposta.json();

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar o caixa.");
      return;
    }

    setDados(corpo);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function enviar(caminho: string, corpo: Record<string, unknown>) {
    setErro("");
    setMensagem("");

    const resposta = await fetch(`/api/v1/cash/${caminho}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });

    const resultado = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(resultado?.message ?? "Não foi possível concluir a operação.");
      return null;
    }

    setValor("");
    setObservacao("");
    await carregar();

    return resultado;
  }

  if (!dados) {
    return <p className="p-6 text-slate-500">Carregando caixa…</p>;
  }

  if (!dados.aberto) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-2xl font-bold text-slate-900">Abrir caixa</h1>

        {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}

        <label className="block text-sm font-medium text-slate-700">
          Fundo de troco
          <input
            type="number"
            min="0"
            step="0.01"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Observação
          <input
            value={observacao}
            onChange={(evento) => setObservacao(evento.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2"
          />
        </label>

        <button
          onClick={() =>
            enviar("open", {
              openingAmount: Number(valor || 0),
              note: observacao,
            })
          }
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700"
        >
          Abrir caixa
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Caixa aberto</h1>
          <p className="text-sm text-slate-500">
            Desde {new Date(dados.caixa!.abertoEm).toLocaleString("pt-BR")}
          </p>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-700">
          Aberto
        </span>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {mensagem ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{mensagem}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Abertura", dados.resumo!.abertura],
          ["Suprimentos", dados.resumo!.suprimentos],
          ["Sangrias", dados.resumo!.sangrias],
          ["Vendas em dinheiro", dados.resumo!.vendasDinheiro],
        ].map(([rotulo, numero]) => (
          <div key={rotulo as string} className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{rotulo as string}</p>
            <p className="text-lg font-bold text-slate-900">{moeda(numero as number)}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-purple-50 p-4">
        <p className="text-sm text-purple-700">Dinheiro esperado na gaveta</p>
        <p className="text-2xl font-bold text-purple-900">{moeda(dados.resumo!.esperado)}</p>
      </div>

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Sangria ou suprimento</h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={tipo}
            onChange={(evento) => setTipo(evento.target.value as "sangria" | "suprimento")}
            className="rounded-xl border border-slate-200 px-3 py-2"
          >
            <option value="sangria">Sangria (retirada)</option>
            <option value="suprimento">Suprimento (entrada)</option>
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Valor"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            className="w-32 rounded-xl border border-slate-200 px-3 py-2"
          />
          <input
            placeholder="Observação"
            value={observacao}
            onChange={(evento) => setObservacao(evento.target.value)}
            className="min-w-40 flex-1 rounded-xl border border-slate-200 px-3 py-2"
          />
          <button
            onClick={() =>
              enviar("movement", {
                registerId: dados.caixa!.id,
                type: tipo,
                amount: Number(valor || 0),
                note: observacao,
              })
            }
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white"
          >
            Registrar
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {dados.movimentos.map((movimento) => (
          <div
            key={movimento.id}
            className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm shadow-sm"
          >
            <span className="font-semibold capitalize text-slate-700">{movimento.tipo}</span>
            <span className="text-slate-500">{movimento.observacao}</span>
            <span
              className={
                movimento.tipo === "sangria" ? "font-bold text-red-600" : "font-bold text-emerald-600"
              }
            >
              {movimento.tipo === "sangria" ? "-" : "+"}
              {moeda(movimento.valor)}
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Fechar caixa</h2>
        <p className="text-sm text-slate-500">
          Conte o dinheiro da gaveta e informe o valor. O sistema compara com o esperado.
        </p>
        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Dinheiro contado"
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2"
        />
        <button
          onClick={async () => {
            const resultado = await enviar("close", {
              registerId: dados.caixa!.id,
              closingAmount: Number(valor || 0),
              note: observacao,
            });

            if (resultado) {
              const diferenca = Number(resultado.difference);

              setMensagem(
                diferenca === 0
                  ? "Caixa fechado sem diferença."
                  : `Caixa fechado com diferença de ${moeda(diferenca)}.`,
              );
            }
          }}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700"
        >
          Fechar caixa
        </button>
      </div>
    </div>
  );
}
