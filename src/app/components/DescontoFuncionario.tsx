"use client";

import { useEffect, useMemo, useState } from "react";
import { Campo } from "./ui";
import { classeInput } from "../lib/dominio";

export type MembroEquipe = {
  membroId: string;
  nome: string;
  email: string;
  papel: "owner" | "manager" | "cashier";
};

type Faixas = { funcionario: number; gerente: number; owner: number };

type Props = {
  faixas: Faixas;
  membros: MembroEquipe[];
  aoConfirmar: (dados: {
    funcionario: MembroEquipe;
    percentual: number;
    adminEmail: string;
    adminSenha: string;
  }) => void;
  aoFechar: () => void;
};

const rotuloPapel: Record<string, string> = {
  owner: "Proprietário",
  manager: "Gerente",
  cashier: "Funcionário",
};

function faixaDoPapel(faixas: Faixas, papel: string) {
  if (papel === "owner") return faixas.owner;
  if (papel === "manager") return faixas.gerente;

  return faixas.funcionario;
}

export default function DescontoFuncionario({
  faixas,
  membros,
  aoConfirmar,
  aoFechar,
}: Props) {
  const [funcionarioId, setFuncionarioId] = useState("");
  const [percentual, setPercentual] = useState(0);
  const [adminEmail, setAdminEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const funcionario = membros.find((item) => item.membroId === funcionarioId);
  const limite = funcionario ? faixaDoPapel(faixas, funcionario.papel) : 0;

  const administradores = useMemo(
    () => membros.filter((item) => item.papel === "owner" || item.papel === "manager"),
    [membros],
  );

  useEffect(() => {
    if (!funcionario) {
      setPercentual(0);
      return;
    }

    setPercentual(faixaDoPapel(faixas, funcionario.papel));
  }, [funcionario, faixas]);

  async function confirmar() {
    if (enviando) return;

    if (!funcionario) {
      setErro("Selecione o funcionário que recebe o desconto.");
      return;
    }

    if (percentual <= 0) {
      setErro("Informe um percentual maior que zero.");
      return;
    }

    if (percentual > limite) {
      setErro(
        "O limite para " +
          rotuloPapel[funcionario.papel].toLowerCase() +
          " é " +
          limite +
          "%.",
      );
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
        setErro(corpo?.message ?? "Não foi possível autorizar o desconto.");
        return;
      }

      aoConfirmar({ funcionario, percentual, adminEmail, adminSenha: senha });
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
        aria-labelledby="desc-func-titulo"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="desc-func-titulo" className="text-lg font-bold text-slate-900">
          Desconto para funcionário
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Exige a senha de um proprietário ou gerente. O desconto fica registrado no
          cupom e no relatório.
        </p>

        <div className="mt-5 grid gap-4">
          <Campo rotulo="Funcionário *">
            <select
              value={funcionarioId}
              onChange={(evento) => setFuncionarioId(evento.target.value)}
              className={classeInput}
            >
              <option value="">Selecione</option>
              {membros.map((item) => (
                <option key={item.membroId} value={item.membroId}>
                  {item.nome} · {rotuloPapel[item.papel]}
                </option>
              ))}
            </select>
          </Campo>

          {funcionario ? (
            <Campo rotulo={"Percentual (máx. " + limite + "% para " + rotuloPapel[funcionario.papel].toLowerCase() + ")"}>
              <input
                type="number"
                min={0}
                max={limite}
                step="0.5"
                value={percentual}
                onChange={(evento) => setPercentual(Number(evento.target.value))}
                className={classeInput}
              />
            </Campo>
          ) : null}

          <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">Autorização</p>
            <div className="mt-3 grid gap-3">
              <Campo rotulo="Administrador *">
                <select
                  value={adminEmail}
                  onChange={(evento) => setAdminEmail(evento.target.value)}
                  className={classeInput}
                >
                  <option value="">Selecione</option>
                  {administradores.map((item) => (
                    <option key={item.membroId} value={item.email}>
                      {item.nome} · {rotuloPapel[item.papel]}
                    </option>
                  ))}
                </select>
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
              className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {enviando ? "Autorizando..." : "Autorizar desconto"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
