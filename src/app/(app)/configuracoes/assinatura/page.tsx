"use client";

import { useEffect, useState } from "react";
import ListaPlano from "../../../components/ListaPlano";
import { limparCacheAssinatura } from "../../../lib/useAssinatura";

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
  emTeste?: boolean;
  planoEscolhido?: string;
  descontoPct?: number;
  descontoAte?: string | null;
};

type Dados = { assinatura: Assinatura; planos: Plano[]; podeGerenciar: boolean };

type Forma = "PIX" | "CREDIT_CARD";

type Previa = {
  calculo: {
    tipo: "sem_custo" | "arrependimento" | "devolucao_desconto" | "reembolso_proporcional";
    valor_cobrar: number;
    valor_reembolsar: number;
    meses_usados: number;
    desconto_mensal: number;
  };
  jaSolicitado: boolean;
  periodoFim: string | null;
};

const rotulos: Record<Assinatura["status"], { texto: string; classe: string }> = {
  trialing: { texto: "Em teste", classe: "bg-amber-100 text-amber-800" },
  active: { texto: "Ativa", classe: "bg-emerald-100 text-emerald-800" },
  past_due: { texto: "Pagamento atrasado", classe: "bg-rose-100 text-rose-800" },
  canceled: { texto: "Cancelada", classe: "bg-rose-100 text-rose-800" },
  exempt: { texto: "Isenta", classe: "bg-slate-100 text-slate-700" },
};

const brl = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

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

function resumoCobranca(plano: Plano, anual: boolean, forma: Forma) {
  if (!anual) {
    return { titulo: brl(plano.preco_mensal) + " por mês", detalhe: "Cobrança mensal, sem fidelidade. Cancele quando quiser." };
  }

  if (forma === "PIX") {
    return {
      titulo: brl(plano.preco_anual_mensal * 12) + " à vista",
      detalhe: "Pagamento único por 12 meses, com 20% de desconto.",
    };
  }

  return {
    titulo: brl(plano.preco_anual_mensal) + " por mês, por 12 meses",
    detalhe: "Cobrança mensal no cartão com 20% de desconto e fidelidade de 12 meses. Não compromete o limite do cartão.",
  };
}

function valorCobrado(plano: Plano, anual: boolean, forma: Forma) {
  if (!anual) return plano.preco_mensal;

  return forma === "PIX" ? plano.preco_anual_mensal * 12 : plano.preco_anual_mensal;
}

type CupomInfo = { codigo: string; pct: number; meses: number | null };

function textoCancelamento(previa: Previa) {
  const c = previa.calculo;

  if (c.tipo === "arrependimento") {
    return `Você está dentro dos 7 dias de arrependimento. Devolvemos ${brl(c.valor_reembolsar)} e o acesso termina agora.`;
  }

  if (c.tipo === "devolucao_desconto") {
    return `Como o plano anual no cartão tem fidelidade de 12 meses, será cobrada a devolução do desconto dos ${c.meses_usados} mês(es) usados: ${brl(c.valor_cobrar)} (${brl(c.desconto_mensal)} por mês). As próximas mensalidades deixam de ser cobradas e o acesso segue até ${dataBr(previa.periodoFim)}.`;
  }

  if (c.tipo === "reembolso_proporcional") {
    return `Devolvemos ${brl(c.valor_reembolsar)}, que é o valor pago menos o preço mensal sem desconto de ${c.meses_usados} mês(es) usados. O acesso segue até o fim do mês em uso.`;
  }

  return `Sem custo. O acesso segue até ${dataBr(previa.periodoFim)}.`;
}

