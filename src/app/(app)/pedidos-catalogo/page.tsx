"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { brl, classeInput } from "../../lib/dominio";
import GuardaPlano from "../../components/GuardaPlano";

type Status = "new" | "confirmed" | "ready" | "billed" | "canceled";

type Pedido = {
  id: string;
  numero: number;
  status: Status;
  customerName: string;
  customerPhone: string;
  notes: string;
  fulfillment: "pickup" | "delivery";
  total: number;
  reservedUntil: string | null;
  reservaExpirada: boolean;
  saleId: string | null;
  canceledReason: string | null;
  createdAt: string;
  itens: { id: string; nome: string; variacao: string; quantidade: number; preco: number }[];
};

const rotulos: Record<Status, { texto: string; classe: string }> = {
  new: { texto: "Novo", classe: "bg-sky-100 text-sky-800" },
  confirmed: { texto: "Em separação", classe: "bg-amber-100 text-amber-800" },
  ready: { texto: "Pronto", classe: "bg-emerald-100 text-emerald-800" },
  billed: { texto: "Faturado", classe: "bg-slate-200 text-slate-700" },
  canceled: { texto: "Cancelado", classe: "bg-rose-100 text-rose-700" },
};

const abas = [
  { valor: "abertos", rotulo: "Em aberto" },
  { valor: "billed", rotulo: "Faturados" },
  { valor: "canceled", rotulo: "Cancelados" },
];

