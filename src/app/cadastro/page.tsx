"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { autenticar, salvarSessao } from "../lib/autenticacao";
import { storageKeys } from "../lib/dominio";

const classeCampo =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-800 outline-none placeholder:text-slate-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 disabled:bg-slate-100";

function limparCacheLocal() {
  try {
    Object.values(storageKeys as Record<string, unknown>).forEach((chave) => {
      if (typeof chave === "string") localStorage.removeItem(chave);
    });
    localStorage.removeItem("beleza-login-v1");
    sessionStorage.removeItem("pedido-catalogo-ativo");
  } catch {
    // armazenamento indisponível
  }
}

function mascararWhatsapp(valor: string) {
  const d = valor.replace(/\D/g, "").slice(0, 11);

  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;

  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export default function CadastroPage() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [nomeLoja, setNomeLoja] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [website, setWebsite] = useState("");
  const [plano, setPlano] = useState("essencial");
  const [origem, setOrigem] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const escolhido = params.get("plano");

    if (escolhido && ["essencial", "pro", "scale"].includes(escolhido)) setPlano(escolhido);

    const coletado: Record<string, string> = {};

    for (const chave of ["utm_source", "utm_medium", "utm_campaign"]) {
      const valor = params.get(chave);
      if (valor) coletado[chave] = valor.slice(0, 80);
    }

    if (document.referrer) coletado.referrer = document.referrer.slice(0, 200);

    setOrigem(coletado);
  }, []);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (enviando) return;

    setErro("");

    if (!aceite) {
      setErro("Aceite os Termos de Uso e a Política de Privacidade para continuar.");
      return;
    }

    setEnviando(true);

    const resposta = await fetch("/api/public/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome,
        email,
        senha,
        nomeLoja,
        whatsapp,
        plano,
        aceiteTermos: aceite,
        website,
        origem,
      }),
    }).catch(() => null);

    if (!resposta) {
      setEnviando(false);
      setErro("Sem conexão. Verifique a internet e tente de novo.");
      return;
    }

    if (!resposta.ok) {
      const corpo = await resposta.json().catch(() => null);

      setEnviando(false);
      setErro(corpo?.message ?? "Não foi possível concluir o cadastro.");
      return;
    }

    document.cookie = "active_tenant_id=; Max-Age=0; Path=/; SameSite=Lax";

    const login = await autenticar(email, senha);

    if (!login.ok) {
      setEnviando(false);
      setErro("Sua conta foi criada, mas não conseguimos entrar automaticamente. Use a tela de login.");
      return;
    }

    limparCacheLocal();
    salvarSessao(login.sessao, true);
    window.location.assign("/escolher-plano?plano=" + plano);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <form onSubmit={enviar} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-8 shadow-lg">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Crie sua conta</h1>
          <p className="mt-1 text-sm text-slate-500">
            14 dias grátis para testar tudo. Sem cartão de crédito.
          </p>
        </div>

        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Seu nome
          <input
            required
            autoComplete="name"
            value={nome}
            disabled={enviando}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Maria da Silva"
            className={classeCampo}
          />
        </label>

        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Nome da loja
          <input
            required
            value={nomeLoja}
            disabled={enviando}
            onChange={(e) => setNomeLoja(e.target.value)}
            placeholder="Studio Maria Beleza"
            className={classeCampo}
          />
        </label>

        <label className="grid gap-1 text-sm font-medium text-slate-700">
          E-mail
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            disabled={enviando}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
            className={classeCampo}
          />
        </label>

        <label className="grid gap-1 text-sm font-medium text-slate-700">
          WhatsApp
          <input
            required
            inputMode="tel"
            autoComplete="tel"
            value={whatsapp}
            disabled={enviando}
            onChange={(e) => setWhatsapp(mascararWhatsapp(e.target.value))}
            placeholder="(11) 90000-0000"
            className={classeCampo}
          />
        </label>

        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Senha
          <span className="relative block">
            <input
              required
              minLength={8}
              type={mostrarSenha ? "text" : "password"}
              autoComplete="new-password"
              value={senha}
              disabled={enviando}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Mínimo de 8 caracteres"
              className={`${classeCampo} pr-24`}
            />
            <button
              type="button"
              onClick={() => setMostrarSenha((atual) => !atual)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
            >
              {mostrarSenha ? "Ocultar" : "Mostrar"}
            </button>
          </span>
        </label>

        <input
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
          name="website"
        />

        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={aceite}
            onChange={(e) => setAceite(e.target.checked)}
            className="mt-1 h-4 w-4 accent-purple-600"
          />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="font-semibold text-purple-700 underline">
              Termos de Uso
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank" className="font-semibold text-purple-700 underline">
              Política de Privacidade
            </Link>
            .
          </span>
        </label>

        {erro ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={enviando}
          className="w-full rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enviando ? "Criando sua loja..." : "Começar 14 dias grátis"}
        </button>

        <p className="text-center text-sm text-slate-500">
          Já tem conta?{" "}
          <Link href="/login" className="font-semibold text-purple-700">
            Entrar
          </Link>
        </p>
      </form>
    </main>
  );
}