export default function PaginaAssinatura() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [anual, setAnual] = useState(false);
  const [planoEscolhido, setPlanoEscolhido] = useState<Plano | null>(null);
  const [documento, setDocumento] = useState("");
  const [nome, setNome] = useState("");
  const [forma, setForma] = useState<Forma>("PIX");
  const [aceiteFidelidade, setAceiteFidelidade] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroCheckout, setErroCheckout] = useState("");
  const [cupom, setCupom] = useState("");
  const [cupomInfo, setCupomInfo] = useState<CupomInfo | null>(null);
  const [erroCupom, setErroCupom] = useState("");
  const [validandoCupom, setValidandoCupom] = useState(false);

  const [previa, setPrevia] = useState<Previa | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erroCancelamento, setErroCancelamento] = useState("");
  const [resultadoCancelamento, setResultadoCancelamento] = useState<{ linkTaxa: string | null } | null>(null);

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

  const comFidelidade = anual && forma === "CREDIT_CARD";

  async function validarCupom() {
    setErroCupom("");
    setCupomInfo(null);
    setValidandoCupom(true);

    try {
      const resposta = await fetch("/api/v1/billing/cupom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: cupom }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Cupom inválido.");

      setCupomInfo(corpo as CupomInfo);
    } catch (falha) {
      setErroCupom(falha instanceof Error ? falha.message : "Cupom inválido.");
    } finally {
      setValidandoCupom(false);
    }
  }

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
          aceiteFidelidade: comFidelidade ? aceiteFidelidade : undefined,
          cupom: cupomInfo ? cupomInfo.codigo : undefined,
        }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível iniciar a contratação.");

      limparCacheAssinatura();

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

  async function abrirCancelamento() {
    setErroCancelamento("");
    setResultadoCancelamento(null);
    setMotivo("");

    const resposta = await fetch("/api/v1/billing/cancel", { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => null) : null;

    if (!resposta || !resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível calcular o cancelamento.");
      return;
    }

    setPrevia(corpo as Previa);
  }

  async function confirmarCancelamento() {
    setErroCancelamento("");
    setCancelando(true);

    try {
      const resposta = await fetch("/api/v1/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo, confirmar: true }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível cancelar.");

      limparCacheAssinatura();
      setResultadoCancelamento({ linkTaxa: corpo?.linkTaxa ?? null });
    } catch (falha) {
      setErroCancelamento(falha instanceof Error ? falha.message : "Falha ao cancelar.");
    } finally {
      setCancelando(false);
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
  const emTeste = assinatura.status === "trialing";
  const selo = rotulos[assinatura.status];
  const limite = assinatura.operadoresLimite;
  const ocupacao = limite ? Math.min(100, Math.round((assinatura.operadoresUsados / limite) * 100)) : 100;
  const documentoValido = soDigitos(documento).length === 11 || soDigitos(documento).length === 14;
  const podeCancelar =
    podeGerenciar &&
    !assinatura.cancelamentoAgendado &&
    (assinatura.status === "active" || assinatura.status === "past_due");
  const nomeEscolhido = planos.find((p) => p.id === assinatura.planoEscolhido)?.nome;

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Assinatura</h1>
            <p className="mt-1 text-xs text-slate-500">
              {emTeste ? (
                <>
                  Período de teste com <span className="font-semibold text-slate-700">todos os recursos do Scale</span>
                  {nomeEscolhido ? <> · plano escolhido: {nomeEscolhido}</> : null}
                </>
              ) : (
                <>
                  Plano atual: <span className="font-semibold text-slate-700">{assinatura.plano.nome}</span>
                </>
              )}
            </p>
          </div>
          <span className={"rounded-full px-3 py-1 text-xs font-semibold " + selo.classe}>{selo.texto}</span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p className="text-xs text-slate-500">{emTeste ? "Teste termina em" : "Próxima cobrança"}</p>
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

        {assinatura.descontoPct ? (
          <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            Desconto de {assinatura.descontoPct}% ativo
            {assinatura.descontoAte ? " até " + dataBr(assinatura.descontoAte) : ""}.
          </p>
        ) : null}

        {assinatura.cancelamentoAgendado ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Cancelamento solicitado. Seu acesso segue até {dataBr(assinatura.periodoFim)}.
          </p>
        ) : null}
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
          const atual = !emTeste && plano.id === assinatura.plano.id;
          const destaque = plano.id === "pro";
          const preco = anual ? plano.preco_anual_mensal : plano.preco_mensal;

          return (
            <article
              key={plano.id}
              className={"relative flex min-w-0 flex-col rounded-3xl bg-white p-6 shadow-sm " + (atual ? "ring-2 ring-purple-500" : destaque ? "shadow-lg ring-2 ring-orange-400" : "")}
            >
              {destaque ? (
                <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white shadow">
                  🔥 Melhor custo-benefício
                </span>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">{plano.nome}</h2>
                {atual ? (
                  <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800">Atual</span>
                ) : null}
              </div>

              <p className="mt-3 text-3xl font-bold text-slate-900">
                {brl(preco)} <span className="text-sm font-medium text-slate-500">/mês</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {anual
                  ? brl(preco * 12) + " por ano no PIX, ou 12x de " + brl(preco) + " no cartão (fidelidade de 12 meses)"
                  : "sem fidelidade"}
              </p>

              <ListaPlano plano={plano} planos={planos} />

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
                    setAceiteFidelidade(false);
                    setCupom("");
                    setCupomInfo(null);
                    setErroCupom("");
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

      {podeCancelar ? (
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Cancelar assinatura</h2>
          <p className="mt-1 text-xs text-slate-500">
            Você pode cancelar quando quiser. Antes, mostramos exatamente o que acontece com cobranças e devoluções.
          </p>
          <button
            type="button"
            onClick={abrirCancelamento}
            className="mt-4 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar assinatura
          </button>
        </div>
      ) : null}

      {planoEscolhido ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Contratar {planoEscolhido.nome}</h2>
                <p className="mt-1 text-xs text-slate-500">{resumoCobranca(planoEscolhido, anual, forma).titulo}</p>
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
                {(["PIX", "CREDIT_CARD"] as const).map((opcao) => (
                  <button
                    key={opcao}
                    type="button"
                    onClick={() => setForma(opcao)}
                    className={"flex-1 rounded-xl px-3 py-2 text-sm font-semibold " + (forma === opcao ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")}
                  >
                    {opcao === "PIX" ? "Pix" : "Cartão de crédito"}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {resumoCobranca(planoEscolhido, anual, forma).detalhe}
            </p>

            {assinatura.descontoPct ? (
              <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                Desconto de {assinatura.descontoPct}% ativo na sua conta
                {assinatura.descontoAte ? " até " + dataBr(assinatura.descontoAte) : ""}. Ele é aplicado ao valor.
              </p>
            ) : (
              <div className="mt-3">
                <p className="text-xs font-semibold text-slate-700">Cupom de desconto</p>
                <div className="mt-1 flex gap-2">
                  <input
                    value={cupom}
                    onChange={(evento) => {
                      setCupom(evento.target.value.toUpperCase());
                      setCupomInfo(null);
                      setErroCupom("");
                    }}
                    placeholder="Digite o cupom"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={validarCupom}
                    disabled={validandoCupom || cupom.trim().length < 3}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
                  >
                    {validandoCupom ? "..." : "Aplicar"}
                  </button>
                </div>
                {erroCupom ? <p className="mt-1 text-xs font-medium text-rose-700">{erroCupom}</p> : null}
                {cupomInfo ? (
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    {cupomInfo.pct}% de desconto
                    {cupomInfo.meses ? " por " + cupomInfo.meses + (cupomInfo.meses === 1 ? " mês" : " meses") : ""}:{" "}
                    {brl(valorCobrado(planoEscolhido, anual, forma) * (1 - cupomInfo.pct / 100))}
                    {anual && forma === "PIX" ? " à vista" : " por mês"}
                  </p>
                ) : null}
              </div>
            )}

            {comFidelidade ? (
              <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={aceiteFidelidade}
                  onChange={(evento) => setAceiteFidelidade(evento.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-purple-600"
                />
                <span>
                  Entendo que, se cancelar antes de 12 meses, devolvo o desconto dos meses já usados (
                  {brl(planoEscolhido.preco_mensal - planoEscolhido.preco_anual_mensal)} por mês), sem outra multa.
                </span>
              </label>
            ) : null}

            {erroCheckout ? <p className="mt-3 text-xs font-medium text-rose-700">{erroCheckout}</p> : null}

            <button
              type="button"
              onClick={contratar}
              disabled={enviando || !documentoValido || nome.trim().length < 3 || (comFidelidade && !aceiteFidelidade)}
              className="mt-5 w-full rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
            >
              {enviando ? "Gerando cobrança..." : forma === "PIX" ? "Gerar Pix" : "Ir para o pagamento"}
            </button>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              O plano é liberado após a confirmação do pagamento. Você será levado à página segura do Asaas. Em até 7
              dias após o primeiro pagamento, você pode desistir e receber tudo de volta.
            </p>
          </div>
        </div>
      ) : null}

      {previa ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
            {resultadoCancelamento ? (
              <>
                <h2 className="text-lg font-bold text-slate-900">Cancelamento registrado</h2>
                <p className="mt-2 text-sm text-slate-600">{textoCancelamento(previa)}</p>

                {resultadoCancelamento.linkTaxa ? (
                  <a
                    href={resultadoCancelamento.linkTaxa}
                    className="mt-4 block rounded-xl bg-purple-600 px-4 py-2.5 text-center text-sm font-semibold text-white"
                  >
                    Pagar devolução do desconto
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-3 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Fechar
                </button>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-slate-900">Cancelar assinatura</h2>
                {previa.jaSolicitado ? (
                  <p className="mt-2 text-sm text-slate-600">O cancelamento desta assinatura já foi solicitado.</p>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-slate-600">{textoCancelamento(previa)}</p>

                    <label className="mt-4 block text-xs font-semibold text-slate-700">
                      Quer contar o motivo? (opcional)
                      <textarea
                        value={motivo}
                        onChange={(evento) => setMotivo(evento.target.value)}
                        maxLength={300}
                        rows={3}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                      />
                    </label>

                    {erroCancelamento ? (
                      <p className="mt-3 text-xs font-medium text-rose-700">{erroCancelamento}</p>
                    ) : null}
                  </>
                )}

                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPrevia(null)}
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
                  >
                    Voltar
                  </button>
                  {!previa.jaSolicitado ? (
                    <button
                      type="button"
                      onClick={confirmarCancelamento}
                      disabled={cancelando}
                      className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {cancelando ? "Cancelando..." : "Confirmar cancelamento"}
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