function linkWhatsapp(pedido: Pedido, texto: string) {
  const numero = pedido.customerPhone.length <= 11 ? `55${pedido.customerPhone}` : pedido.customerPhone;

  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

const motivosRapidos = [
  "Produto sem estoque",
  "Produto indisponível no momento",
  "Não conseguimos atender o prazo ou o endereço",
  "Pedido cancelado a pedido do cliente",
];

function textoCancelamento(pedido: Pedido, motivo: string) {
  return `Olá, ${pedido.customerName}! Infelizmente não conseguimos concluir o seu pedido nº ${pedido.numero}. Motivo: ${motivo}. Pedimos desculpas pelo transtorno. Se quiser, podemos sugerir outra opção.`;
}

function textoImprevisto(pedido: Pedido) {
  const lista = pedido.itens.map((item) => `• ${item.quantidade}x ${item.nome}${item.variacao ? ` (${item.variacao})` : ""}`).join("\n");

  return `Olá, ${pedido.customerName}! Sobre o seu pedido nº ${pedido.numero}:\n${lista}\nTivemos um imprevisto e precisamos combinar um ajuste. Podemos conversar?`;
}

function textoAviso(pedido: Pedido) {
  const retirada = pedido.fulfillment === "pickup" ? "para retirada" : "para entrega";

  if (pedido.status === "ready") return `Olá, ${pedido.customerName}! Seu pedido nº ${pedido.numero} está pronto ${retirada}.`;
  if (pedido.status === "confirmed") return `Olá, ${pedido.customerName}! Recebemos o pedido nº ${pedido.numero} e já estamos separando.`;

  return `Olá, ${pedido.customerName}! Sobre o seu pedido nº ${pedido.numero}:`;
}

export default function PedidosDoCatalogo() {
  const [aba, setAba] = useState("abertos");
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [avisoCancelamento, setAvisoCancelamento] = useState<{ pedido: Pedido; motivo: string } | null>(null);

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch(`/api/v1/catalogo/pedidos?status=${aba}`, { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar os pedidos.");

      setPedidos(corpo.pedidos as Pedido[]);
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    } finally {
      setCarregando(false);
    }
  }, [aba]);

  useEffect(() => {
    setCarregando(true);
    carregar();

    const intervalo = setInterval(carregar, 30000);

    return () => clearInterval(intervalo);
  }, [carregar]);

  async function mudar(id: string, status: "confirmed" | "ready" | "canceled", razao = "") {
    setOcupado(id);
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/catalogo/pedidos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason: razao }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível atualizar o pedido.");

      if (status === "canceled") {
        const alvo = pedidos.find((item) => item.id === id);

        if (alvo) setAvisoCancelamento({ pedido: alvo, motivo: razao });
      }

      setCancelando(null);
      setMotivo("");
      await carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao atualizar.");
    } finally {
      setOcupado("");
    }
  }

  useEffect(() => {
    if (carregando) return;

    const id = new URLSearchParams(window.location.search).get("cancelar");

    if (!id) return;

    window.history.replaceState(null, "", window.location.pathname);

    if (!pedidos.some((pedido) => pedido.id === id)) {
      setErro("Pedido não encontrado entre os pedidos em aberto. Ele pode já ter sido faturado ou cancelado.");
      return;
    }

    setCancelando(id);
    setMotivo("");
    setTimeout(() => document.getElementById(`pedido-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  }, [carregando, pedidos]);

  async function renovar(id: string) {
    setOcupado(id);
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/catalogo/pedidos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ renew: true }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível renovar a reserva.");

      await carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao renovar.");
    } finally {
      setOcupado("");
    }
  }

  return (
    <GuardaPlano recurso="catalogo.pedidos">
    <section className="space-y-5 text-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pedidos do catálogo</h1>
          <p className="text-xs text-slate-500">
            Pedidos feitos pelo catálogo online. Abra no PDV para receber o pagamento e dar baixa no estoque.
          </p>
        </div>
        <div className="flex gap-2">
          {abas.map((item) => (
            <button
              key={item.valor}
              type="button"
              onClick={() => setAba(item.valor)}
              className={
                "rounded-full px-4 py-2 text-sm font-semibold transition " +
                (aba === item.valor ? "bg-purple-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50")
              }
            >
              {item.rotulo}
            </button>
          ))}
        </div>
      </div>

      {avisoCancelamento ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>Pedido nº {avisoCancelamento.pedido.numero} cancelado. Avise {avisoCancelamento.pedido.customerName} agora.</span>
          <span className="flex gap-2">
            <a
              href={linkWhatsapp(avisoCancelamento.pedido, textoCancelamento(avisoCancelamento.pedido, avisoCancelamento.motivo))}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setAvisoCancelamento(null)}
              className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
            >
              Avisar no WhatsApp
            </a>
            <button type="button" onClick={() => setAvisoCancelamento(null)} className="px-2 font-semibold text-amber-800">
              Dispensar
            </button>
          </span>
        </div>
      ) : null}

      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}

      {carregando ? (
        <p className="rounded-3xl bg-white p-6 text-sm text-slate-500 shadow-sm">Carregando…</p>
      ) : pedidos.length === 0 ? (
        <p className="rounded-3xl bg-white p-6 text-sm text-slate-500 shadow-sm">Nenhum pedido nesta lista.</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {pedidos.map((pedido) => {
            const rotulo = rotulos[pedido.status];
            const aberto = pedido.status === "new" || pedido.status === "confirmed" || pedido.status === "ready";

            return (
              <li id={`pedido-${pedido.id}`} key={pedido.id} className="min-w-0 rounded-3xl bg-white p-5 text-slate-900 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-slate-900">Pedido nº {pedido.numero}</p>
                    <p className="text-xs text-slate-500">{new Date(pedido.createdAt).toLocaleString("pt-BR")}</p>
                  </div>
                  <span className={"rounded-full px-3 py-1 text-xs font-semibold " + rotulo.classe}>{rotulo.texto}</span>
                </div>

                <div className="mt-3 text-sm text-slate-700">
                  <p className="font-semibold">{pedido.customerName}</p>
                  <p className="text-xs text-slate-500">
                    {pedido.customerPhone} · {pedido.fulfillment === "pickup" ? "Retirada na loja" : "Entrega a combinar"}
                  </p>
                  {pedido.notes ? <p className="mt-1 rounded-xl bg-slate-50 px-3 py-2 text-xs">{pedido.notes}</p> : null}
                </div>

                <ul className="mt-3 divide-y divide-slate-100 text-sm text-slate-800">
                  {pedido.itens.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {item.quantidade}× {item.nome}
                        {item.variacao ? <span className="text-xs text-slate-500"> · {item.variacao}</span> : null}
                      </span>
                      <span className="shrink-0 font-medium">{brl.format(item.preco * item.quantidade)}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-2 text-right text-base font-bold text-slate-900">Total {brl.format(pedido.total)}</p>

                {aberto && pedido.reservedUntil ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={pedido.reservaExpirada ? "font-semibold text-amber-700" : "text-slate-500"}>
                      {pedido.reservaExpirada
                        ? "Reserva expirada: o estoque foi liberado"
                        : `Estoque reservado até ${new Date(pedido.reservedUntil).toLocaleString("pt-BR")}`}
                    </span>
                    <button
                      type="button"
                      disabled={ocupado === pedido.id}
                      onClick={() => renovar(pedido.id)}
                      className="rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                    >
                      Renovar reserva
                    </button>
                  </div>
                ) : null}
                {aberto && !pedido.reservedUntil ? <p className="mt-2 text-xs text-slate-500">Estoque reservado sem prazo.</p> : null}

                {pedido.status === "canceled" ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-rose-700">Motivo: {pedido.canceledReason ?? "—"}</p>
                    <a
                      href={linkWhatsapp(pedido, textoCancelamento(pedido, pedido.canceledReason ?? "imprevisto na loja"))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Avisar cliente
                    </a>
                  </div>
                ) : null}

                {aberto ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      href={`/pdv?pedido=${pedido.id}`}
                      className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                    >
                      Abrir no PDV
                    </Link>
                    {pedido.status === "new" ? (
                      <button
                        type="button"
                        disabled={ocupado === pedido.id}
                        onClick={() => mudar(pedido.id, "confirmed")}
                        className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-200 disabled:opacity-50"
                      >
                        Confirmar
                      </button>
                    ) : null}
                    {pedido.status !== "ready" ? (
                      <button
                        type="button"
                        disabled={ocupado === pedido.id}
                        onClick={() => mudar(pedido.id, "ready")}
                        className="rounded-xl bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-200 disabled:opacity-50"
                      >
                        Marcar pronto
                      </button>
                    ) : null}
                    <a
                      href={linkWhatsapp(pedido, textoImprevisto(pedido))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Avisar imprevisto
                    </a>
                    <a
                      href={linkWhatsapp(pedido, textoAviso(pedido))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                    >
                      Avisar cliente
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setCancelando(cancelando === pedido.id ? null : pedido.id);
                        setMotivo("");
                      }}
                      className="rounded-xl px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : null}

                {cancelando === pedido.id ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {motivosRapidos.map((texto) => (
                        <button
                          key={texto}
                          type="button"
                          onClick={() => setMotivo(texto)}
                          className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {texto}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={motivo}
                      onChange={(evento) => setMotivo(evento.target.value)}
                      placeholder="Motivo do cancelamento"
                      className={`${classeInput} min-w-0 flex-1`}
                    />
                    <button
                      type="button"
                      disabled={ocupado === pedido.id || motivo.trim().length < 3}
                      onClick={() => mudar(pedido.id, "canceled", motivo.trim())}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      Confirmar cancelamento
                    </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
    </GuardaPlano>
  );
}
