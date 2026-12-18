"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminNav from "./AdminNav";
import { encerrarSessao } from "@/app/lib/autenticacao";
import AcaoCobranca from "./AcaoCobranca";

type Cliente = {
  tenant_id: string;
  loja: string;
  slug: string;
  email_dono: string | null;
  plano: string;
  status: "trialing" | "active" | "past_due" | "canceled" | "exempt";
  ciclo: string;
  forma_pagamento: string | null;
  trial_fim: string | null;
  periodo_fim: string | null;
  mrr: number;
  cancelamento_agendado: boolean;
  criado_em: string;
  ultimo_pagamento: string | null;
  inativa_em: string | null;
  desconto_pct: number;
  desconto_ate: string | null;
};

type Metricas = {
  lojas: number;
  em_trial: number;
  ativas: number;
  inadimplentes: number;
  canceladas: number;
  cancelamento_agendado: number;
  mrr: number;
  arr: number;
};

type Lead = {
  origem: string;
  utm_origem: string;
  cadastros: number;
  em_trial: number;
  ativos: number;
};

type Dados = {
  email: string;
  papel?: "admin" | "suporte";
  metricas: Metricas | null;
  clientes: Cliente[];
  leads: Lead[];
};

const statusRotulo: Record<Cliente["status"], { texto: string; classe: string }> = {
  trialing: { texto: "Em teste", classe: "bg-amber-100 text-amber-800" },
  active: { texto: "Ativa", classe: "bg-emerald-100 text-emerald-800" },
  past_due: { texto: "Atrasada", classe: "bg-rose-100 text-rose-800" },
  canceled: { texto: "Cancelada", classe: "bg-slate-200 text-slate-700" },
  exempt: { texto: "Isenta", classe: "bg-sky-100 text-sky-800" },
};

const brl = (valor: number) =>
  Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

const nomePlano: Record<string, string> = { essencial: "Essencial", pro: "Pro", scale: "Scale" };

