"use client";

import MotivoCancelamento from "../../components/MotivoCancelamento";
import type { Cupom as CupomPdv } from "../../lib/dominio";
import CancelarVenda from "../../components/CancelarVenda";
import Cortesia from "../../components/Cortesia";
import { useEffect, useRef, useState } from "react";
import {
  brl,
  classeInput,
  estoqueTotal,
  formasPagamento,
  precoProduto,
  rotuloVariacao,
} from "../../lib/dominio";
import type { FormaPagamento, Modalidade, Produto } from "../../lib/dominio";
import { BotaoExcluir, Campo, Miniatura } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import { useDados } from "../../dados/DadosProvider";
import SelectBusca from "../../components/SelectBusca";
import { confirmar as confirmarDialogo } from "../../lib/dialogo";
import NovoClienteRapido from "../../components/NovoClienteRapido";
import PedidosCatalogoPdv from "../../components/PedidosCatalogoPdv";
import PagamentosVenda from "../../components/PagamentosVenda";
import VendedorVenda from "../../components/VendedorVenda";
import ComissaoVendedor from "../../components/ComissaoVendedor";
import { usePlano } from "../../lib/usePlano";
import DescontoFuncionario from "../../components/DescontoFuncionario";
import type { MembroEquipe } from "../../components/DescontoFuncionario";

