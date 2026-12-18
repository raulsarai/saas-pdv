"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAssinatura } from "../lib/useAssinatura";
import { encerrarSessao } from "../lib/autenticacao";

type Estagio = "ok" | "aviso" | "restrito" | "bloqueado";

const DIAS_ATE_BLOQUEIO = 16;

// ---------------------------------------------------------------------------
// Modo suporte: o administrador da plataforma vendo a loja, somente leitura.
// ---------------------------------------------------------------------------
function lerCookieSuporte() {
  if (typeof document === "undefined") return null;

  const par = document.cookie.split("; ").find((item) => item.startsWith("suporte="));

  if (!par) return null;

  const [ate, loja] = decodeURIComponent(par.slice("suporte=".length)).split("|");
  const fim = new Date(ate);

  if (Number.isNaN(fim.getTime()) || fim.getTime() <= Date.now()) return null;

  return { fim, loja: loja ?? "" };
}

function FaixaSuporte() {
  const [sessao, setSessao] = useState<{ fim: Date; loja: string } | null>(null);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    setSessao(lerCookieSuporte());
  }, []);

  if (!sessao) return null;

  async function sair() {
    setSaindo(true);

    await fetch("/api/v1/admin/suporte/encerrar", { method: "POST" }).catch(() => null);

    document.cookie = "suporte=; path=/; max-age=0";
    window.location.assign("/admin");
  }

  const hora = sessao.fim.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm"
    >
      <span>
        Modo suporte · somente leitura · {sessao.loja || "loja"} · até {hora}
      </span>
      <button
        type="button"
        onClick={sair}
        disabled={saindo}
        className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-900 disabled:opacity-60"
      >
        {saindo ? "Saindo..." : "Sair do modo suporte"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Avisos da plataforma (manutenção, novidades, alertas).
// ---------------------------------------------------------------------------
type Aviso = { id: string; titulo: string; mensagem: string; tipo: "info" | "aviso" | "manutencao" | "novidade"; link: string | null };

const estiloAviso: Record<Aviso["tipo"], string> = {
  info: "bg-sky-50 text-sky-900",
  aviso: "bg-amber-50 text-amber-900",
  manutencao: "bg-orange-50 text-orange-900",
  novidade: "bg-emerald-50 text-emerald-900",
};

const CHAVE_DISPENSADOS = "avisos-dispensados";
const VALIDADE_AVISOS_MS = 5 * 60_000;

let cacheAvisos: { lista: Aviso[]; em: number } | null = null;

async function carregarAvisos(): Promise<Aviso[]> {
  if (cacheAvisos && Date.now() - cacheAvisos.em < VALIDADE_AVISOS_MS) return cacheAvisos.lista;

  const resposta = await fetch("/api/v1/avisos", { cache: "no-store" }).catch(() => null);
  const corpo = resposta && resposta.ok ? ((await resposta.json().catch(() => null)) as { avisos?: Aviso[] } | null) : null;
  const lista = corpo?.avisos ?? [];

  cacheAvisos = { lista, em: Date.now() };

  return lista;
}

function lerDispensados(): string[] {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_DISPENSADOS) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function Avisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  useEffect(() => {
    let ativo = true;

    carregarAvisos().then((lista) => {
      if (!ativo) return;

      const dispensados = lerDispensados();

      setAvisos(lista.filter((aviso) => !dispensados.includes(aviso.id)));
    });

    return () => {
      ativo = false;
    };
  }, []);

  function dispensar(id: string) {
    try {
      localStorage.setItem(CHAVE_DISPENSADOS, JSON.stringify([...lerDispensados(), id].slice(-50)));
    } catch {
      // sem armazenamento, o aviso volta na próxima visita
    }

    setAvisos((atual) => atual.filter((aviso) => aviso.id !== id));
  }

  if (avisos.length === 0) return null;

  return (
    <>
      {avisos.map((aviso) => (
        <div
          key={aviso.id}
          role="status"
          className={"flex items-start justify-between gap-3 rounded-2xl px-4 py-2.5 text-sm shadow-sm " + estiloAviso[aviso.tipo]}
        >
          <p className="min-w-0">
            <span className="font-bold">{aviso.titulo}</span> {aviso.mensagem}
            {aviso.link ? (
              <>
                {" "}
                <a href={aviso.link} target="_blank" rel="noreferrer" className="font-semibold underline">
                  Saiba mais
                </a>
              </>
            ) : null}
          </p>
          <button
            type="button"
            onClick={() => dispensar(aviso.id)}
            aria-label="Dispensar aviso"
            className="shrink-0 text-lg leading-none opacity-60 hover:opacity-100"
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Teste grátis e bloqueio gradual por inadimplência.
// ---------------------------------------------------------------------------
function FaixaAssinatura() {
  const dados = useAssinatura();
  const caminho = usePathname();

  if (!dados) return null;

  const assinatura = dados.assinatura as typeof dados.assinatura & {
    estagio?: Estagio;
    diasAtraso?: number;
  };

  const estagio: Estagio = assinatura.estagio ?? "ok";
  const diasAtraso = assinatura.diasAtraso ?? 0;
  const naTelaDeAssinatura = caminho?.startsWith("/configuracoes/assinatura") ?? false;
  const podeRegularizar = dados.podeGerenciar;

  if (estagio === "bloqueado") {
    return (
      <>
        <p
          role="alert"
          className="rounded-2xl bg-rose-50 px-4 py-2 text-center text-sm font-semibold text-rose-900 shadow-sm"
        >
          Acesso bloqueado por falta de pagamento.
        </p>

        {!naTelaDeAssinatura && !lerCookieSuporte() ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
              <h2 className="text-lg font-bold text-slate-900">Assinatura vencida</h2>
              <p className="mt-2 text-sm text-slate-600">
                O acesso ao sistema foi bloqueado. Seus dados estão guardados e voltam assim que a assinatura for
                regularizada.
              </p>

              {podeRegularizar ? (
                <Link
                  href="/configuracoes/assinatura"
                  className="mt-5 block rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  Regularizar agora
                </Link>
              ) : (
                <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  Peça ao dono da loja para regularizar a assinatura.
                </p>
              )}

              <button
                type="button"
                onClick={async () => {
                  await encerrarSessao();
                  window.location.assign("/login");
                }}
                className="mt-3 text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Sair da conta
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  if (estagio === "restrito") {
    const restantes = Math.max(0, DIAS_ATE_BLOQUEIO - diasAtraso);

    return (
      <p
        role="alert"
        className="rounded-2xl bg-orange-50 px-4 py-2 text-center text-sm font-semibold text-orange-900 shadow-sm"
      >
        Assinatura em atraso: configurações e relatórios estão bloqueados. O PDV segue vendendo por mais {restantes}{" "}
        {restantes === 1 ? "dia" : "dias"}.{" "}
        {podeRegularizar && !naTelaDeAssinatura ? (
          <Link href="/configuracoes/assinatura" className="underline">
            Regularizar
          </Link>
        ) : null}
      </p>
    );
  }

  if (estagio === "aviso") {
    const restantes = Math.max(0, 8 - diasAtraso);

    return (
      <p
        role="status"
        className="rounded-2xl bg-amber-50 px-4 py-2 text-center text-sm font-semibold text-amber-900 shadow-sm"
      >
        {assinatura.status === "past_due" ? "Pagamento pendente" : "Seu teste terminou"}. Regularize em até {restantes}{" "}
        {restantes === 1 ? "dia" : "dias"} para não perder o acesso a configurações e relatórios.{" "}
        {podeRegularizar && !naTelaDeAssinatura ? (
          <Link href="/configuracoes/assinatura" className="underline">
            Regularizar
          </Link>
        ) : null}
      </p>
    );
  }

  if (assinatura.status !== "trialing") return null;

  const dias = assinatura.diasRestantes ?? 0;

  if (dias <= 0) return null;

  const classe = dias <= 3 ? "bg-amber-50 text-amber-900" : "bg-purple-50 text-purple-900";

  const texto =
    dias === 1
      ? "Teste grátis com todos os recursos do Scale · resta 1 dia."
      : `Teste grátis com todos os recursos do Scale · restam ${dias} dias.`;

  return (
    <p role="status" className={`rounded-2xl px-4 py-2 text-center text-sm font-semibold shadow-sm ${classe}`}>
      {texto}{" "}
      {podeRegularizar && !naTelaDeAssinatura ? (
        <Link href="/configuracoes/assinatura" className="underline">
          Assinar
        </Link>
      ) : null}
    </p>
  );
}

export default function FaixaTeste() {
  return (
    <>
      <FaixaSuporte />
      <FaixaAssinatura />
      <Avisos />
    </>
  );
}
