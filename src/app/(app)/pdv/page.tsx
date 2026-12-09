"use client";

import {
  Modalidade,
  FormaPagamento,
  Produto,
  Cupom,
  formasPagamento,
  brl,
  classeInput,
  estoqueTotal,
  precoProduto,
  rotuloVariacao,
} from "../../lib/dominio";
import { Campo, Miniatura } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import { useDados } from "../../dados/DadosProvider";

export default function PaginaPdv() {
  const {
    produtos,
    cupons,
    categorias,
    config,
    modoCaixa,
    produto,
    busca,
    setBusca,
    filtroCategoria,
    setFiltroCategoria,
    filtroSub,
    setFiltroSub,
    itemPdv,
    setItemPdv,
    carrinho,
    cliente,
    setCliente,
    formaPagamento,
    setFormaPagamento,
    desconto,
    setDesconto,
    erroPdv,
    todosAtributos,
    modalidadesAtivas,
    nomeCategoria,
    nomeSubcategoria,
    imagemDoProduto,
    subtotalCarrinho,
    descontoAplicado,
    totalCarrinho,
    produtosFiltrados,
    categoriaFiltro,
    produtoPdv,
    entrarModoCaixa,
    selecionarProdutoPdv,
    adicionarAoCarrinho,
    removerDoCarrinho,
    finalizarVenda,
    excluirCupom,
    abrirCupom
  } = useDados();

  return (
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="space-y-6">
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">
                Escolher produto
              </h2>
              {!modoCaixa ? (
                <button
                  onClick={entrarModoCaixa}
                  className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  Modo caixa (tela cheia)
                </button>
              ) : null}
            </div>

            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              className={`${classeInput} mt-4 w-full`}
              placeholder="Buscar por nome, SKU, cor, tamanho ou sabor"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button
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

              {categorias.map((categoria) => (
                <button
                  key={categoria.id}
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
                    onClick={() =>
                      setFiltroSub(filtroSub === sub.id ? "" : sub.id)
                    }
                    className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-medium transition ${
                      filtroSub === sub.id
                        ? "border-fuchsia-500 bg-fuchsia-50 text-fuchsia-800"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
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

            {produtosFiltrados.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Nenhum produto encontrado.
              </p>
            ) : (
              <div className="mt-4 grid max-h-96 gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                {produtosFiltrados.map((item) => {
                  const selecionado = item.id === itemPdv.produtoId;
                  const semEstoque = estoqueTotal(item) <= 0;

                  return (
                    <button
                      key={item.id}
                      onClick={() => selecionarProdutoPdv(item)}
                      className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                        selecionado
                          ? "border-purple-500 bg-purple-50 ring-2 ring-purple-200"
                          : "border-slate-200 hover:bg-slate-50"
                      } ${semEstoque ? "opacity-60" : ""}`}
                    >
                      <Miniatura
                        src={imagemDoProduto(item)}
                        nome={item.nome}
                        className="h-14 w-14"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {item.nome}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.categoriaId
                            ? nomeCategoria(item.categoriaId)
                            : "Sem categoria"}
                        </p>
                        {item.variacoes.some(
                          (variacao) =>
                            rotuloVariacao(
                              item,
                              variacao,
                              todosAtributos,
                            ) !== "Único",
                        ) ? (
                          <p className="truncate text-[11px] text-slate-400">
                            {item.variacoes
                              .map((variacao) =>
                                rotuloVariacao(
                                  item,
                                  variacao,
                                  todosAtributos,
                                ),
                              )
                              .join(" · ")}
                          </p>
                        ) : null}
                        <p className="text-xs font-semibold text-purple-700">
                          {brl.format(
                            precoProduto(item, itemPdv.modalidade),
                          )}
                        </p>
                        <p
                          className={`text-xs ${
                            semEstoque ? "text-rose-600" : "text-slate-500"
                          }`}
                        >
                          {semEstoque
                            ? "Sem estoque"
                            : `${estoqueTotal(item)} em estoque`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Adicionar item
            </h2>

            {produtoPdv ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <Miniatura
                  src={imagemDoProduto(produtoPdv)}
                  nome={produtoPdv.nome}
                  className="h-16 w-16"
                />
                <div>
                  <p className="font-semibold text-slate-800">
                    {produtoPdv.nome}
                  </p>
                  <p className="text-xs text-slate-500">
                    {produtoPdv.categoriaId
                      ? produtoPdv.subcategoriaId
                        ? nomeSubcategoria(
                            produtoPdv.categoriaId,
                            produtoPdv.subcategoriaId,
                          )
                        : nomeCategoria(produtoPdv.categoriaId)
                      : "Sem categoria"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                Selecione um produto acima para continuar.
              </p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Variação" className="sm:col-span-2">
                <select
                  value={itemPdv.varianteId}
                  disabled={!produtoPdv}
                  onChange={(evento) =>
                    setItemPdv({
                      ...itemPdv,
                      varianteId: evento.target.value,
                    })
                  }
                  className={classeInput}
                >
                  {!produtoPdv ? <option value="">—</option> : null}
                  {(produtoPdv?.variacoes ?? []).map((variacao) => (
                    <option
                      key={variacao.id}
                      value={variacao.id}
                      disabled={variacao.estoque <= 0}
                    >
                      {rotuloVariacao(
                        produtoPdv!,
                        variacao,
                        todosAtributos,
                      )}
                      {variacao.sku ? ` • ${variacao.sku}` : ""} — estoque{" "}
                      {variacao.estoque}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo rotulo="Modalidade">
                <select
                  value={itemPdv.modalidade}
                  onChange={(evento) => {
                    const modalidade = evento.target.value as Modalidade;

                    setItemPdv({
                      ...itemPdv,
                      modalidade,
                      precoPraticado: produtoPdv
                        ? precoProduto(produtoPdv, modalidade)
                        : 0,
                    });
                  }}
                  className={classeInput}
                >
                  {modalidadesAtivas.map((item) => (
                    <option key={item.valor} value={item.valor}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo rotulo="Quantidade">
                <CampoNumero
                  valor={itemPdv.quantidade}
                  aoAlterar={(valor) =>
                    setItemPdv({ ...itemPdv, quantidade: valor })
                  }
                  decimais={0}
                  minimo={1}
                  className={classeInput}
                />
              </Campo>

              <Campo
                rotulo="Preço praticado por unidade (R$)"
                className="sm:col-span-2"
              >
                <CampoNumero
                  valor={itemPdv.precoPraticado}
                  aoAlterar={(valor) =>
                    setItemPdv({ ...itemPdv, precoPraticado: valor })
                  }
                  className={classeInput}
                />
              </Campo>
            </div>

            {erroPdv ? (
              <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                {erroPdv}
              </p>
            ) : null}

            <button
              onClick={adicionarAoCarrinho}
              className="mt-4 rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
            >
              Adicionar ao carrinho
            </button>
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Carrinho</h2>

            {carrinho.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Nenhum item adicionado.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-3">Produto</th>
                      <th className="py-3">Modalidade</th>
                      <th className="py-3">Qtd.</th>
                      <th className="py-3">Unitário</th>
                      <th className="py-3">Total</th>
                      <th className="py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {carrinho.map((item, indice) => {
                      const produtoItem = produtos.find(
                        (p) => p.id === item.produtoId,
                      );
                      const variacaoItem = produtoItem?.variacoes.find(
                        (v) => v.id === item.varianteId,
                      );

                      return (
                        <tr
                          key={`${item.varianteId}-${indice}`}
                          className="border-b border-slate-100 text-slate-700"
                        >
                          <td className="py-3">
                            <div className="flex items-center gap-3">
                              <Miniatura
                                src={
                                  produtoItem
                                    ? imagemDoProduto(produtoItem)
                                    : ""
                                }
                                nome={produtoItem?.nome ?? "?"}
                              />
                              <div>
                                <p className="font-medium">
                                  {produtoItem?.nome ?? "Produto removido"}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {produtoItem && variacaoItem
                                    ? rotuloVariacao(
                                        produtoItem,
                                        variacaoItem,
                                        todosAtributos,
                                      )
                                    : "—"}
                                  {variacaoItem?.sku
                                    ? ` • SKU ${variacaoItem.sku}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 capitalize">
                            {item.modalidade}
                          </td>
                          <td className="py-3">{item.quantidade}</td>
                          <td className="py-3">
                            {brl.format(item.precoPraticado)}
                          </td>
                          <td className="py-3 font-semibold">
                            {brl.format(
                              item.quantidade * item.precoPraticado,
                            )}
                          </td>
                          <td className="py-3">
                            <button
                              onClick={() => removerDoCarrinho(indice)}
                              className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                            >
                              Remover
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="h-fit space-y-4 rounded-3xl bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="text-lg font-bold text-slate-900">Fechamento</h2>

          <Campo rotulo="Nome do cliente (opcional)">
            <input
              value={cliente}
              onChange={(evento) => setCliente(evento.target.value)}
              className={classeInput}
              placeholder="Ex.: Maria Silva"
            />
          </Campo>

          <Campo rotulo="Forma de pagamento">
            <select
              value={formaPagamento}
              onChange={(evento) =>
                setFormaPagamento(evento.target.value as FormaPagamento)
              }
              className={classeInput}
            >
              {formasPagamento
                .filter(
                  (item) => config.comercial.formasAtivas[item] !== false,
                )
                .map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
            </select>
          </Campo>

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

          <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{brl.format(subtotalCarrinho)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Desconto</span>
              <span>-{brl.format(descontoAplicado)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-lg font-bold text-slate-900">
              <span>Total</span>
              <span>{brl.format(totalCarrinho)}</span>
            </div>
          </div>

          <button
            onClick={finalizarVenda}
            className="w-full rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition hover:bg-emerald-700"
          >
            Finalizar venda e gerar cupom
          </button>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">
            Cupons emitidos
          </h2>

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
                            onClick={() => abrirCupom(item)}
                            className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            Ver cupom
                          </button>
                          <button
                            onClick={() => excluirCupom(item.id)}
                            className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
  );
}