export default function PaginaPdv() {
  const { permite, carregando: carregandoPlano } = usePlano();
  const [cancelando, setCancelando] = useState<{ id: string; numero: number; total: number } | null>(null);
  const dadosCancelamento = useDados();

  async function atualizarListasPdv() {
    try {
      const [respostaVendas, respostaProdutos] = await Promise.all([
        fetch("/api/v1/sales", { cache: "no-store" }),
        fetch("/api/v1/products", { cache: "no-store" }),
      ]);
      const vendasServidor = await respostaVendas.json().catch(() => null);
      const produtosServidor = await respostaProdutos.json().catch(() => null);

      if (respostaVendas.ok && Array.isArray(vendasServidor?.cupons)) {
        dadosCancelamento.setCupons(vendasServidor.cupons);
        dadosCancelamento.setVendas(vendasServidor.vendas ?? []);
      }

      if (respostaProdutos.ok && Array.isArray(produtosServidor?.produtos)) {
        dadosCancelamento.setProdutos(produtosServidor.produtos);
      }
    } catch {
      // a lista é corrigida no próximo carregamento
    }
  }
  const [verMotivo, setVerMotivo] = useState<CupomPdv | null>(null);
  const contextoVendas = useDados() as unknown as {
    setCupons?: (fn: (atual: { id: string }[]) => { id: string }[]) => void;
    setVendas?: (fn: (atual: { cupomId: string }[]) => { cupomId: string }[]) => void;
    setProdutos?: (valor: unknown) => void;
  };
  const [cortesiaAberto, setCortesiaAberto] = useState(false);
  const {
    busca,
    setBusca,
    filtroCategoria,
    setFiltroCategoria,
    filtroSub,
    setFiltroSub,
    categorias,
    categoriaFiltro,
    produtos,
    produtosFiltrados,
    itemPdv,
    setItemPdv,
    carrinho,
    setCarrinho,
    removerDoCarrinho,
    erroPdv,
    setErroPdv,
    cliente,
    setCliente,
    clientes,
    formaPagamento,
    setFormaPagamento,
    vendedorId,
    setVendedorId,
    pagamentos,
    setPagamentos,
    desconto,
    setDesconto,
    descontoFuncionario,
    setDescontoFuncionario,
    descontoFuncionarioValor,
    funcionarioDesconto,
    setFuncionarioDesconto,
    setAutorizacaoFuncionario,
    autorizacaoFuncionario,
    cortesia,
    setCortesia,
    motivoCortesia,
    setMotivoCortesia,
    autorizacaoCortesia,
    setAutorizacaoCortesia,
    cashbackDisponivel,
    promocaoAtiva,
    economiaPromocao,
    precoComPromocao,
    usarCashback,
    setUsarCashback,
    cashbackValor,
    setCashbackValor,
    consultandoCashback,
    consultarCashback,
    subtotalCarrinho,
    descontoAplicado,
    totalCarrinho,
    finalizarVenda,
    config,
    modalidadesAtivas,
    imagemDoProduto,
    nomeCategoria,
    todosAtributos,
    modoCaixa,
    entrarModoCaixa,
    cupons,
    abrirCupom,
    excluirCupom,
  } = useDados();

  const [produtoVariacao, setProdutoVariacao] = useState<Produto | null>(null);
  const [codigo, setCodigo] = useState("");
  const campoCodigo = useRef<HTMLInputElement>(null);
  const [novoClienteAberto, setNovoClienteAberto] = useState(false);
  const [descontoAberto, setDescontoAberto] = useState(false);
  const [membrosEquipe, setMembrosEquipe] = useState<MembroEquipe[]>([]);
  const [clientesNovos, setClientesNovos] = useState<{ valor: string; rotulo: string }[]>([]);

  const modalidadesPermitidas = modalidadesAtivas.filter(
    (item) => item.valor !== "atacado" || permite("pdv.atacado"),
  );
  const modalidade = itemPdv.modalidade;

  useEffect(() => {
    if (!carregandoPlano && itemPdv.modalidade === "atacado" && !permite("pdv.atacado")) {
      setItemPdv((atual) => ({ ...atual, modalidade: "varejo" }));
    }
  }, [carregandoPlano, itemPdv.modalidade, permite, setItemPdv]);

  useEffect(() => {
    if (carrinho.length === 0 && (cortesia || motivoCortesia)) {
      setCortesia(false);
      setMotivoCortesia("");
      setAutorizacaoCortesia(null);
    }
  }, [carrinho.length, cortesia, motivoCortesia, setCortesia, setMotivoCortesia, setAutorizacaoCortesia]);
  const produtoModal = produtoVariacao;
  const totalUnidades = carrinho.reduce((soma, item) => soma + item.quantidade, 0);
  const opcoesClientesBase: { valor: string; rotulo: string }[] = (
    (clientes ?? []) as unknown as { nome?: string; telefone?: string }[]
  ).map((item) => ({
    valor: item.nome ?? "",
    rotulo: item.telefone ? (item.nome ?? "") + " · " + item.telefone : (item.nome ?? ""),
  }));
  const opcoesClientes = [
    ...opcoesClientesBase,
    ...clientesNovos.filter(
      (novo) => !opcoesClientesBase.some((base) => base.valor === novo.valor),
    ),
  ];
  const subcategoriasComProdutos = new Set(
    produtos.map((item) => item.subcategoriaId).filter(Boolean),
  );

  useEffect(() => {
    let cancelado = false;

    fetch('/api/v1/team', { cache: 'no-store' })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok || cancelado) return;

        setMembrosEquipe(
          (corpo?.membros ?? []).map((item: { userId: string; email: string; role: 'owner' | 'manager' | 'cashier' }) => ({
            membroId: item.userId,
            nome: item.email.split('@')[0],
            email: item.email,
            papel: item.role,
          })),
        );
      })
      .catch(() => null);

    return () => {
      cancelado = true;
    };
  }, []);

  const temFuncionarios = membrosEquipe.some((item) => item.papel !== 'owner');

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "F2") {
        evento.preventDefault();
        campoCodigo.current?.focus();
      }

      if (evento.key === "Escape") setProdutoVariacao(null);
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  function quantidadeNoCarrinho(varianteId: string, ignorarIndice = -1) {
    return carrinho.reduce(
      (soma, item, indice) =>
        item.varianteId === varianteId && indice !== ignorarIndice
          ? soma + item.quantidade
          : soma,
      0,
    );
  }

  function trocarModalidade(nova: Modalidade) {
    setItemPdv((atual) => ({ ...atual, modalidade: nova }));
  }

  function adicionarRapido(produtoItem: Produto, varianteId: string) {
    const variacao = produtoItem.variacoes.find((item) => item.id === varianteId);

    if (!variacao) return;

    if (quantidadeNoCarrinho(varianteId) + 1 > variacao.estoque) {
      setErroPdv(`Estoque insuficiente. Disponível: ${variacao.estoque} un.`);
      return;
    }

    setErroPdv("");

    const preco = precoProduto(produtoItem, modalidade);

    setCarrinho((atual) => {
      const posicao = atual.findIndex(
        (item) =>
          item.varianteId === varianteId &&
          item.modalidade === modalidade &&
          item.precoPraticado === preco,
      );

      if (posicao >= 0) {
        return atual.map((item, indice) =>
          indice === posicao ? { ...item, quantidade: item.quantidade + 1 } : item,
        );
      }

      return [
        ...atual,
        {
          produtoId: produtoItem.id,
          varianteId,
          modalidade,
          quantidade: 1,
          precoPraticado: preco,
        },
      ];
    });
  }

  function aoClicarProduto(produtoItem: Produto) {
    const disponiveis = produtoItem.variacoes.filter((item) => item.estoque > 0);

    if (disponiveis.length === 0) {
      setErroPdv("Produto sem estoque.");
      return;
    }

    if (disponiveis.length === 1) {
      adicionarRapido(produtoItem, disponiveis[0].id);
      return;
    }

    setErroPdv("");
    setProdutoVariacao(produtoItem);
  }

  function lerCodigo(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const termo = codigo.trim().toLowerCase();

    if (!termo) return;

    for (const produtoItem of produtos) {
      const variacao = produtoItem.variacoes.find(
        (item) => item.sku.trim().toLowerCase() === termo,
      );

      if (variacao) {
        adicionarRapido(produtoItem, variacao.id);
        setCodigo("");
        return;
      }
    }

    setErroPdv(`SKU "${codigo.trim()}" não encontrado.`);
    setCodigo("");
  }

  function ajustarQuantidade(indice: number, nova: number) {
    const item = carrinho[indice];

    if (!item) return;

    if (nova <= 0) {
      removerDoCarrinho(indice);
      return;
    }

    const produtoItem = produtos.find((p) => p.id === item.produtoId);
    const variacao = produtoItem?.variacoes.find((v) => v.id === item.varianteId);

    if (
      variacao &&
      quantidadeNoCarrinho(item.varianteId, indice) + nova > variacao.estoque
    ) {
      setErroPdv(`Estoque insuficiente. Disponível: ${variacao.estoque} un.`);
      return;
    }

    setErroPdv("");
    setCarrinho((atual) =>
      atual.map((linha, posicao) =>
        posicao === indice ? { ...linha, quantidade: nova } : linha,
      ),
    );
  }

  function alterarPreco(indice: number, valor: number) {
    setCarrinho((atual) =>
      atual.map((linha, posicao) =>
        posicao === indice ? { ...linha, precoPraticado: valor } : linha,
      ),
    );
  }

  async function limparCarrinho() {
    if (carrinho.length === 0) return;

    if ((await confirmarDialogo("Remover todos os itens do carrinho?"))) {
      setCarrinho([]);
      setErroPdv("");
    }
  }

  return (
    <>
      {novoClienteAberto ? (
        <NovoClienteRapido
          completo={permite("cli.completo")}
          nomesExistentes={opcoesClientes.map((item) => item.valor)}
          aoFechar={() => setNovoClienteAberto(false)}
          aoCriar={(novo) => {
            setClientesNovos((atual) => [
              ...atual,
              {
                valor: novo.nome,
                rotulo: novo.telefone ? novo.nome + " · " + novo.telefone : novo.nome,
              },
            ]);
            setCliente(novo.nome);
            setNovoClienteAberto(false);
          }}
        />
      ) : null}
      {descontoAberto ? (
        <DescontoFuncionario
          faixas={
            config.comercial.descontoFuncionario ?? {
              funcionario: 30,
              gerente: 50,
              owner: 100,
            }
          }
          membros={membrosEquipe}
          aoFechar={() => setDescontoAberto(false)}
          aoConfirmar={({ funcionario, percentual, adminEmail, adminSenha }) => {
            setFuncionarioDesconto(funcionario);
            setAutorizacaoFuncionario({ email: adminEmail, senha: adminSenha });
            setDescontoFuncionario(percentual);
            setDescontoAberto(false);
          }}
        />
      ) : null}
      {permite("pdv.pedidos_catalogo") ? <PedidosCatalogoPdv /> : null}
      <div className="px-1">
        <VendedorVenda
          membros={membrosEquipe}
          vendedorId={vendedorId}
          aoAlterar={setVendedorId}
          ativo={permite("pdv.comissao")}
        />
      </div>
      <PagamentosVenda
        total={totalCarrinho}
        pagamentos={pagamentos}
        aoAlterar={setPagamentos}
        ativo={permite("pdv.multi_pagamento") && carrinho.length > 0 && !cortesia}
      />
      <div className="px-1">
        <ComissaoVendedor
          carrinho={carrinho}
          produtos={produtos}
          desconto={descontoAplicado}
          vendedorId={vendedorId}
          ativo={permite("pdv.comissao")}
        />
      </div>
      <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          <div className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Produtos</h2>

              <div className="flex flex-wrap items-center gap-2">
                {modalidadesPermitidas.length > 1 ? (
                  <div className="flex rounded-full bg-slate-100 p-1">
                    {modalidadesPermitidas.map((item) => (
                      <button
                        key={item.valor}
                        type="button"
                        onClick={() => trocarModalidade(item.valor)}
                        className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                          modalidade === item.valor
                            ? "bg-purple-600 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {!modoCaixa ? (
                  <button
                    type="button"
                    onClick={entrarModoCaixa}
                    className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Modo caixa (tela cheia)
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <form onSubmit={lerCodigo}>
                <input
                  ref={campoCodigo}
                  autoFocus
                  value={codigo}
                  onChange={(evento) => setCodigo(evento.target.value)}
                  className={`${classeInput} w-full`}
                  placeholder="Bipar ou digitar SKU + Enter (F2)"
                />
              </form>

              <input
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                className={`${classeInput} w-full`}
                placeholder="Buscar por nome, cor, tamanho ou sabor"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setFiltroCategoria("");
                  setFiltroSub("");
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  filtroCategoria === ""
                    ? "border-purple-500 bg-purple-600 text-white"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                Todas
              </button>

              <button
                type="button"
                onClick={() => {
                  setFiltroCategoria("__promocoes");
                  setFiltroSub("");
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  filtroCategoria === "__promocoes"
                    ? "border-emerald-500 bg-emerald-600 text-white"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                Promoções
              </button>

              {categorias.map((categoria) => (
                <button
                  key={categoria.id}
                  type="button"
                  onClick={() => {
                    setFiltroCategoria(categoria.id);
                    setFiltroSub("");
                  }}
                  className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition ${
                    filtroCategoria === categoria.id
                      ? "border-purple-500 bg-purple-50 text-purple-800"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Miniatura
                    src={categoria.imagem}
                    nome={categoria.nome}
                    className="h-6 w-6 rounded-full text-xs"
                  />
                  {categoria.nome}
                </button>
              ))}
            </div>

            {categoriaFiltro && categoriaFiltro.subcategorias.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {categoriaFiltro.subcategorias.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    disabled={
                      !subcategoriasComProdutos.has(sub.id) && filtroSub !== sub.id
                    }
                    title={
                      subcategoriasComProdutos.has(sub.id)
                        ? undefined
                        : "Nenhum produto cadastrado nesta subcategoria"
                    }
                    onClick={() => setFiltroSub(filtroSub === sub.id ? "" : sub.id)}
                    className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-medium transition ${
                      filtroSub === sub.id
                        ? "border-fuchsia-500 bg-fuchsia-50 text-fuchsia-800"
                        : subcategoriasComProdutos.has(sub.id)
                          ? "border-slate-200 text-slate-600 hover:bg-slate-50"
                          : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400 opacity-50"
                    }`}
                  >
                    <Miniatura
                      src={sub.imagem}
                      nome={sub.nome}
                      className="h-5 w-5 rounded-full text-[10px]"
                    />
                    {sub.nome}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {produtosFiltrados.length === 0 ? (
            <div className="rounded-3xl bg-white p-6 text-sm text-slate-500 shadow-sm">
              {produtos.length === 0
                ? "Nenhum produto cadastrado ainda. Cadastre em Produtos e precificação."
                : "Nenhum produto encontrado."}
            </div>
          ) : (
            <div className="grid max-h-[calc(3*14rem+1.5rem)] auto-rows-[14rem] grid-cols-2 gap-3 overflow-y-auto pr-1 md:grid-cols-3 2xl:grid-cols-4">
              {produtosFiltrados.map((item) => {
                const estoque = estoqueTotal(item);
                const semEstoque = estoque <= 0;
                const rotulos = item.variacoes.map((variacao) =>
                  rotuloVariacao(item, variacao, todosAtributos),
                );
                const temVariacoes = rotulos.some((rotulo) => rotulo !== "Único");

                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={semEstoque}
                    onClick={() => aoClicarProduto(item)}
                    className={`flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition ${
                      semEstoque
                        ? "cursor-not-allowed opacity-50"
                        : "hover:border-purple-300 hover:shadow-md"
                    }`}
                  >
                    <Miniatura
                      src={imagemDoProduto(item)}
                      nome={item.nome}
                      className="h-24 w-full shrink-0 rounded-none text-3xl"
                      encaixe="contain"
                    />
                    <div className="min-h-0 min-w-0 overflow-hidden p-3">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {item.nome}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {item.categoriaId
                          ? nomeCategoria(item.categoriaId)
                          : "Sem categoria"}
                      </p>
                      {(() => {
                        const preco = precoComPromocao(item, modalidade);

                        return (
                          <>
                            {preco.promo ? (
                              <span className="mt-1 inline-block max-w-full truncate whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 align-top text-[9px] font-bold uppercase leading-tight text-emerald-800">
                                {preco.promo.nome}
                              </span>
                            ) : null}
                            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                              <span className="text-sm font-bold text-purple-700">
                                {brl.format(preco.preco)}
                              </span>
                              {preco.promo ? (
                                <span className="text-[10px] font-medium text-slate-400 line-through">
                                  {brl.format(preco.original)}
                                </span>
                              ) : null}
                            </div>
                          </>
                        );
                      })()}
                      <p
                        className={`text-xs ${
                          semEstoque ? "text-rose-600" : "text-slate-500"
                        }`}
                      >
                        {semEstoque
                          ? "Sem estoque"
                          : `${estoque} em estoque${
                              temVariacoes ? ` • ${item.variacoes.length} variações` : ""
                            }`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="flex min-w-0 flex-col rounded-3xl bg-white p-5 shadow-sm lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              Carrinho
              {totalUnidades > 0 ? (
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-800">
                  {totalUnidades}
                </span>
              ) : null}
            </h2>

            {carrinho.length > 0 ? (
              <button
                type="button"
                onClick={limparCarrinho}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600"
              >
                Limpar
              </button>
            ) : null}
          </div>

          <div className="mt-3 min-h-[120px] flex-1 space-y-3 overflow-y-auto pr-1">
            {carrinho.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Clique em um produto ou bipe um SKU para adicionar.
              </p>
            ) : (
              carrinho.map((item, indice) => {
                const produtoItem = produtos.find((p) => p.id === item.produtoId);
                const variacaoItem = produtoItem?.variacoes.find(
                  (v) => v.id === item.varianteId,
                );

                return (
                  <div
                    key={`${item.varianteId}-${indice}`}
                    className="rounded-2xl border border-slate-200 p-3"
                  >
                    <div className="flex items-start gap-3">
                      <Miniatura
                        src={produtoItem ? imagemDoProduto(produtoItem) : ""}
                        nome={produtoItem?.nome ?? "?"}
                        className="h-11 w-11"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {produtoItem?.nome ?? "Produto removido"}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {produtoItem && variacaoItem
                            ? rotuloVariacao(produtoItem, variacaoItem, todosAtributos)
                            : "—"}
                          {variacaoItem?.sku ? ` • ${variacaoItem.sku}` : ""}
                          <span className="capitalize"> • {item.modalidade}</span>
                        </p>
                      </div>
                      <BotaoExcluir
                        rotulo="Remover item"
                        aoClicar={() => removerDoCarrinho(indice)}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-xl border border-slate-200">
                        <button
                          type="button"
                          onClick={() => ajustarQuantidade(indice, item.quantidade - 1)}
                          className="h-8 w-8 text-lg font-semibold text-slate-600 hover:bg-slate-100"
                          aria-label="Diminuir quantidade"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-sm font-semibold text-slate-800">
                          {item.quantidade}
                        </span>
                        <button
                          type="button"
                          onClick={() => ajustarQuantidade(indice, item.quantidade + 1)}
                          className="h-8 w-8 text-lg font-semibold text-slate-600 hover:bg-slate-100"
                          aria-label="Aumentar quantidade"
                        >
                          +
                        </button>
                      </div>

                      <div className="w-24">
                        <CampoNumero
                          valor={item.precoPraticado}
                          aoAlterar={(valor) => alterarPreco(indice, valor)}
                          className={classeInput}
                        />
                      </div>

                      {(() => {
                        const preco = produtoItem
                          ? precoComPromocao(produtoItem, item.modalidade)
                          : { preco: item.precoPraticado, original: item.precoPraticado, promo: null };
                        const unitario = preco.promo ? preco.preco : item.precoPraticado;

                        return (
                          <div className="w-24 text-right">
                            {preco.promo ? (
                              <p className="text-[10px] text-slate-400 line-through">
                                {brl.format(preco.original * item.quantidade)}
                              </p>
                            ) : null}
                            <p className="text-sm font-bold text-slate-900">
                              {brl.format(unitario * item.quantidade)}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <Campo rotulo="Cliente (opcional)">
                <SelectBusca
                  valor={cliente}
                  aoAlterar={setCliente}
                  opcoes={opcoesClientes}
                  placeholder="Buscar cliente por nome"
                  limpavel
                />
                <button
                  type="button"
                  onClick={() => setNovoClienteAberto(true)}
                  className="text-left text-xs font-semibold text-purple-700 hover:text-purple-800"
                >
                  + Cadastrar cliente
                </button>
              </Campo>

              {permite("pdv.cashback") ? (
<Campo rotulo="Cashback">
                <div className="flex h-11 items-center gap-2">
                  <button
                    type="button"
                    onClick={consultarCashback}
                    disabled={consultandoCashback || !cliente.trim() || promocaoAtiva}
                    className="h-11 flex-1 rounded-xl bg-purple-100 px-3 text-sm font-semibold text-purple-800 hover:bg-purple-200 disabled:opacity-50"
                  >
                    {consultandoCashback ? "Consultando..." : "Consultar saldo"}
                  </button>
                  {cashbackDisponivel > 0 ? (
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={usarCashback}
                        onChange={(evento) => {
                          setUsarCashback(evento.target.checked);
                          setCashbackValor(
                            evento.target.checked
                              ? Number(Math.min(cashbackDisponivel, totalCarrinho).toFixed(2))
                              : 0,
                          );
                        }}
                        className="h-4 w-4"
                      />
                      Usar
                    </label>
                  ) : null}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Disponível: {brl.format(cashbackDisponivel)}
                  {usarCashback && cashbackValor > 0
                    ? ` · Abatendo ${brl.format(Math.min(cashbackValor, cashbackDisponivel, totalCarrinho))}`
                    : ""}
                </p>
              </Campo>
            ) : null}
            </div>

            <Campo rotulo="Pagamento">
              <select
                value={formaPagamento}
                onChange={(evento) =>
                  setFormaPagamento(evento.target.value as FormaPagamento)
                }
                className={classeInput}
              >
                {formasPagamento
                  .filter((item) => config.comercial.formasAtivas[item] !== false)
                  .map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
              </select>
            </Campo>
            {carrinho.length === 0 ? null : promocaoAtiva ? (
              <p className="rounded-xl bg-purple-50 px-4 py-2 text-sm text-purple-800">
                Promoção aplicada. Desconto manual e cashback ficam indisponíveis nesta venda.
              </p>
            ) : (
              <Campo
                rotulo={
                  config.comercial.descontoMaximo < 100
                    ? `Desconto (R$) - máx. ${config.comercial.descontoMaximo}%`
                    : "Desconto (R$)"
                }
              >
                <CampoNumero
                  valor={desconto}
                  aoAlterar={setDesconto}
                  className={classeInput}
                />
              </Campo>
            )}

            <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{brl.format(subtotalCarrinho)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Desconto</span>
                <span>-{brl.format(descontoAplicado)}</span>
              </div>
              {descontoFuncionarioValor > 0 ? (
                <div className="mt-1 flex justify-between text-amber-700">
                  <span>Desconto funcionário{funcionarioDesconto ? ` · ${funcionarioDesconto.nome}` : ""} ({descontoFuncionario}%)</span>
                  <span>-{brl.format(descontoFuncionarioValor)}</span>
                </div>
              ) : null}
              {usarCashback && cashbackValor > 0 ? (
                <div className="mt-1 flex justify-between text-purple-700">
                  <span>Cashback</span>
                  <span>
                    -{brl.format(Math.min(cashbackValor, cashbackDisponivel, totalCarrinho))}
                  </span>
                </div>
              ) : null}
              {carrinho.length > 0 && temFuncionarios && permite("pdv.desc_funcionario") ? (
                descontoFuncionarioValor > 0 && funcionarioDesconto ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-amber-900">
                        Desconto funcionário · {funcionarioDesconto.nome} ({descontoFuncionario}%)
                      </p>
                      <p className="truncate text-xs text-amber-800">
                        {brl.format(descontoFuncionarioValor)}
                        {autorizacaoFuncionario
                          ? ` · autorizado por ${autorizacaoFuncionario.email}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDescontoFuncionario(0);
                        setFuncionarioDesconto(null);
                        setAutorizacaoFuncionario(null);
                      }}
                      className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                    >
                      Remover
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDescontoAberto(true)}
                    className="w-full rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    + Desconto para funcionário
                  </button>
                )
              ) : null}

              {promocaoAtiva && economiaPromocao > 0 ? (
                <div className="mt-1 flex justify-between text-emerald-700">
                  <span>Economia em promoções</span>
                  <span>-{brl.format(economiaPromocao)}</span>
                </div>
              ) : null}
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-xl font-bold text-slate-900">
                <span>Total</span>
                <span>{brl.format(totalCarrinho)}</span>
              </div>
            </div>

            {carrinho.length === 0 || !permite("pdv.cortesia") ? null : cortesia ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-300 bg-sky-50 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-sky-900">
                      Uso interno · total zero
                    </p>
                    <p className="truncate text-xs text-sky-800">
                      {motivoCortesia}
                      {autorizacaoCortesia ? ` · autorizado por ${autorizacaoCortesia.email}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCortesia(false);
                      setMotivoCortesia("");
                      setAutorizacaoCortesia(null);
                    }}
                    className="rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-200"
                  >
                    Remover
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCortesiaAberto(true)}
                  className="w-full rounded-xl border border-dashed border-sky-300 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-900 hover:bg-sky-100"
                >
                  Uso interno / cortesia
                </button>
              )}

              {cortesiaAberto ? (
                <Cortesia
                  aoFechar={() => setCortesiaAberto(false)}
                  aoConfirmar={({ motivo, adminEmail, adminSenha }) => {
                    setCortesia(true);
                    setMotivoCortesia(motivo);
                    setAutorizacaoCortesia({ email: adminEmail, senha: adminSenha });
                    setCortesiaAberto(false);
                  }}
                />
              ) : null}

              {erroPdv ? (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700"
              >
                {erroPdv}
              </p>
            ) : null}

            <button
              type="button"
              onClick={finalizarVenda}
              disabled={carrinho.length === 0}
              className="w-full rounded-xl bg-emerald-600 px-5 py-3.5 text-base font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Finalizar venda e gerar cupom
            </button>
          </div>
        </aside>
      </section>

      <details className="rounded-3xl bg-white p-6 shadow-sm">
        <summary className="cursor-pointer text-lg font-bold text-slate-900">
          Cupons emitidos ({cupons.length})
        </summary>

        {cupons.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Nenhum cupom emitido ainda.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Cupom</th>
                  <th className="py-3">Data</th>
                  <th className="py-3">Cliente</th>
                  <th className="py-3">Pagamento</th>
                  <th className="py-3">Itens</th>
                  <th className="py-3">Total</th>
                  <th className="py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {cupons.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 text-slate-700"
                  >
                    <td className="py-3 font-medium">
                      {String(item.numero).padStart(6, "0")}
                    </td>
                    <td className="py-3">
                      {new Date(item.dataHora).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-3">{item.cliente || "—"}</td>
                    <td className="py-3">{item.formaPagamento}</td>
                    <td className="py-3">{item.itens.length}</td>
                    <td className="py-3 font-semibold">
                      {brl.format(item.total)}
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => abrirCupom(item)}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Ver cupom
                        </button>
                        {item.cancelada ? (
                          <button
                            type="button"
                            onClick={() => setVerMotivo(item)}
                            title="Ver motivo do cancelamento"
                            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            Cancelado · ver motivo
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCancelando({ id: item.id, numero: item.numero, total: item.total })}
                            className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                          >
                            Cancelar venda
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>

      {produtoModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setProdutoVariacao(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl"
            onClick={(evento) => evento.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <Miniatura
                src={imagemDoProduto(produtoModal)}
                nome={produtoModal.nome}
                className="h-14 w-14"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-slate-900">
                  {produtoModal.nome}
                </p>
                <p className="text-xs text-slate-500">
                  Escolha a variação •{" "}
                  {brl.format(precoProduto(produtoModal, modalidade))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProdutoVariacao(null)}
                className="h-8 w-8 rounded-lg text-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto">
              {produtoModal.variacoes.map((variacao) => {
                const restante =
                  variacao.estoque - quantidadeNoCarrinho(variacao.id);

                return (
                  <button
                    key={variacao.id}
                    type="button"
                    disabled={restante <= 0}
                    onClick={() => {
                      adicionarRapido(produtoModal, variacao.id);
                      setProdutoVariacao(null);
                      campoCodigo.current?.focus();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-purple-300 hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">
                        {rotuloVariacao(produtoModal, variacao, todosAtributos)}
                      </span>
                      {variacao.sku ? (
                        <span className="block text-xs text-slate-500">
                          SKU {variacao.sku}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        restante <= 0
                          ? "bg-rose-100 text-rose-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {restante <= 0 ? "Esgotado" : `${restante} un.`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
      {cancelando ? (
        <CancelarVenda
          venda={cancelando}
          aoFechar={() => setCancelando(null)}
          aoConcluir={async () => {
            await atualizarListasPdv();
            setCancelando(null);
          }}
        />
      ) : null}
      {verMotivo ? (
        <MotivoCancelamento
          cupom={verMotivo}
          aoFechar={() => setVerMotivo(null)}
          aoReaberto={async () => {
            await atualizarListasPdv();
            setVerMotivo(null);
          }}
        />
      ) : null}
    </>
  );
}