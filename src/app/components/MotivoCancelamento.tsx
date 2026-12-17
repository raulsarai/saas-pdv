"use client";

import { usePlano } from "../lib/usePlano";

import { useEffect, useState } from "react";
import { Campo } from "./ui";
import { brl, classeInput } from "../lib/dominio";

type Props = {
  cupom: {
    id: string;
    numero: number;
    total: number;
    cancelamento?: { motivo: string; por: string; papel: string; em: string };
  };
  aoFechar: () => void;
  aoReaberto?: () => void | Promise<void>;
};

const papeis: Record<string, string> = {
  owner: "Proprietário",
  manager: "Gerente",
  cashier: "Funcionário",
};

export default function MotivoCancelamento({ cupom, aoFechar, aoReaberto }: Props) {
  const { permite } = usePlano();
  const dados = cupom.cancelamento;
  const [ehProprietario, setEhProprietario] = useState(false);
  const [reabrindo, setReabrindo] = useState(false);
  const [motivoReabrir, setMotivoReabrir] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/sales/cancel-policy", { cache: "no-store" })
      .then((resposta) => resposta.json().catch(() => null))
      .then((corpo) => {
        if (!cancelado) setEhProprietario(corpo?.papel === "owner");
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, []);

  async function reabrir() {
    if (enviando) return;

    if (motivoReabrir.trim().length < 3) {
      setErro("Descreva o motivo da reabertura.");
      return;
    }

    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch(`/api/v1/sales/${cupom.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: motivoReabrir.trim() }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível reabrir a venda.");
        return;
      }

      await aoReaberto?.();
    } catch {
      setErro("Falha de conexão ao reabrir a venda.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 className="text-lg font-bold text-slate-900">
          Venda {String(cupom.numero).padStart(6, "0")} cancelada
        </h2>
        <p className="mt-1 text-xs text-slate-500">Valor revertido: {brl.format(cupom.total)}</p>

        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Motivo</dt>
            <dd className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-slate-800">
              {dados?.motivo || "Motivo não informado."}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Cancelada por</dt>
            <dd className="mt-1 text-slate-800">
              {dados?.por || "—"}
              {dados?.papel ? ` (${papeis[dados.papel] ?? dados.papel})` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-slate-500">Quando</dt>
            <dd className="mt-1 text-slate-800">
              {dados?.em ? new Date(dados.em).toLocaleString("pt-BR") : "—"}
            </dd>
          </div>
        </dl>

        {ehProprietario ? (
          <div className="mt-5 border-t border-slate-200 pt-4">
            {reabrindo ? (
              <div className="grid gap-3">
                <Campo rotulo="Motivo da reabertura *">
                  <textarea
                    autoFocus
                    value={motivoReabrir}
                    maxLength={300}
                    onChange={(evento) => setMotivoReabrir(evento.target.value)}
                    className={classeInput + " min-h-[72px] resize-y"}
                    placeholder="Ex.: cancelada sem querer"
                  />
                </Campo>
                <p className="text-xs text-slate-500">
                  A venda volta a valer: o estoque é baixado de novo, e comissões, cashback e
                  relatórios são refeitos. A reabertura fica na auditoria.
                </p>
                {permite("pdv.reabrir") ? (
                  <button
                  type="button"
                  disabled={enviando}
                  onClick={reabrir}
                  className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {enviando ? "Reabrindo..." : "Confirmar reabertura"}
                </button>
                ) : (
                  <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
                    Reabrir venda está disponível no plano PRO.
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setReabrindo(true)}
                className="w-full rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Reabrir venda (desfazer cancelamento)
              </button>
            )}
          </div>
        ) : null}

        {erro ? (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <button
          type="button"
          onClick={aoFechar}
          className="mt-5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
