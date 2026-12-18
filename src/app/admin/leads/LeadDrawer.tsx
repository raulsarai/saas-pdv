"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, dataHoraBr } from "../adminApi";
import { moeda } from "./charts";

export const STATUS_ROTULO: Record<string, string> = {
  new: "Novo",
  contacted: "Contatado",
  qualified: "Qualificado",
  trial: "Em teste",
  won: "Cliente",
  lost: "Perdido",
  disqualified: "Desqualificado",
};

export const STATUS_COR: Record<string, string> = {
  new: "bg-sky-100 text-sky-800",
  contacted: "bg-amber-100 text-amber-800",
  qualified: "bg-emerald-100 text-emerald-800",
  trial: "bg-amber-100 text-amber-800",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-100 text-rose-800",
  disqualified: "bg-slate-200 text-slate-700",
};

type Lead = {
  lead_key: string;
  origem_tipo: string;
  tenant_id: string | null;
  prospect_id: string | null;
  nome: string | null;
  empresa: string | null;
  email: string | null;
  telefone: string | null;
  uf: string | null;
  cidade: string | null;
  bairro: string | null;
  cep: string | null;
  segmento: string | null;
  tipo_negocio: string | null;
  tem_cnpj: boolean;
  fonte_declarada: string | null;
  detalhe_fonte: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  last_utm_source: string | null;
  referrer_host: string | null;
  landing_page: string | null;
  dispositivo: string | null;
  sistema: string | null;
  navegador: string | null;
  criado_em: string;
  plano: string | null;
  assinatura_status: string | null;
  trial_ends_at: string | null;
  first_paid_at: string | null;
  primeira_venda_em: string | null;
  vendas: number;
  produtos: number;
  clientes: number;
  score: number;
  status: string;
  owner_id: string | null;
  owner_email: string | null;
  lost_reason: string | null;
  next_followup_at: string | null;
};

type Nota = { id: string; canal: string; texto: string; followup: string | null; criada_em: string; autor: string | null };
type Evento = { quando: string; evento: string; pagina: string | null; origem: string | null; referrer: string | null; dispositivo: string | null };
type Fatura = { tipo: string; estado: string; valor: number; vencimento: string | null; pago_em: string | null };
type Detalhe = { lead: Lead; notas: Nota[]; eventos: Evento[]; faturas: Fatura[] };

export type Admin = { id: string; email: string };

const EVENTO_ROTULO: Record<string, string> = {
  page_view: "Visitou",
  form_start: "Começou o cadastro",
  form_submit: "Concluiu o cadastro",
  plan_view: "Viu os planos",
  checkout_open: "Abriu o pagamento",
};

const CANAL_ROTULO: Record<string, string> = { whatsapp: "WhatsApp", call: "Ligação", email: "E-mail", note: "Anotação" };

// Mesma regra do banco (visão lead_unificado), para explicar a pontuação.
export function explicarScore(lead: Lead) {
  const itens: { texto: string; pontos: number }[] = [];
  const somar = (condicao: boolean, texto: string, pontos: number) => {
    if (condicao) itens.push({ texto, pontos });
  };

  somar(Boolean(lead.telefone), "Tem telefone", 15);
  somar(lead.tem_cnpj, "Informou CNPJ", 10);
  somar(Boolean(lead.cep), "Endereço completo", 5);
  somar(lead.produtos >= 5, "Cadastrou 5 ou mais produtos", 15);
  somar(lead.vendas >= 1, "Fez a primeira venda", 25);
  somar(lead.vendas >= 10, "Fez 10 ou mais vendas", 10);
  somar(lead.plano === "pro" || lead.plano === "scale", "Escolheu plano Pro ou Scale", 10);
  somar(lead.fonte_declarada === "indicacao" || lead.fonte_declarada === "evento", "Veio de indicação ou evento", 10);

  return itens;
}

