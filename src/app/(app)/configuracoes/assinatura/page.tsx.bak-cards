"use client";

import { useEffect, useState } from "react";

type Plano = {
  id: string;
  nome: string;
  preco_mensal: number;
  preco_anual_mensal: number;
  limite_operadores: number | null;
  modulos: string[];
};

type Assinatura = {
  plano: { id: string; nome: string; limiteOperadores: number | null };
  status: "trialing" | "active" | "past_due" | "canceled" | "exempt";
  trialFim: string | null;
  periodoFim: string | null;
  diasRestantes: number | null;
  regular: boolean;
  operadoresUsados: number;
  operadoresLimite: number | null;
  cancelamentoAgendado: boolean;
};

type Dados = { assinatura: Assinatura; planos: Plano[]; podeGerenciar: boolean };

const rotulos: Record<Assinatura["status"], { texto: string; classe: string }> = {
  trialing: { texto: "Em teste", classe: "bg-amber-100 text-amber-800" },
  active: { texto: "Ativa", classe: "bg-emerald-100 text-emerald-800" },
  past_due: { texto: "Pagamento atrasado", classe: "bg-rose-100 text-rose-800" },
  canceled: { texto: "Cancelada", classe: "bg-rose-100 text-rose-800" },
  exempt: { texto: "Isenta", classe: "bg-slate-100 text-slate-700" },
};

const brl = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

const soDigitos = (valor: string) => valor.replace(/\D/g, "");

