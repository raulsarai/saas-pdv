"use client";

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import {
  ACESSO_TESTE,
  MOSTRAR_ACESSO_TESTE,
  autenticar,
  carregarSessao,
  carregarTemaLogin,
  encerrarSessao,
  identificarTenant,
  salvarSessao,
} from "../lib/autenticacao";
import type { Sessao, TemaLogin } from "../lib/autenticacao";

const MAX_TENTATIVAS = 5;
const BLOQUEIO_SEGUNDOS = 30;

function estiloDoTema(tema: TemaLogin) {
  const estilo: Record<string, string> = {};

  Object.entries(tema.cores).forEach(([token, valor]) => {
    estilo[`--color-${token}`] = valor;
  });

  if (tema.cantos === "reto") {
    estilo["--radius-lg"] = "0.125rem";
    estilo["--radius-xl"] = "0.25rem";
    estilo["--radius-2xl"] = "0.375rem";
    estilo["--radius-3xl"] = "0.5rem";
  }

  if (tema.cantos === "arredondado") {
    estilo["--radius-lg"] = "0.75rem";
    estilo["--radius-xl"] = "1.125rem";
    estilo["--radius-2xl"] = "1.5rem";
    estilo["--radius-3xl"] = "2.25rem";
  }

  if (tema.corTextoCampos) estilo["--cor-campo"] = tema.corTextoCampos;
  if (tema.corFundo) estilo.backgroundColor = tema.corFundo;

  return estilo as unknown as CSSProperties;
}

const classeCampo =
  "w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[color:var(--cor-campo,#5e6278)] outline-none placeholder:text-slate-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:bg-slate-100";

function TelaLogin({
  tema,
  aoEntrar,
}: {
  tema: TemaLogin;
  aoEntrar: (sessao: Sessao) => void;
}) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [manterConectado, setManterConectado] = useState(true);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [tentativas, setTentativas] = useState(0);
  const [segundosRestantes, setSegundosRestantes] = useState(0);

  const estilo = useMemo(() => estiloDoTema(tema), [tema]);
  const bloqueado = segundosRestantes > 0;

  useEffect(() => {
    if (!bloqueado) return;

    const intervalo = setInterval(() => {
      setSegundosRestantes((atual) => Math.max(0, atual - 1));
    }, 1000);

    return () => clearInterval(intervalo);
  }, [bloqueado]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (bloqueado || carregando) return;

    setErro("");

    if (!email.trim() || !senha) {
      setErro("Informe o e-mail e a senha.");
      return;
    }

    setCarregando(true);

    const resultado = await autenticar(email, senha);

    setCarregando(false);

    if (resultado.ok) {
      salvarSessao(resultado.sessao, manterConectado);
      aoEntrar(resultado.sessao);
      return;
    }

    const proximas = tentativas + 1;

    if (proximas >= MAX_TENTATIVAS) {
      setTentativas(0);
      setSegundosRestantes(BLOQUEIO_SEGUNDOS);
      setErro("Muitas tentativas. Aguarde para tentar novamente.");
    } else {
      setTentativas(proximas);
      setErro(resultado.erro);
    }

    setSenha("");
  }

  return (
    <div
      style={estilo}
      className="grid min-h-screen bg-slate-100 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
    >
      <div
        className={`flex flex-col justify-center gap-6 p-8 text-white lg:p-16 ${
          tema.cabecalhoGradiente
            ? "bg-gradient-to-br from-fuchsia-600 to-purple-600"
            : "bg-purple-600"
        }`}
      >
        {tema.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tema.logo}
            alt={tema.nome}
            className="h-20 w-20 rounded-2xl bg-white object-contain p-2 shadow-lg"
          />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/20 text-3xl font-bold">
            {tema.nome.trim().charAt(0).toUpperCase() || "L"}
          </span>
        )}

        <div>
          <h1 className="text-3xl font-bold md:text-4xl">{tema.nome}</h1>
          {tema.slogan ? (
            <p className="mt-3 max-w-md text-fuchsia-100">{tema.slogan}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <form
          onSubmit={enviar}
          className="w-full max-w-md rounded-3xl bg-white p-8 shadow-lg"
        >
          <h2 className="text-2xl font-bold text-slate-900">Entrar</h2>
          <p className="mt-1 text-sm text-slate-500">
            Acesse com seu e-mail e senha.
          </p>

          <div className="mt-6 grid gap-4">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              E-mail
              <input
                type="email"
                autoComplete="username"
                value={email}
                disabled={carregando}
                onChange={(evento) => setEmail(evento.target.value)}
                placeholder="voce@empresa.com"
                className={classeCampo}
              />
            </label>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Senha
              <span className="relative block">
                <input
                  type={mostrarSenha ? "text" : "password"}
                  autoComplete="current-password"
                  value={senha}
                  disabled={carregando}
                  onChange={(evento) => setSenha(evento.target.value)}
                  placeholder="Sua senha"
                  className={`${classeCampo} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {mostrarSenha ? "Ocultar" : "Mostrar"}
                </button>
              </span>
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={manterConectado}
                onChange={(evento) => setManterConectado(evento.target.checked)}
                className="h-4 w-4 accent-purple-600"
              />
              Manter conectado neste dispositivo
            </label>

            {erro ? (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700"
              >
                {erro}
                {bloqueado ? ` (${segundosRestantes}s)` : ""}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={carregando || bloqueado}
              className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {carregando ? "Entrando..." : "Entrar"}
            </button>
          </div>

          {MOSTRAR_ACESSO_TESTE ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              <p className="font-semibold">Acesso de teste</p>
              <p className="mt-1">E-mail: {ACESSO_TESTE.email}</p>
              <p>Senha: {ACESSO_TESTE.senha}</p>
              <button
                type="button"
                onClick={() => {
                  setEmail(ACESSO_TESTE.email);
                  setSenha(ACESSO_TESTE.senha);
                  setErro("");
                }}
                className="mt-2 rounded-lg bg-amber-100 px-3 py-1 font-semibold hover:bg-amber-200"
              >
                Preencher automaticamente
              </button>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}

export default function GuardaLogin({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<"carregando" | "login" | "autenticado">(
    "carregando"
  );
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [tema, setTema] = useState<TemaLogin | null>(null);

  useEffect(() => {
    const atual = carregarSessao();

    setTema(carregarTemaLogin());
    setSessao(atual);
    setEstado(atual ? "autenticado" : "login");
  }, []);

  useEffect(() => {
    if (estado === "login" && tema) {
      document.title = `Entrar - ${tema.nome}`;
    }
  }, [estado, tema]);

  function sair() {
    encerrarSessao();
    setTema(carregarTemaLogin());
    setSessao(null);
    setEstado("login");
  }

  if (estado === "carregando" || !tema) {
    return <div className="min-h-screen bg-slate-100" />;
  }

  if (estado === "login") {
    return (
      <TelaLogin
        tema={tema}
        aoEntrar={(nova) => {
          setSessao(nova);
          setEstado("autenticado");
        }}
      />
    );
  }

  return (
    <>
      {children}

      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-full bg-white/95 py-1.5 pl-4 pr-1.5 text-xs shadow-lg ring-1 ring-slate-200 backdrop-blur">
        <span className="max-w-[170px] truncate font-medium text-slate-600">
          {sessao?.email} • {identificarTenant()}
        </span>
        <button
          onClick={sair}
          className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
        >
          Sair
        </button>
      </div>
    </>
  );
}