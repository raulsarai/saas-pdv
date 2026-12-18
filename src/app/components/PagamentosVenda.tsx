"use client";

import { useMemo, useState } from "react";
import { brl, classeInput, formasPagamento } from "../lib/dominio";
import type { FormaPagamento } from "../lib/dominio";
import CampoNumero from "./CampoNumero";
import type { PagamentoVenda } from "../dados/DadosProvider";

type Props = {
  total: number;
  pagamentos: PagamentoVenda[];
  aoAlterar: (pagamentos: PagamentoVenda[]) => void;
  ativo: boolean;
};

const OPCOES = formasPagamento.map((item) => ({ valor: item as FormaPagamento, rotulo: String(item) }));

export default function PagamentosVenda({ total, pagamentos, aoAlterar, ativo }: Props) {
  const [aberto, setAberto] = useState(false);
  const soma = useMemo(
    () => pagamentos.reduce((acc, item) => acc + Number(item.amount || 0), 0),
    [pagamentos],
  );
  const falta = Math.max(0, Number((total - soma).toFixed(2)));
  const troco = Math.max(0, Number((soma - total).toFixed(2)));

  if (!ativo) return null;

  function adicionar() {
    const usado = new Set(pagamentos.map((item) => item.method));
    const livre = OPCOES.find((item) => !usado.has(item.valor)) ?? OPCOES[0];

    aoAlterar([...pagamentos, { method: livre.valor, amount: falta > 0 ? falta : 0 }]);
  }

  function atualizar(indice: number, alteracao: Partial<PagamentoVenda>) {
    aoAlterar(pagamentos.map((item, posicao) => (posicao === indice ? { ...item, ...alteracao } : item)));
  }

  function remover(indice: number) {
    aoAlterar(pagamentos.filter((_, posicao) => posicao !== indice));
  }

  const resumo = pagamentos.length === 0 ? "Pagamento único" : `${pagamentos.length} formas · ${brl.format(soma)}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="fixed bottom-5 right-5 z-30 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-slate-800"
      >
        Dividir pagamento
        <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 text-xs">{resumo}</span>
      </button>

      {aberto ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Pagamentos da venda</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Total {brl.format(total)}. Deixe vazio para usar a forma de pagamento padrão.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAberto(false)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-200"
              >
                Fechar
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {pagamentos.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-600">
                  Nenhuma divisão. A venda será finalizada na forma escolhida no carrinho.
                </p>
              ) : (
                pagamentos.map((item, indice) => (
                  <div key={`${item.method}-${indice}`} className="flex items-center gap-2">
                    <select
                      value={item.method}
                      onChange={(evento) => atualizar(indice, { method: evento.target.value as FormaPagamento })}
                      className={classeInput}
                    >
                      {OPCOES.map((opcao) => (
                        <option key={opcao.valor} value={opcao.valor}>
                          {opcao.rotulo}
                        </option>
                      ))}
                    </select>

                    <div className="w-32">
                      <CampoNumero
                        valor={item.amount}
                        aoAlterar={(valor) => atualizar(indice, { amount: valor })}
                        className={classeInput}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => remover(indice)}
                      className="rounded-lg bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                    >
                      Remover
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={adicionar}
                className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              >
                + Adicionar forma
              </button>

              {falta > 0 ? (
                <button
                  type="button"
                  onClick={adicionar}
                  className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  Completar {brl.format(falta)}
                </button>
              ) : null}

              {pagamentos.length > 0 ? (
                <button
                  type="button"
                  onClick={() => aoAlterar([])}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Limpar divisão
                </button>
              ) : null}
            </div>

            <div className="mt-4 grid gap-2 rounded-2xl bg-slate-50 p-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Total da venda</span>
                <span className="font-semibold text-slate-900">{brl.format(total)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Somado</span>
                <span className="font-semibold text-slate-900">{brl.format(soma)}</span>
              </div>
              {troco > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Troco</span>
                  <span className="font-semibold">{brl.format(troco)}</span>
                </div>
              ) : (
                <div className={`flex justify-between ${falta > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                  <span>{falta > 0 ? "Falta" : "Fechado"}</span>
                  <span className="font-semibold">{brl.format(falta)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
