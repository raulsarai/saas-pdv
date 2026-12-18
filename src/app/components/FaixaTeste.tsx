"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAssinatura } from "../lib/useAssinatura";
import { encerrarSessao } from "../lib/autenticacao";

type Estagio = "ok" | "aviso" | "restrito" | "bloqueado";

const DIAS_ATE_BLOQUEIO = 16;

// Faixa de avisos da assinatura: teste grátis e bloqueio gradual por inadimplência.
export default function FaixaTeste() {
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

        {!naTelaDeAssinatura ? (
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