function mascaraDocumento(valor: string) {
  const digitos = soDigitos(valor).slice(0, 14);

  if (digitos.length <= 11) {
    return digitos
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  return digitos
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

export default function PaginaAssinatura() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [anual, setAnual] = useState(false);
  const [planoEscolhido, setPlanoEscolhido] = useState<Plano | null>(null);
  const [documento, setDocumento] = useState("");
  const [nome, setNome] = useState("");
  const [forma, setForma] = useState<"PIX" | "BOLETO">("PIX");
  const [enviando, setEnviando] = useState(false);
  const [erroCheckout, setErroCheckout] = useState("");

  useEffect(() => {
    let ativo = true;

    fetch("/api/v1/billing", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);
        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar a assinatura.");
        if (ativo) setDados(corpo);
      })
      .catch((falha) => {
        if (ativo) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, []);

  async function contratar() {
    if (!planoEscolhido) return;

    setErroCheckout("");
    setEnviando(true);

    try {
      const resposta = await fetch("/api/v1/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planoId: planoEscolhido.id,
          ciclo: anual ? "YEARLY" : "MONTHLY",
          formaPagamento: forma,
          nome,
          cpfCnpj: documento,
        }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível iniciar a contratação.");

      if (corpo?.linkPagamento) {
        window.location.href = corpo.linkPagamento;
        return;
      }

      setPlanoEscolhido(null);
      window.location.reload();
    } catch (falha) {
      setErroCheckout(falha instanceof Error ? falha.message : "Falha ao contratar.");
    } finally {
      setEnviando(false);
    }
  }

  if (carregando) return <p className="text-sm text-slate-500">Carregando assinatura...</p>;

  if (erro || !dados) {
    return (
      <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
        {erro || "Assinatura indisponível."}
      </p>
    );
  }

  const { assinatura, planos, podeGerenciar } = dados;
  const selo = rotulos[assinatura.status];
  const limite = assinatura.operadoresLimite;
  const ocupacao = limite ? Math.min(100, Math.round((assinatura.operadoresUsados / limite) * 100)) : 100;
  const documentoValido = soDigitos(documento).length === 11 || soDigitos(documento).length === 14;

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Assinatura</h1>
            <p className="mt-1 text-xs text-slate-500">
              Plano atual: <span className="font-semibold text-slate-700">{assinatura.plano.nome}</span>
            </p>
          </div>
          <span className={"rounded-full px-3 py-1 text-xs font-semibold " + selo.classe}>{selo.texto}</span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">
              {assinatura.status === "trialing" ? "Teste termina em" : "Próxima cobrança"}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {assinatura.diasRestantes === null
                ? "—"
                : assinatura.diasRestantes + (assinatura.diasRestantes === 1 ? " dia" : " dias")}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Equipe no plano</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {assinatura.operadoresUsados} de {limite ?? "ilimitado"}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
              <div className="h-2 rounded-full bg-purple-600" style={{ width: ocupacao + "%" }} />
            </div>
          </div>
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">Situação</p>
            <p className={"mt-1 text-sm font-semibold " + (assinatura.regular ? "text-emerald-700" : "text-rose-700")}>
              {assinatura.regular ? "Em dia" : "Regularize para continuar"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setAnual(false)}
          className={"rounded-full px-4 py-2 text-sm font-semibold " + (!anual ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")}
        >
          Mensal
        </button>
        <button
          type="button"
          onClick={() => setAnual(true)}
          className={"rounded-full px-4 py-2 text-sm font-semibold " + (anual ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")}
        >
          Anual · 20% off
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {planos.map((plano) => {
          const atual = plano.id === assinatura.plano.id;
          const preco = anual ? plano.preco_anual_mensal : plano.preco_mensal;

          return (
            <article
              key={plano.id}
              className={"flex min-w-0 flex-col rounded-3xl bg-white p-6 shadow-sm " + (atual ? "ring-2 ring-purple-500" : "")}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">{plano.nome}</h2>
                {atual ? (
                  <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">Atual</span>
                ) : null}
              </div>

              <p className="mt-3 text-3xl font-bold text-slate-900">
                {brl(preco)} <span className="text-sm font-medium text-slate-500">/mês</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">{anual ? brl(preco * 12) + " por ano" : "sem fidelidade"}</p>

              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
                <li>
                  {plano.limite_operadores === null
                    ? "Operadores de caixa ilimitados"
                    : plano.limite_operadores + (plano.limite_operadores === 1 ? " operador de caixa" : " operadores de caixa")}
                </li>
                <li>{plano.modulos.length} módulos liberados</li>
                <li>Precificação pela margem real</li>
                <li>Suporte por WhatsApp</li>
              </ul>

              {atual ? (
                <button type="button" disabled className="mt-5 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-500">
                  Plano atual
                </button>
              ) : podeGerenciar ? (
                <button
                  type="button"
                  onClick={() => {
                    setPlanoEscolhido(plano);
                    setErroCheckout("");
                  }}
                  className="mt-5 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  Contratar {plano.nome}
                </button>
              ) : (
                <button type="button" disabled className="mt-5 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-500">
                  Somente o dono contrata
                </button>
              )}
            </article>
          );
        })}
      </div>

      {planoEscolhido ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Contratar {planoEscolhido.nome}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {anual ? brl(planoEscolhido.preco_anual_mensal * 12) + " por ano" : brl(planoEscolhido.preco_mensal) + " por mês"}
                </p>
              </div>
              <button type="button" onClick={() => setPlanoEscolhido(null)} className="text-sm text-slate-500">
                Fechar
              </button>
            </div>

            <label className="mt-5 block text-xs font-semibold text-slate-700">
              Nome ou razão social
              <input
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                placeholder="Como está no documento"
              />
            </label>

            <label className="mt-3 block text-xs font-semibold text-slate-700">
              CPF ou CNPJ
              <input
                value={documento}
                onChange={(evento) => setDocumento(mascaraDocumento(evento.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                placeholder="000.000.000-00"
                inputMode="numeric"
              />
            </label>

            <div className="mt-3">
              <p className="text-xs font-semibold text-slate-700">Forma de pagamento</p>
              <div className="mt-2 flex gap-2">
                {(["PIX", "BOLETO"] as const).map((opcao) => (
                  <button
                    key={opcao}
                    type="button"
                    onClick={() => setForma(opcao)}
                    className={"flex-1 rounded-xl px-3 py-2 text-sm font-semibold " + (forma === opcao ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")}
                  >
                    {opcao === "PIX" ? "Pix" : "Boleto"}
                  </button>
                ))}
              </div>
            </div>

            {erroCheckout ? <p className="mt-3 text-xs font-medium text-rose-700">{erroCheckout}</p> : null}

            <button
              type="button"
              onClick={contratar}
              disabled={enviando || !documentoValido || nome.trim().length < 3}
              className="mt-5 w-full rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
            >
              {enviando ? "Gerando cobrança..." : "Gerar cobrança"}
            </button>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              O plano é liberado após a confirmação do pagamento. Você será levado à página de pagamento do Asaas.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