export default function PainelPlataforma() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | Cliente["status"]>("todas");
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);

  useEffect(() => {
    if (!menu) return;

    const fechar = () => setMenu(null);
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setMenu(null);
    };

    window.addEventListener("resize", fechar);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("keydown", tecla);

    return () => {
      window.removeEventListener("resize", fechar);
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("keydown", tecla);
    };
  }, [menu]);
  const [modal, setModal] = useState<{ tipo: "inativar" | "zerar"; cliente: Cliente } | null>(null);
  const [textoModal, setTextoModal] = useState("");
  const [forcarModal, setForcarModal] = useState(false);
  const [modalCobranca, setModalCobranca] = useState<{
    tipo: "plano" | "desconto" | "remover";
    cliente: Cliente;
  } | null>(null);

  const carregar = useCallback(async () => {
    setErro("");

    const resposta = await fetch("/api/v1/admin", { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => null) : null;

    if (!resposta || !resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar o painel.");
      setCarregando(false);
      return;
    }

    setDados(corpo as Dados);
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function agir(
    cliente: Cliente,
    acao: "estender_trial" | "isentar" | "inativar" | "reativar" | "zerar",
    extras: { dias?: number; motivo?: string; confirmacao?: string; forcar?: boolean } = {},
  ): Promise<boolean> {
    setOcupada(cliente.tenant_id);
    setAviso("");
    setMenu(null);

    try {
      const resposta = await fetch("/api/v1/admin/acoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: cliente.tenant_id, acao, ...extras }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Ação não concluída.");

      const textos = {
        isentar: cliente.loja + " agora está isenta.",
        estender_trial: cliente.loja + " com teste até " + dataBr(corpo?.trialFim ?? null) + ".",
        inativar: cliente.loja + " foi inativada. Ninguém da loja consegue entrar.",
        reativar: cliente.loja + " foi reativada.",
        zerar: cliente.loja + " foi zerada. Cadastros e movimento apagados.",
      };

      setAviso(textos[acao]);
      await carregar();

      return true;
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha na ação.");

      return false;
    } finally {
      setOcupada(null);
    }
  }

  async function confirmarModal() {
    if (!modal) return;

    const ok =
      modal.tipo === "inativar"
        ? await agir(modal.cliente, "inativar", { motivo: textoModal })
        : await agir(modal.cliente, "zerar", { confirmacao: textoModal, forcar: forcarModal });

    if (ok) setModal(null);
  }

  const lista = useMemo(() => {
    if (!dados) return [];

    const termo = busca.trim().toLowerCase();

    return dados.clientes.filter((cliente) => {
      if (filtro !== "todas" && cliente.status !== filtro) return false;
      if (!termo) return true;

      return (
        cliente.loja.toLowerCase().includes(termo) ||
        cliente.slug.toLowerCase().includes(termo) ||
        (cliente.email_dono ?? "").toLowerCase().includes(termo)
      );
    });
  }, [dados, busca, filtro]);

  async function sair() {
    await encerrarSessao();
    window.location.assign("/login");
  }

  if (carregando) {
    return <main className="min-h-screen bg-slate-100 p-8 text-sm text-slate-500">Carregando painel...</main>;
  }

  if (erro || !dados) {
    return (
      <main className="min-h-screen bg-slate-100 p-8">
        <p className="rounded-2xl bg-rose-50 px-5 py-4 text-sm font-medium text-rose-700">
          {erro || "Painel indisponível."}
        </p>
        <button onClick={sair} className="mt-4 text-sm font-semibold text-slate-600">
          Sair
        </button>
      </main>
    );
  }

  const m = dados.metricas;

  const cartoes = !m ? [] : [
    { titulo: "MRR", valor: brl(m.mrr), detalhe: "ARR de " + brl(m.arr) },
    { titulo: "Ativas", valor: String(m.ativas), detalhe: "assinaturas pagando" },
    { titulo: "Em teste", valor: String(m.em_trial), detalhe: "14 dias com Scale" },
    { titulo: "Inadimplentes", valor: String(m.inadimplentes), detalhe: "em atraso" },
    { titulo: "Canceladas", valor: String(m.canceladas), detalhe: String(m.cancelamento_agendado) + " com saída agendada" },
    { titulo: "Lojas", valor: String(m.lojas), detalhe: "sem contar isentas" },
  ];

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-4 text-white shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-white/70">LumosPDV</p>
            <h1 className="text-xl font-bold">Administração da plataforma</h1>
            <p className="text-xs text-white/80">
              {dados.email}
              {dados.papel === "suporte" ? " · suporte" : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/cobranca"
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-50"
            >
              Cobrança
            </Link>
            {dados.papel === "suporte" ? null : (
              <Link
                href="/admin/cupons"
                className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-50"
              >
                Cupons
              </Link>
            )}
            <button
              onClick={sair}
              className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
            >
              Sair
            </button>
          </div>
        </header>

        <AdminNav />

        <section className={"grid gap-3 sm:grid-cols-3 lg:grid-cols-6" + (cartoes.length === 0 ? " hidden" : "")}>
          {cartoes.map((cartao) => (
            <div key={cartao.titulo} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">{cartao.titulo}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{cartao.valor}</p>
              <p className="mt-1 text-[11px] text-slate-500">{cartao.detalhe}</p>
            </div>
          ))}
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">Lojas</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Buscar loja, slug ou e-mail"
                className="w-56 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <select
                value={filtro}
                onChange={(evento) => setFiltro(evento.target.value as typeof filtro)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              >
                <option value="todas">Todos os status</option>
                <option value="trialing">Em teste</option>
                <option value="active">Ativas</option>
                <option value="past_due">Atrasadas</option>
                <option value="canceled">Canceladas</option>
                <option value="exempt">Isentas</option>
              </select>
            </div>
          </div>

          {aviso ? (
            <p className="mt-3 rounded-xl bg-purple-50 px-4 py-2 text-sm font-medium text-purple-800">{aviso}</p>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Loja</th>
                  <th className="py-2 pr-3">Dono</th>
                  <th className="py-2 pr-3">Plano</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Cobrança</th>
                  <th className="py-2 pr-3">Vencimento</th>
                  <th className="py-2 pr-3 text-right">MRR</th>
                  <th className="py-2 pr-3">Último pgto</th>
                  <th className="py-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((cliente) => {
                  const selo = statusRotulo[cliente.status];
                  const vencimento =
                    cliente.status === "trialing" ? cliente.trial_fim : cliente.periodo_fim;

                  return (
                    <tr key={cliente.tenant_id} className="border-b border-slate-100 last:border-0">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{cliente.loja}</p>
                        <p className="text-xs text-slate-500">/{cliente.slug}</p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{cliente.email_dono ?? "—"}</td>
                      <td className="py-3 pr-3 text-slate-700">
                        {nomePlano[cliente.plano] ?? cliente.plano}
                        {cliente.desconto_pct > 0 ? (
                          <p className="text-[11px] font-semibold text-emerald-700">-{cliente.desconto_pct}%</p>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + selo.classe}>
                          {selo.texto}
                        </span>
                        {cliente.inativa_em ? (
                          <p className="mt-1 text-[11px] font-semibold text-rose-700">inativa desde {dataBr(cliente.inativa_em)}</p>
                        ) : null}
                        {cliente.cancelamento_agendado ? (
                          <p className="mt-1 text-[11px] text-amber-700">sai no fim do período</p>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">
                        {cliente.ciclo === "YEARLY" ? "Anual" : "Mensal"}
                        {cliente.forma_pagamento
                          ? " · " + (cliente.forma_pagamento === "CREDIT_CARD" ? "cartão" : "Pix")
                          : ""}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{dataBr(vencimento)}</td>
                      <td className="py-3 pr-3 text-right font-semibold text-slate-900">{brl(cliente.mrr)}</td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{dataBr(cliente.ultimo_pagamento)}</td>
                      <td className="relative flex items-center gap-2 py-3">
                        <Link
                          href={"/admin/lojas/" + cliente.tenant_id}
                          className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
                        >
                          Raio-X
                        </Link>
                        <button
                          type="button"
                          onClick={(evento) => {
                            if (menu === cliente.tenant_id) {
                              setMenu(null);
                              return;
                            }

                            const caixa = evento.currentTarget.getBoundingClientRect();
                            const cabeAbaixo = window.innerHeight - caixa.bottom > 380;

                            setMenuPos({
                              right: Math.max(8, window.innerWidth - caixa.right),
                              ...(cabeAbaixo
                                ? { top: caixa.bottom + 4 }
                                : { bottom: Math.max(8, window.innerHeight - caixa.top + 4) }),
                            });
                            setMenu(cliente.tenant_id);
                          }}
                          disabled={ocupada === cliente.tenant_id}
                          className={
                            "rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" +
                            (dados.papel === "suporte" ? " hidden" : "")
                          }
                        >
                          {ocupada === cliente.tenant_id ? "..." : "Ações"}
                        </button>

                        {menu === cliente.tenant_id ? (
                          <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                          <div
                            className="fixed z-50 w-52 overflow-y-auto rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-200"
                            style={menuPos ? { ...menuPos, maxHeight: "calc(100vh - 16px)" } : undefined}
                          >
                            {[7, 14, 30].map((dias) => (
                              <button
                                key={dias}
                                type="button"
                                onClick={() => agir(cliente, "estender_trial", { dias })}
                                className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Dar {dias} dias de teste
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => agir(cliente, "isentar")}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-sky-700 hover:bg-sky-50"
                            >
                              Isentar de cobrança
                            </button>
                            <div className="my-1 border-t border-slate-100" />
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                setModalCobranca({ tipo: "plano", cliente });
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Alterar plano
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                setModalCobranca({ tipo: cliente.desconto_pct > 0 ? "remover" : "desconto", cliente });
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            >
                              {cliente.desconto_pct > 0 ? "Remover desconto" : "Aplicar desconto"}
                            </button>
                            <div className="my-1 border-t border-slate-100" />
                            {cliente.inativa_em ? (
                              <button
                                type="button"
                                onClick={() => agir(cliente, "reativar")}
                                className="block w-full px-4 py-2 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                              >
                                Reativar loja
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setMenu(null);
                                  setTextoModal("");
                                  setModal({ tipo: "inativar", cliente });
                                }}
                                className="block w-full px-4 py-2 text-left text-xs font-semibold text-amber-700 hover:bg-amber-50"
                              >
                                Inativar loja
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setMenu(null);
                                setTextoModal("");
                                setForcarModal(false);
                                setModal({ tipo: "zerar", cliente });
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              Zerar dados da loja
                            </button>
                          </div>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {lista.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhuma loja com esse filtro.</p>
            ) : null}
          </div>
        </section>

        <section className={"rounded-3xl bg-white p-5 shadow-sm" + (dados.papel === "suporte" ? " hidden" : "")}>
          <h2 className="text-base font-bold text-slate-900">Origem dos cadastros</h2>
          <p className="mt-1 text-xs text-slate-500">De onde vieram as lojas e quantas continuam pagando.</p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Origem</th>
                  <th className="py-2 pr-3">UTM</th>
                  <th className="py-2 pr-3 text-right">Cadastros</th>
                  <th className="py-2 pr-3 text-right">Em teste</th>
                  <th className="py-2 text-right">Ativos</th>
                </tr>
              </thead>
              <tbody>
                {dados.leads.map((lead) => (
                  <tr key={lead.origem + lead.utm_origem} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 text-slate-700">{lead.origem}</td>
                    <td className="py-2 pr-3 text-xs text-slate-500">{lead.utm_origem}</td>
                    <td className="py-2 pr-3 text-right text-slate-900">{lead.cadastros}</td>
                    <td className="py-2 pr-3 text-right text-slate-900">{lead.em_trial}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">{lead.ativos}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {dados.leads.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum cadastro ainda.</p>
            ) : null}
          </div>
        </section>
      </div>
      {modalCobranca ? (
        <AcaoCobranca
          tipo={modalCobranca.tipo}
          cliente={modalCobranca.cliente}
          aoFechar={() => setModalCobranca(null)}
          aoConcluir={async (mensagem) => {
            setModalCobranca(null);
            setAviso(mensagem);
            await carregar();
          }}
        />
      ) : null}

      {modal ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            {modal.tipo === "inativar" ? (
              <>
                <h2 className="text-lg font-bold text-slate-900">Inativar {modal.cliente.loja}</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Ninguém da loja consegue entrar até você reativar. Os dados ficam guardados. A cobrança no Asaas
                  não é alterada.
                </p>
                <label className="mt-4 block text-xs font-semibold text-slate-700">
                  Motivo (opcional)
                  <input
                    value={textoModal}
                    onChange={(evento) => setTextoModal(evento.target.value)}
                    maxLength={300}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-rose-700">Zerar dados de {modal.cliente.loja}</h2>
                <p className="mt-2 text-sm text-slate-600">
                  Apaga produtos, categorias, clientes, vendas, caixa, compras, agenda, promoções e comissões. Mantém a
                  loja, a equipe, os papéis, as configurações, a assinatura, as faturas e a auditoria. Não tem volta.
                </p>
                <label className="mt-4 block text-xs font-semibold text-slate-700">
                  Para confirmar, digite o endereço da loja: <span className="font-mono">{modal.cliente.slug}</span>
                  <input
                    value={textoModal}
                    onChange={(evento) => setTextoModal(evento.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>

                {modal.cliente.status === "active" || modal.cliente.status === "past_due" ? (
                  <label className="mt-3 flex items-start gap-2 text-xs text-rose-700">
                    <input
                      type="checkbox"
                      checked={forcarModal}
                      onChange={(evento) => setForcarModal(evento.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-rose-600"
                    />
                    <span>Esta loja tem assinatura paga. Quero zerar mesmo assim.</span>
                  </label>
                ) : null}
              </>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={confirmarModal}
                disabled={
                  ocupada === modal.cliente.tenant_id ||
                  (modal.tipo === "zerar" &&
                    (textoModal.trim().toLowerCase() !== modal.cliente.slug.toLowerCase() ||
                      ((modal.cliente.status === "active" || modal.cliente.status === "past_due") && !forcarModal)))
                }
                className={
                  "flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 " +
                  (modal.tipo === "zerar" ? "bg-rose-600" : "bg-amber-600")
                }
              >
                {ocupada === modal.cliente.tenant_id
                  ? "Aguarde..."
                  : modal.tipo === "zerar"
                    ? "Zerar agora"
                    : "Inativar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
