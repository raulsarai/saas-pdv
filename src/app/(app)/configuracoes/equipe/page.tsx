"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmar as confirmarDialogo } from "../../../lib/dialogo";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";

type Papel = "owner" | "manager" | "cashier";

type Membro = {
  userId: string;
  email: string;
  role: Papel;
  desde: string;
};

type MembroRbac = {
  membro_id: string;
  email: string;
  papel_base: string;
  custom_role_id: string | null;
  papel_nome: string | null;
};

type PapelCustom = { id: string; nome: string; base_role: string; is_system: boolean };

const nomes: Record<Papel, string> = {
  owner: "Proprietário",
  manager: "Gerente",
  cashier: "Operação",
};

export default function EquipePage() {
  const [membros, setMembros] = useState<Membro[]>([]);
  const [acessos, setAcessos] = useState<MembroRbac[]>([]);
  const [papeis, setPapeis] = useState<PapelCustom[]>([]);
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("cashier");
  const [papelNovo, setPapelNovo] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [trocando, setTrocando] = useState<string | null>(null);
  const [semConta, setSemConta] = useState<{ email: string; papel: Papel } | null>(null);
  const [criandoConta, setCriandoConta] = useState(false);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/team", { cache: "no-store" });
    const corpo = await resposta.json();

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar a equipe.");
      setCarregando(false);
      return;
    }

    setMembros(corpo.membros);

    const { data: rbac } = await supabaseBrowser.rpc("listar_membros");
    setAcessos((rbac ?? []) as MembroRbac[]);

    const { data: listaPapeis } = await supabaseBrowser.rpc("list_custom_roles");
    setPapeis((listaPapeis ?? []) as PapelCustom[]);

    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const acessoPorEmail = useMemo(() => {
    const mapa: Record<string, MembroRbac> = {};
    for (const item of acessos) mapa[item.email.toLowerCase()] = item;
    return mapa;
  }, [acessos]);

  async function convidar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");

    if (enviando) return;
    setEnviando(true);

    const resposta = await fetch("/api/v1/team/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: papel }),
    });

    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setEnviando(false);

      if (resposta.status === 404) {
        setSemConta({ email: email.trim(), papel });
        return;
      }

      setErro(corpo?.message ?? "Não foi possível convidar.");
      return;
    }

    if (papelNovo) {
      const { data: atualizado } = await supabaseBrowser.rpc("listar_membros");
      const linha = ((atualizado ?? []) as MembroRbac[]).find(
        (item) => item.email.toLowerCase() === email.trim().toLowerCase(),
      );

      if (!linha) {
        setEnviando(false);
        setErro("Pessoa adicionada, mas não foi possível localizar o cadastro para aplicar o papel personalizado.");
        await carregar();
        return;
      }

      const { error: erroPapel } = await supabaseBrowser.rpc("set_member_role", {
        p_member_id: linha.membro_id,
        p_role_id: papelNovo,
      });

      if (erroPapel) {
        setEnviando(false);
        setErro(`Pessoa adicionada, mas o papel personalizado falhou: ${erroPapel.message}`);
        await carregar();
        return;
      }
    }

    setEnviando(false);
    setEmail("");
    setPapelNovo("");
    setAviso("Pessoa adicionada à equipe.");
    await carregar();
  }

  async function criarContaEConvidar() {
    if (!semConta || criandoConta) return;

    setErro("");
    setAviso("");
    setCriandoConta(true);

    const resposta = await fetch("/api/v1/team/invite-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: semConta.email, role: semConta.papel }),
    });

    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setCriandoConta(false);
      setErro(corpo?.message ?? "Não foi possível criar a conta.");
      return;
    }

    if (papelNovo) {
      const { data: atualizado } = await supabaseBrowser.rpc("listar_membros");
      const linha = ((atualizado ?? []) as MembroRbac[]).find(
        (item) => item.email.toLowerCase() === semConta.email.toLowerCase(),
      );

      if (linha) {
        const { error: erroPapel } = await supabaseBrowser.rpc("set_member_role", {
          p_member_id: linha.membro_id,
          p_role_id: papelNovo,
        });

        if (erroPapel) {
          setErro(`Convite enviado, mas o papel personalizado falhou: ${erroPapel.message}`);
        }
      }
    }

    setCriandoConta(false);
    setSemConta(null);
    setEmail("");
    setPapelNovo("");
    setAviso("Convite enviado. A pessoa receberá um e-mail para criar a senha.");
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

  async function trocarPapelCustom(membro: MembroRbac, papelId: string) {
    setErro("");
    setAviso("");
    setTrocando(membro.membro_id);

    const { error } = await supabaseBrowser.rpc("set_member_role", {
      p_member_id: membro.membro_id,
      p_role_id: papelId || null,
    });

    setTrocando(null);

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(`Acesso de ${membro.email} atualizado.`);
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
    <div className="mx-auto max-w-3xl space-y-6 p-6 text-slate-800">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Equipe</h1>
        <p className="text-sm text-slate-500">
          O papel base define o que a pessoa pode fazer no sistema. O papel personalizado define o que ela vê no menu e nas telas.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      {semConta ? (
        <div className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50 p-4">
          <div>
            <p className="font-semibold text-slate-900">Ainda não existe conta para {semConta.email}</p>
            <p className="mt-1 text-sm text-slate-600">
              Podemos criar a conta e enviar um e-mail para a pessoa definir a senha. Ela entra na equipe
              assim que aceitar.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={criarContaEConvidar}
              disabled={criandoConta}
              className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {criandoConta ? "Enviando convite..." : "Criar conta e convidar"}
            </button>
            <button
              onClick={() => setSemConta(null)}
              disabled={criandoConta}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {carregando ? (
          <p className="p-6 text-center text-sm text-slate-500">Carregando equipe...</p>
        ) : membros.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Ninguém na equipe ainda.</p>
        ) : (
          membros.map((membro) => {
            const extra = acessoPorEmail[membro.email.toLowerCase()];

            return (
              <div
                key={membro.userId}
                className="grid items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0 md:grid-cols-[minmax(0,1fr)_170px_220px_96px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{membro.email}</p>
                  <p className="text-xs text-slate-500">
                    Na equipe desde {new Date(membro.desde).toLocaleDateString("pt-BR")}
                  </p>
                </div>

                <>
                  <select
                    value={membro.role}
                    onChange={(evento) => trocarPapel(membro.userId, evento.target.value as Papel)}
                    className={`${classeInput} block w-full`}
                    title="Papel base no banco"
                  >
                    {(Object.keys(nomes) as Papel[]).map((valor) => (
                      <option key={valor} value={valor}>
                        {nomes[valor]}
                      </option>
                    ))}
                  </select>

                  {extra ? (
                    <select
                      value={extra.custom_role_id ?? ""}
                      onChange={(evento) => trocarPapelCustom(extra, evento.target.value)}
                      disabled={trocando === extra.membro_id}
                      className={`${classeInput} block w-full`}
                      title="Papel personalizado (menu e telas)"
                    >
                      <option value="">Sem papel personalizado</option>
                      {papeis.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.nome}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="hidden md:block" aria-hidden="true" />
                  )}

                  <button
                    onClick={() => remover(membro.userId, membro.email)}
                    className="w-full rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
                  >
                    Remover
                  </button>
                </>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={convidar} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Adicionar pessoa</h2>
        <p className="text-sm text-slate-500">
          Se a pessoa ainda não tiver conta, você poderá criá-la e enviar um convite por e-mail.
        </p>

        <div className="flex flex-col gap-1">
          <label className="block text-sm font-medium text-slate-700">E-mail</label>
          <input
            type="email"
            required
            placeholder="email@exemplo.com"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            disabled={enviando}
            className={`${classeInput} block w-full`}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label className="block text-sm font-medium text-slate-700">Papel base</label>
            <select
              value={papel}
              onChange={(evento) => setPapel(evento.target.value as Papel)}
              disabled={enviando}
              className={`${classeInput} block w-full`}
            >
              {(Object.keys(nomes) as Papel[]).map((valor) => (
                <option key={valor} value={valor}>
                  {nomes[valor]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="block text-sm font-medium text-slate-700">Papel personalizado</label>
            <select
              value={papelNovo}
              onChange={(evento) => setPapelNovo(evento.target.value)}
              disabled={enviando}
              className={`${classeInput} block w-full`}
            >
              <option value="">Definir depois</option>
              {papeis.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          disabled={enviando}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enviando ? (
            <span className="flex items-center justify-center gap-2">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Adicionando...
            </span>
          ) : (
            "Adicionar"
          )}
        </button>

        <p className="text-xs text-slate-500">
          Se escolher um papel personalizado, ele é aplicado logo após a pessoa entrar na equipe.
        </p>
      </form>
    </div>
  );
}