function mensagemWhatsapp(lead: Lead) {
  const nome = (lead.nome ?? "").split(" ")[0] || "tudo bem";
  const loja = lead.empresa ? ` da ${lead.empresa}` : "";

  if (lead.status === "trial") {
    return `Oi, ${nome}! Aqui é do LumosPDV. Vi que você está testando o sistema${loja}. Posso te ajudar a configurar alguma coisa?`;
  }

  if (lead.status === "won") {
    return `Oi, ${nome}! Aqui é do LumosPDV. Passando para saber como está sendo usar o sistema${loja}. Alguma dúvida ou sugestão?`;
  }

  return `Oi, ${nome}! Aqui é do LumosPDV. Vi seu interesse no sistema${loja}. Posso te contar como ele funciona?`;
}

function paraInputDataHora(iso: string | null) {
  if (!iso) return "";

  const data = new Date(iso);
  const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);

  return local.toISOString().slice(0, 16);
}

export default function LeadDrawer({
  chave,
  admins,
  aoFechar,
  aoAlterar,
}: {
  chave: string;
  admins: Admin[];
  aoFechar: () => void;
  aoAlterar: () => void;
}) {
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const [status, setStatus] = useState("new");
  const [dono, setDono] = useState("");
  const [motivo, setMotivo] = useState("");
  const [followup, setFollowup] = useState("");

  const [canal, setCanal] = useState("whatsapp");
  const [texto, setTexto] = useState("");
  const [notaFollowup, setNotaFollowup] = useState("");

  const carregar = useCallback(async () => {
    try {
      const corpo = await api<Detalhe>("/api/v1/admin/leads/detalhe?chave=" + encodeURIComponent(chave));

      setDetalhe(corpo);
      setStatus(corpo.lead.status);
      setDono(corpo.lead.owner_id ?? "");
      setMotivo(corpo.lead.lost_reason ?? "");
      setFollowup(paraInputDataHora(corpo.lead.next_followup_at));
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, [chave]);

  useEffect(() => {
    setDetalhe(null);
    carregar();
  }, [carregar]);

  async function salvar() {
    setOcupado(true);
    setAviso("");

    try {
      await api("/api/v1/admin/leads", {
        acao: "crm",
        chave,
        status,
        ownerId: dono || null,
        motivo: motivo || null,
        followup: followup || null,
      });

      setAviso("Acompanhamento salvo.");
      await carregar();
      aoAlterar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setOcupado(false);
    }
  }

  async function anotar() {
    setOcupado(true);
    setAviso("");

    try {
      await api("/api/v1/admin/leads", { acao: "nota", chave, canal, texto, followup: notaFollowup || null });

      setTexto("");
      setNotaFollowup("");
      await carregar();
      aoAlterar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao anotar.");
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    if (!detalhe?.lead.prospect_id) return;
    if (!window.confirm("Excluir este contato e todo o acompanhamento? Isso não pode ser desfeito.")) return;

    setOcupado(true);

    try {
      await api("/api/v1/admin/leads", { acao: "excluir", id: detalhe.lead.prospect_id });
      aoAlterar();
      aoFechar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao excluir.");
      setOcupado(false);
    }
  }

  const lead = detalhe?.lead;
  const digitos = (lead?.telefone ?? "").replace(/\D/g, "");

  const marcos: { quando: string; texto: string }[] = [];

  if (lead) {
    marcos.push({ quando: lead.criado_em, texto: lead.origem_tipo === "cadastro" ? "Criou a conta (teste grátis)" : "Contato registrado" });
    if (lead.primeira_venda_em) marcos.push({ quando: lead.primeira_venda_em, texto: "Fez a primeira venda" });
    if (lead.first_paid_at) marcos.push({ quando: lead.first_paid_at, texto: "Pagou a primeira fatura" });
  }

  const linhaDoTempo = [
    ...marcos,
    ...(detalhe?.eventos ?? []).map((e) => ({
      quando: e.quando,
      texto: (EVENTO_ROTULO[e.evento] ?? e.evento) + (e.pagina ? " (" + e.pagina + ")" : "") + (e.origem ? " · origem " + e.origem : ""),
    })),
  ].sort((a, b) => (a.quando < b.quando ? -1 : 1));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50" onClick={aoFechar}>
      <aside
        className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl"
        onClick={(evento) => evento.stopPropagation()}
        aria-label="Detalhes do lead"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900">{lead?.nome ?? "Carregando..."}</h2>
            <p className="truncate text-xs text-slate-500">{lead?.empresa ?? ""}</p>
          </div>
          <button type="button" onClick={aoFechar} className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">
            Fechar
          </button>
        </div>

        {erro ? <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{erro}</p> : null}

        {lead ? (
          <div className="mt-4 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (STATUS_COR[lead.status] ?? "bg-slate-200 text-slate-700")}>
                {STATUS_ROTULO[lead.status] ?? lead.status}
              </span>
              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">Pontuação {lead.score}/100</span>
              {digitos ? (
                <a
                  href={"https://wa.me/" + (digitos.startsWith("55") ? digitos : "55" + digitos) + "?text=" + encodeURIComponent(mensagemWhatsapp(lead))}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  WhatsApp
                </a>
              ) : null}
              {lead.tenant_id ? (
                <Link href={"/admin/lojas/" + lead.tenant_id} className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-800 hover:bg-slate-300">
                  Raio-X da loja
                </Link>
              ) : null}
            </div>

            <section>
              <h3 className="text-sm font-bold text-slate-900">Contato e negócio</h3>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  ["E-mail", lead.email],
                  ["Telefone", lead.telefone],
                  ["Cidade", [lead.bairro, lead.cidade, lead.uf].filter(Boolean).join(", ") || null],
                  ["CEP", lead.cep],
                  ["Segmento", lead.segmento],
                  ["Tipo de negócio", lead.tipo_negocio],
                  ["Plano", lead.plano],
                  ["Assinatura", lead.assinatura_status],
                  ["Produtos / vendas", lead.origem_tipo === "cadastro" ? lead.produtos + " / " + lead.vendas : null],
                  ["Clientes cadastrados", lead.origem_tipo === "cadastro" ? String(lead.clientes) : null],
                ].map(([rotulo, valor]) => (
                  <div key={rotulo as string} className="min-w-0">
                    <dt className="text-slate-500">{rotulo}</dt>
                    <dd className="truncate font-medium text-slate-900">{(valor as string | null) || "—"}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section>
              <h3 className="text-sm font-bold text-slate-900">Origem</h3>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {[
                  ["Declarou", [lead.fonte_declarada, lead.detalhe_fonte].filter(Boolean).join(" · ") || null],
                  ["Primeiro toque", [lead.utm_source, lead.utm_medium].filter(Boolean).join(" / ") || null],
                  ["Último toque", lead.last_utm_source],
                  ["Campanha", lead.utm_campaign],
                  ["Veio de", lead.referrer_host],
                  ["Página de entrada", lead.landing_page],
                  ["Dispositivo", [lead.dispositivo, lead.sistema, lead.navegador].filter(Boolean).join(" · ") || null],
                  ["Entrou em", dataHoraBr(lead.criado_em)],
                ].map(([rotulo, valor]) => (
                  <div key={rotulo as string} className="min-w-0">
                    <dt className="text-slate-500">{rotulo}</dt>
                    <dd className="truncate font-medium text-slate-900">{(valor as string | null) || "—"}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section>
              <h3 className="text-sm font-bold text-slate-900">Por que essa pontuação</h3>
              <ul className="mt-2 space-y-1 text-xs">
                {explicarScore(lead).map((item) => (
                  <li key={item.texto} className="flex justify-between border-b border-slate-100 pb-1">
                    <span className="text-slate-700">{item.texto}</span>
                    <span className="font-semibold text-slate-900">+{item.pontos}</span>
                  </li>
                ))}
                {explicarScore(lead).length === 0 ? <li className="text-slate-500">Ainda sem pontos.</li> : null}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 p-3">
              <h3 className="text-sm font-bold text-slate-900">Acompanhamento</h3>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Status
                  <select
                    value={status}
                    onChange={(evento) => setStatus(evento.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  >
                    {Object.entries(STATUS_ROTULO).map(([id, nome]) => (
                      <option key={id} value={id}>
                        {nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Responsável
                  <select
                    value={dono}
                    onChange={(evento) => setDono(evento.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  >
                    <option value="">Sem responsável</option>
                    {admins.map((admin) => (
                      <option key={admin.id} value={admin.id}>
                        {admin.email}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Próximo contato
                  <input
                    type="datetime-local"
                    value={followup}
                    onChange={(evento) => setFollowup(evento.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Motivo da perda
                  <input
                    value={motivo}
                    onChange={(evento) => setMotivo(evento.target.value)}
                    maxLength={200}
                    placeholder="Só se perdido"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={salvar}
                disabled={ocupado}
                className="mt-3 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {ocupado ? "Salvando..." : "Salvar acompanhamento"}
              </button>
              {aviso ? <p className="mt-2 text-xs font-medium text-slate-700">{aviso}</p> : null}
            </section>

            <section>
              <h3 className="text-sm font-bold text-slate-900">Anotações</h3>
              <div className="mt-2 grid grid-cols-[110px_1fr] gap-2">
                <select
                  value={canal}
                  onChange={(evento) => setCanal(evento.target.value)}
                  className="rounded-xl border border-slate-200 px-2 py-2 text-xs text-slate-900"
                >
                  {Object.entries(CANAL_ROTULO).map(([id, nome]) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </select>
                <textarea
                  value={texto}
                  onChange={(evento) => setTexto(evento.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="O que foi conversado?"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={notaFollowup}
                  onChange={(evento) => setNotaFollowup(evento.target.value)}
                  aria-label="Próximo contato"
                  className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={anotar}
                  disabled={ocupado || texto.trim().length < 1}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                >
                  Adicionar
                </button>
              </div>
              <ul className="mt-3 space-y-2">
                {detalhe?.notas.map((nota) => (
                  <li key={nota.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <p className="text-slate-900">{nota.texto}</p>
                    <p className="mt-1 text-slate-500">
                      {CANAL_ROTULO[nota.canal] ?? nota.canal} · {nota.autor ?? "sistema"} · {dataHoraBr(nota.criada_em)}
                      {nota.followup ? " · retornar em " + dataHoraBr(nota.followup) : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="text-sm font-bold text-slate-900">Linha do tempo</h3>
              <ol className="mt-2 space-y-1.5 border-l border-slate-200 pl-3 text-xs">
                {linhaDoTempo.map((item, indice) => (
                  <li key={indice}>
                    <span className="text-slate-500">{dataHoraBr(item.quando)}</span>
                    <span className="ml-2 text-slate-900">{item.texto}</span>
                  </li>
                ))}
              </ol>
            </section>

            {detalhe && detalhe.faturas.length > 0 ? (
              <section>
                <h3 className="text-sm font-bold text-slate-900">Faturas</h3>
                <ul className="mt-2 space-y-1 text-xs">
                  {detalhe.faturas.map((fatura, indice) => (
                    <li key={indice} className="flex justify-between border-b border-slate-100 pb-1">
                      <span className="text-slate-700">
                        {fatura.estado} · vence {fatura.vencimento ?? "—"}
                      </span>
                      <span className="font-semibold text-slate-900">{moeda(fatura.valor)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {lead.origem_tipo === "prospect" && lead.prospect_id ? (
              <button type="button" onClick={excluir} disabled={ocupado} className="text-xs font-semibold text-rose-700 underline">
                Excluir este contato (pedido do titular)
              </button>
            ) : null}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
