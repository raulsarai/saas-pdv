"use client";

import { useCallback, useEffect, useState } from "react";
import { confirmar as confirmarDialogo } from "../../../lib/dialogo";

type Papel = "owner" | "manager" | "cashier";

type Membro = {
  userId: string;
  email: string;
  role: Papel;
  desde: string;
};

const nomes: Record<Papel, string> = {
  owner: "Proprietário",
  manager: "Gerente",
  cashier: "Operador de caixa",
};

export default function EquipePage() {
  const [membros, setMembros] = useState<Membro[]>([]);
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("cashier");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/team", { cache: "no-store" });
    const corpo = await resposta.json();

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar a equipe.");
      return;
    }

    setMembros(corpo.membros);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function convidar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");

    const resposta = await fetch("/api/v1/team/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: papel }),
    });

    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível convidar.");
      return;
    }

    setEmail("");
    setAviso("Pessoa adicionada à equipe.");
    await carregar();
  }

  async function trocarPapel(userId: string, role: Papel) {
    setErro("");
    setAviso("");

    const resposta = await fetch(`/api/v1/team/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });

    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível alterar o papel.");
      return;
    }

    await carregar();
  }

  async function remover(userId: string, emailMembro: string) {
    if (!(await confirmarDialogo(`Remover ${emailMembro} da equipe?`))) return;

    setErro("");
    setAviso("");

    const resposta = await fetch(`/api/v1/team/${userId}`, { method: "DELETE" });
    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível remover.");
      return;
    }

    setAviso("Pessoa removida da equipe.");
    await carregar();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Equipe</h1>
        <p className="text-sm text-slate-500">
          Proprietário altera tudo. Gerente cuida do catálogo e do caixa. Operador vende no PDV.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p>
      ) : null}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {membros.map((membro) => (
          <div
            key={membro.userId}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-0"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{membro.email}</p>
              <p className="text-xs text-slate-500">
                Na equipe desde {new Date(membro.desde).toLocaleDateString("pt-BR")}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={membro.role}
                onChange={(evento) => trocarPapel(membro.userId, evento.target.value as Papel)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {(Object.keys(nomes) as Papel[]).map((valor) => (
                  <option key={valor} value={valor}>
                    {nomes[valor]}
                  </option>
                ))}
              </select>

              <button
                onClick={() => remover(membro.userId, membro.email)}
                className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
              >
                Remover
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={convidar} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Adicionar pessoa</h2>
        <p className="text-sm text-slate-500">
          A pessoa precisa já ter uma conta criada com este e-mail.
        </p>

        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            placeholder="email@exemplo.com"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            className="min-w-52 flex-1 rounded-xl border border-slate-200 px-3 py-2"
          />

          <select
            value={papel}
            onChange={(evento) => setPapel(evento.target.value as Papel)}
            className="rounded-xl border border-slate-200 px-3 py-2"
          >
            {(Object.keys(nomes) as Papel[]).map((valor) => (
              <option key={valor} value={valor}>
                {nomes[valor]}
              </option>
            ))}
          </select>

          <button className="rounded-xl bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-700">
            Adicionar
          </button>
        </div>
      </form>
    </div>
  );
}
