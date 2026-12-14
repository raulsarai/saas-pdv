"use client";

import { useEffect, useState } from "react";
import { Campo } from "./ui";
import { brl, classeInput } from "../lib/dominio";

type Props = {
  venda: { id: string; numero: number; total: number };
  aoFechar: () => void;
  aoConcluir: (vendaId: string) => void;
};

type Politica = { papel: string; permitido: boolean; exigeSenha: boolean };

export default function CancelarVenda({ venda, aoFechar, aoConcluir }: Props) {
  const [politica, setPolitica] = useState<Politica | null>(null);
  const [motivo, setMotivo] = useState("");
  const [senha, setSenha] = useState("");
  const [senhaLiberada, setSenhaLiberada] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/sales/cancel-policy", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível verificar a permissão.");
        if (!cancelado) setPolitica(corpo as Politica);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao verificar a permissão.");
      });

    return () => {
      cancelado = true;
    };
  }, []);

  async function confirmar() {
    if (enviando || !politica) return;

    if (motivo.trim().length < 3) {
      setErro("Descreva o motivo do cancelamento.");
      return;
    }

    if (politica.exigeSenha && !senha) {
      setErro("Digite a sua senha para confirmar.");
      return;
    }

    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch(`/api/v1/sales/${venda.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: motivo.trim(), password: politica.exigeSenha ? senha : "" }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível cancelar a venda.");
        setSenha("");
        return;
      }

      aoConcluir(venda.id);
    } catch {
      setErro("Falha de conexão ao cancelar a venda.");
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
          Cancelar venda {String(venda.numero).padStart(6, "0")}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Valor da venda: {brl.format(venda.total)}. Os itens voltam ao estoque e o cashback, as
          comissões e os relatórios são ajustados. A venda fica registrada na auditoria.
        </p>

        {politica && !politica.permitido ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Seu perfil não tem permissão para cancelar vendas. O proprietário libera isso em
            Configurações → Regras comerciais.
          </p>
        ) : (
          <div className="mt-4 grid gap-4">
            <Campo rotulo="Motivo do cancelamento *">
              <textarea
                autoFocus
                value={motivo}
                maxLength={300}
                onChange={(evento) => setMotivo(evento.target.value)}
                className={classeInput + " min-h-[80px] resize-y"}
                placeholder="Ex.: cliente desistiu, produto errado, erro de digitação"
              />
            </Campo>

            {politica?.exigeSenha ? (
              <Campo rotulo="Sua senha *">
                <input
                  type="password"
                  name={"cancel-" + Math.random().toString(36).slice(2)}
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  readOnly={!senhaLiberada}
                  onFocus={() => setSenhaLiberada(true)}
                  value={senha}
                  onChange={(evento) => setSenha(evento.target.value)}
                  className={classeInput}
                />
              </Campo>
            ) : null}
          </div>
        )}

        {erro ? (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={enviando}
            onClick={aoFechar}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Voltar
          </button>
          {politica?.permitido ? (
            <button
              type="button"
              disabled={enviando}
              onClick={confirmar}
              className="rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {enviando ? "Cancelando..." : "Cancelar venda"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
