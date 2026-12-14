"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { brl, precoProduto } from "../lib/dominio";
import type { ItemCarrinho, Modalidade, Produto } from "../lib/dominio";
import { confirmar } from "../lib/dialogo";
import { useDados } from "../dados/DadosProvider";

type Pedido = {
  id: string;
  numero: number;
  status: string;
  customerName: string;
  customerPhone: string;
  modality: Modalidade;
  total: number;
  notes: string;
  fulfillment: "pickup" | "delivery";
  itens: { id: string; productId: string | null; variantId: string | null; nome: string; variacao: string; quantidade: number }[];
};

type Ativo = { id: string; numero: number; cuponsAntes: string[] };

type Contexto = {
  produtos: Produto[];
  carrinho: ItemCarrinho[];
  setCarrinho: (valor: ItemCarrinho[]) => void;
  setCliente: (valor: string) => void;
  setErroPdv: (valor: string) => void;
  itemPdv: { modalidade: Modalidade };
  modalidadesAtivas: { valor: Modalidade }[];
  cupons: { id: string; dataHora?: string; cancelada?: boolean; numero?: number }[];
};

const CHAVE = "pedido-catalogo-ativo";

export default function PedidosCatalogoPdv() {
  const dados = useDados() as unknown as Contexto;
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState<Ativo | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [mensagemErro, setMensagemErro] = useState(false);
  const ligando = useRef(false);
  const linkProfundoFeito = useRef(false);

  useEffect(() => {
    let guardado: Ativo | null = null;

    try {
      const salvo = sessionStorage.getItem(CHAVE);

      guardado = salvo ? (JSON.parse(salvo) as Ativo) : null;
    } catch {
      guardado = null;
    }

    if (!guardado) return;

    const alvo = guardado;

    // O pedido guardado só vale se ainda existir nesta loja e estiver em aberto.
    fetch(`/api/v1/catalogo/pedidos/${alvo.id}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);
        const status = corpo?.pedido?.status;

        if (!resposta.ok || !status || status === "billed" || status === "canceled") {
          sessionStorage.removeItem(CHAVE);
          return;
        }

        setAtivo(alvo);
      })
      .catch(() => null);
  }, []);

  async function atualizar() {
    try {
      const resposta = await fetch("/api/v1/catalogo/pedidos?status=abertos", { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);

      if (resposta.ok && Array.isArray(corpo?.pedidos)) setPedidos(corpo.pedidos as Pedido[]);
    } catch {
      // tenta de novo no próximo ciclo
    }
  }

  useEffect(() => {
    atualizar();

    const intervalo = setInterval(atualizar, 30000);

    return () => clearInterval(intervalo);
  }, []);

  async function carregar(pedido: Pedido) {
    if (dados.carrinho.length > 0) {
      const confirmado = await confirmar("O carrinho já tem itens. Substituir pelos itens do pedido?");

      if (!confirmado) return;
    }

    const modalidade = dados.modalidadesAtivas.some((item) => item.valor === pedido.modality)
      ? pedido.modality
      : dados.itemPdv.modalidade;

    const avisos: string[] = [];
    const itens: ItemCarrinho[] = [];

    for (const item of pedido.itens) {
      const produto = dados.produtos.find((candidato) => candidato.id === item.productId);
      const variacao = produto?.variacoes.find((candidata) => candidata.id === item.variantId);

      if (!produto || !variacao) {
        avisos.push(`${item.nome}: produto não encontrado`);
        continue;
      }

      const quantidade = Math.min(item.quantidade, variacao.estoque);

      if (quantidade <= 0) {
        avisos.push(`${item.nome}: sem estoque`);
        continue;
      }

      if (quantidade < item.quantidade) {
        avisos.push(`${item.nome}: só há ${quantidade} un. em estoque (pedido: ${item.quantidade})`);
      }

      itens.push({
        produtoId: produto.id,
        varianteId: variacao.id,
        modalidade,
        quantidade,
        precoPraticado: precoProduto(produto, modalidade),
      });
    }

    if (itens.length === 0) {
      dados.setErroPdv("Nenhum item do pedido pôde ser carregado. " + avisos.join(" · "));
      return;
    }

    dados.setCarrinho(itens);
    dados.setCliente(pedido.customerName);
    dados.setErroPdv(avisos.join(" · "));

    const novoAtivo: Ativo = { id: pedido.id, numero: pedido.numero, cuponsAntes: dados.cupons.map((cupom) => cupom.id) };

    ligando.current = false;
    setAtivo(novoAtivo);
    sessionStorage.setItem(CHAVE, JSON.stringify(novoAtivo));
    setAberto(false);
    setMensagem("");
    setMensagemErro(false);

    fetch(`/api/v1/catalogo/pedidos/${pedido.id}/pdv`, { method: "POST" }).catch(() => null);

    if (pedido.status === "new") {
      fetch(`/api/v1/catalogo/pedidos/${pedido.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "confirmed", reason: "" }),
      })
        .then(atualizar)
        .catch(() => null);
    }
  }

  function soltar() {
    setAtivo(null);
    sessionStorage.removeItem(CHAVE);
  }

  useEffect(() => {
    if (linkProfundoFeito.current || dados.produtos.length === 0) return;

    const id = new URLSearchParams(window.location.search).get("pedido");

    linkProfundoFeito.current = true;

    if (!id) return;

    window.history.replaceState(null, "", window.location.pathname);

    fetch(`/api/v1/catalogo/pedidos/${id}`, { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok || !corpo?.pedido) throw new Error(corpo?.message ?? "Pedido não encontrado.");

        const pedido = corpo.pedido as Pedido;

        if (pedido.status === "billed" || pedido.status === "canceled") {
          throw new Error(`O pedido nº ${pedido.numero} já foi encerrado.`);
        }

        await carregar(pedido);
      })
      .catch((falha) => {
        setMensagemErro(true);
        setMensagem(falha instanceof Error ? falha.message : "Não foi possível carregar o pedido.");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados.produtos.length]);

  useEffect(() => {
    if (!ativo || ligando.current || dados.carrinho.length > 0) return;

    const novas = dados.cupons
      .filter((cupom) => !ativo.cuponsAntes.includes(cupom.id) && !cupom.cancelada)
      .sort((a, b) => String(b.dataHora ?? "").localeCompare(String(a.dataHora ?? "")));

    const venda = novas[0];

    if (!venda) return;

    ligando.current = true;

    fetch(`/api/v1/catalogo/pedidos/${ativo.id}/venda`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saleId: venda.id }),
    })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível ligar o pedido à venda.");

        setMensagem(`Pedido nº ${ativo.numero} faturado${venda.numero ? ` na venda nº ${venda.numero}` : ""}.`);
      })
      .catch((falha) => {
        setMensagemErro(true);
        setMensagem(falha instanceof Error ? falha.message : "Não foi possível ligar o pedido à venda.");
      })
      .finally(() => {
        soltar();
        atualizar();
      });
  }, [ativo, dados.carrinho.length, dados.cupons]);

  if (pedidos.length === 0 && !ativo && !mensagem) return null;

  return (
    <div className="mb-4 space-y-2 text-slate-900">
      {mensagem ? (
        <p
          className={
            "rounded-2xl px-4 py-3 text-sm font-medium " +
            (mensagemErro ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800")
          }
        >
          {mensagem}
        </p>
      ) : null}

      {ativo ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-purple-50 px-4 py-3 text-sm text-purple-900">
          <span>
            Pedido nº {ativo.numero} do catálogo carregado no carrinho. Conclua a venda para faturá-lo.
          </span>
          <span className="flex items-center gap-3">
            <Link
              href={`/pedidos-catalogo?cancelar=${ativo.id}`}
              className="text-xs font-semibold text-rose-700 hover:text-rose-900"
            >
              Cancelar pedido
            </Link>
            <button type="button" onClick={soltar} className="text-xs font-semibold text-purple-700 hover:text-purple-900">
              Desvincular
            </button>
          </span>
        </div>
      ) : null}

      {pedidos.length > 0 ? (
        <div className="rounded-2xl bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setAberto((atual) => !atual)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-slate-800"
          >
            <span>
              Pedidos do catálogo aguardando
              <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800">{pedidos.length}</span>
            </span>
            <span className="text-slate-400">{aberto ? "▲" : "▼"}</span>
          </button>

          {aberto ? (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {pedidos.map((pedido) => (
                <li key={pedido.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-slate-900">
                      Nº {pedido.numero} · {pedido.customerName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {pedido.itens.map((item) => `${item.quantidade}× ${item.nome}`).join(", ")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {brl.format(pedido.total)} · {pedido.fulfillment === "pickup" ? "Retirada" : "Entrega"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => carregar(pedido)}
                      className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                    >
                      Carregar no carrinho
                    </button>
                    <Link
                      href={`/pedidos-catalogo?cancelar=${pedido.id}`}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Cancelar
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
