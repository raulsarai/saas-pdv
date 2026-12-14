"use client";

import { useState } from "react";
import { Campo } from "./ui";
import { classeInput } from "../lib/dominio";

type Props = {
  aoConfirmar: (dados: {
    motivo: string;
    adminEmail: string;
    adminSenha: string;
  }) => void;
  aoFechar: () => void;
};

export default function Cortesia({ aoConfirmar, aoFechar }: Props) {
  const [motivo, setMotivo] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function confirmar() {
    if (enviando) return;

    if (motivo.trim().length < 3) {
      setErro("Descreva o motivo do uso interno.");
      return;
    }

    if (!adminEmail || !senha) {
      setErro("Informe o administrador e a senha para autorizar.");
      return;
    }

    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch("/api/v1/sales/authorize-employee-discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail, senha }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível autorizar.");
        return;
      }

      aoConfirmar({ motivo: motivo.trim(), adminEmail, adminSenha: senha });
    } catch {
      setErro("Falha de conexão ao autorizar. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cortesia-titulo"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="cortesia-titulo" className="text-lg font-bold text-slate-900">
          Uso interno / cortesia
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          A venda é registrada com total zero, baixa o estoque e entra no relatório
          de uso interno pelo custo real. Exige senha de proprietário ou gerente.
        </p>

        <div className="mt-5 grid gap-4">
          <Campo rotulo="Motivo *">
            <textarea
              autoFocus
              value={motivo}
              onChange={(evento) => setMotivo(evento.target.value)}
              className={classeInput + " min-h-[80px] resize-y"}
              placeholder="Ex.: teste de produto, brinde para cliente, uso da equipe"
            />
          </Campo>

          <div className="rounded-2xl border border-dashed border-sky-300 bg-sky-50 p-4">
            <p className="text-sm font-semibold text-sky-900">Autorização</p>
            <div className="mt-3 grid gap-3">
              <Campo rotulo="E-mail do administrador *">
                <input
                  type="email"
                  autoComplete="off"
                  value={adminEmail}
                  onChange={(evento) => setAdminEmail(evento.target.value.trim())}
                  className={classeInput}
                  placeholder="email do proprietário ou gerente"
                />
              </Campo>
              <Campo rotulo="Senha do administrador *">
                <input type="password" name={"adm-" + Math.random().toString(36).slice(2)} autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" readOnly onFocus={(evento) => evento.currentTarget.removeAttribute("readonly")} value={senha} onChange={(evento) => setSenha(evento.target.value)}
                  className={classeInput}
                />
              </Campo>
            </div>
          </div>

          {erro ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
              {erro}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={enviando}
              onClick={aoFechar}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={confirmar}
              className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {enviando ? "Autorizando..." : "Registrar uso interno"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
