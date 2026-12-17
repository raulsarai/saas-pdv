"use client";

import { useEffect, useState } from "react";
import { confirmar } from "../../lib/dialogo";

import {
  TipoCompra,
  Fornecedor,
  Subcategoria,
  Categoria,
  Produto,
  Venda,
  brl,
  classeInput,
  gerarId,
  quantidadeTotal,
  estoqueTotal,
  calcularCustoUnitario,
  rotuloVariacao,
  calcularPrecificacao,
} from "../../lib/dominio";
import { Campo, Caixa, Miniatura, ImagemUpload, Card, EditorOpcoes } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import InsumosDoProduto from "../../components/InsumosDoProduto";
import FornecedoresDoProduto from "../../components/FornecedoresDoProduto";
import KitDoProduto from "../../components/KitDoProduto";
import GaleriaDoProduto from "../../components/GaleriaDoProduto";
import CampoSku from "../../components/CampoSku";
import ValorDaCompra from "../../components/ValorDaCompra";
import SelectBusca from "../../components/SelectBusca";
import Paginacao from "../../components/Paginacao";
import { useDados } from "../../dados/DadosProvider";
import { usePlano } from "../../lib/usePlano";

export default function PaginaProdutos() {
  const {
    produtos,
    categorias,
    fornecedores,
    config,
    atributos,
    aba,
    produto,
    setProduto,
    erroProduto,
    setErroProduto,
    modalidadeAnalise,
    setModalidadeAnalise,
    novaOpcao,
    setNovaOpcao,
    todosAtributos,
    varejoAtivo,
    atacadoAtivo,
    modalidadesAtivas,
    custoUnitario,
    analiseSelecionada,
    categoriaDoProduto,
    fornecedorDoProduto,
    ativo,
    nomeFornecedor,
    imagemFornecedor,
    codigoFornecedor,
    nomeCategoria,
    nomeSubcategoria,
    imagemDoProduto,
    alternarCampo,
    atualizarVariacao,
    atualizarValorVariacao,
    alterarQuantidadeVariacao,
    adicionarVariacao,
    removerVariacao,
    novoProduto,
    salvarProduto,
    editarProduto,
    excluirProduto,
    aplicarPrecoSugerido,
    adicionarOpcao,
    excluirOpcao
  } = useDados();

  const { permite: permitePlano } = usePlano();
  const atacadoLiberado = atacadoAtivo && permitePlano("prod.atacado");

  const [usaVariacoes, setUsaVariacoes] = useState(false);
  const [aguardandoSalvar, setAguardandoSalvar] = useState(false);
  const TAM_PAGINA_PRODUTOS = 20;
  const [paginaProdutos, setPaginaProdutos] = useState(1);
  const paginaProdutosSegura = Math.min(
    paginaProdutos,
    Math.max(1, Math.ceil(produtos.length / TAM_PAGINA_PRODUTOS)),
  );
  const produtosPaginados = produtos.slice(
    (paginaProdutosSegura - 1) * TAM_PAGINA_PRODUTOS,
    paginaProdutosSegura * TAM_PAGINA_PRODUTOS,
  );

  useEffect(() => {
    setUsaVariacoes(
      produto.variacoes.length > 1 ||
        produto.variacoes.some((variacao) =>
          Object.values(variacao.valores ?? {}).some(Boolean),
        ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produto.id, produto.variacoes[0]?.id]);

  async function desativarVariacoes() {
    const temExtras =
      produto.variacoes.length > 1 ||
      produto.variacoes.some((variacao) =>
        Object.values(variacao.valores ?? {}).some(Boolean),
      );

    if (temExtras) {
      const confirmado = await confirmar({
        titulo: "Remover variações?",
        mensagem:
          "As variações serão unidas em uma só, com a quantidade somada. Cor, tamanho e sabor escolhidos serão apagados.",
        confirmarTexto: "Remover variações",
        perigo: true,
      });

      if (!confirmado) return;
    }

    todosAtributos.forEach((atributo) => {
      if (ativo(atributo.id)) alternarCampo(atributo.id, false);
    });

    setProduto((atual) => ({
      ...atual,
      variacoes: [
        {
          ...atual.variacoes[0],
          valores: {},
          quantidade: atual.variacoes.reduce((soma, item) => soma + item.quantidade, 0),
          estoque: atual.variacoes.reduce((soma, item) => soma + item.estoque, 0),
        },
      ],
    }));
    setUsaVariacoes(false);
  }

  function alternarComVariacao(atributoId: string, valor: boolean) {
    if (valor) setUsaVariacoes(true);
    alternarCampo(atributoId, valor);
  }

  function cadastrarESalvar() {
    setAguardandoSalvar(true);
    salvarProduto();
  }

  useEffect(() => {
    if (!aguardandoSalvar) return;

    setAguardandoSalvar(false);

    if (!erroProduto) window.dispatchEvent(new Event("salvar-alteracoes"));
  }, [aguardandoSalvar, erroProduto, produtos]);

  return (
      <>
        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
          <div className="min-w-0 space-y-6">
            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                {produto.id ? "Editar produto" : "Cadastrar produto"}
              </h2>

              <div className="mt-5 grid gap-4">
                <Campo rotulo="Nome do produto">
                  <input
                    value={produto.nome}
                    onChange={(evento) =>
                      setProduto({ ...produto, nome: evento.target.value })
                    }
                    className={classeInput}
                    placeholder="Ex.: Corrente, brilho labial, presilha de cabelo"
                  />
                </Campo>

                <div>
                  <p className="text-sm font-medium text-slate-700">
                    Campos utilizados neste produto
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Marque apenas o que faz sentido. Campos desmarcados
                    ficam inativos.
                  </p>

                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <Caixa
                      rotulo="Categoria"
                      marcado={ativo("categoria")}
                      aoAlterar={(valor) =>
                        alternarCampo("categoria", valor)
                      }
                    />
                    <Caixa
                      rotulo="Subcategoria"
                      marcado={ativo("subcategoria")}
                      aoAlterar={(valor) =>
                        alternarCampo("subcategoria", valor)
                      }
                    />
                    <Caixa
                      rotulo="Imagem"
                      marcado={ativo("imagem")}
                      aoAlterar={(valor) => alternarCampo("imagem", valor)}
                    />
                    <Caixa
                      rotulo="Código SKU"
                      marcado={ativo("sku")}
                      aoAlterar={(valor) => alternarCampo("sku", valor)}
                    />
                    <Caixa
                      rotulo="Fornecedor"
                      marcado={ativo("fornecedor")}
                      aoAlterar={(valor) =>
                        alternarCampo("fornecedor", valor)
                      }
                    />
                    {todosAtributos.map((atributo) => (
                      <Caixa
                        key={atributo.id}
                        rotulo={atributo.nome}
                        marcado={ativo(atributo.id)}
                        aoAlterar={(valor) =>
                          alternarComVariacao(atributo.id, valor)
                        }
                      />
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Categoria">
                    <SelectBusca
                      valor={produto.categoriaId}
                      desabilitado={!ativo("categoria")}
                      aoAlterar={(valor) =>
                        setProduto({
                          ...produto,
                          categoriaId: valor,
                          subcategoriaId: "",
                        })
                      }
                      opcoes={categorias.map((item) => ({
                        valor: item.id,
                        rotulo: item.nome,
                      }))}
                      limpavel
                    />
                  </Campo>

                  <Campo rotulo="Subcategoria">
                    <SelectBusca
                      valor={produto.subcategoriaId}
                      desabilitado={!ativo("categoria") || !ativo("subcategoria")}
                      aoAlterar={(valor) =>
                        setProduto({ ...produto, subcategoriaId: valor })
                      }
                      opcoes={(categoriaDoProduto?.subcategorias ?? []).map(
                        (item) => ({ valor: item.id, rotulo: item.nome }),
                      )}
                      limpavel
                    />
                  </Campo>
                </div>

                <FornecedoresDoProduto />

                <KitDoProduto />

                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">
                    Imagem do produto
                  </p>
                  <p className="-mt-1 mb-2 text-xs text-slate-500">
                    Sem imagem própria, o produto usa a da subcategoria ou
                    da categoria.
                  </p>
                  <ImagemUpload recorte
                    valor={produto.imagem}
                    desabilitado={!ativo("imagem")}
                    aoAlterar={(imagem) =>
                      setProduto({ ...produto, imagem })
                    }
                  />
                </div>

                <GaleriaDoProduto />

                <Campo rotulo="Tipo de compra">
                  <select
                    value={produto.tipoCompra}
                    onChange={(evento) =>
                      setProduto({
                        ...produto,
                        tipoCompra: evento.target.value as TipoCompra,
                      })
                    }
                    className={classeInput}
                  >
                    <option value="unitario">Compra unitária</option>
                    <option value="atacado">
                      Compra em atacado / granel
                    </option>
                  </select>
                </Campo>
              </div>
            </div>

            {!produto.ehKit ? (
            <div className="rounded-3xl border-l-4 border-sky-500 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700">
                  1
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Compra
                  </h3>
                  <p className="text-xs text-slate-500">
                    Valores do lote e as variações compradas (cor, tamanho,
                    sabor, SKU e quantidades).
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <ValorDaCompra />
                </div>

                <Campo rotulo="Frete total do lote (R$)">
                  <CampoNumero
                    valor={produto.freteTotal}
                    aoAlterar={(valor) =>
                      setProduto({ ...produto, freteTotal: valor })
                    }
                    className={classeInput}
                  />
                </Campo>

                <Campo rotulo="Embalagem total do lote (R$)">
                  <CampoNumero
                    valor={produto.embalagemTotal}
                    aoAlterar={(valor) =>
                      setProduto({ ...produto, embalagemTotal: valor })
                    }
                    className={classeInput}
                  />
                </Campo>
              </div>

              <div className="mt-5">
                <InsumosDoProduto />
              </div>

              <label className="mt-5 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={usaVariacoes}
                  onChange={(evento) =>
                    evento.target.checked
                      ? setUsaVariacoes(true)
                      : desativarVariacoes()
                  }
                  className="h-4 w-4 accent-purple-600"
                />
                Este produto tem variações (cor, tamanho, sabor ou outro)
              </label>

              {usaVariacoes ? (
              <>
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-700">
                    Variações compradas
                  </p>
                  <button
                    type="button"
                    onClick={adicionarVariacao}
                    className="rounded-lg bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-200"
                  >
                    + Adicionar variação
                  </button>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th className="py-2 pr-2">SKU</th>
                        {todosAtributos.map((atributo) => (
                          <th key={atributo.id} className="py-2 pr-2">
                            {atributo.nome}
                          </th>
                        ))}
                        <th className="py-2 pr-2">Qtd. comprada</th>
                        <th className="py-2 pr-2">Estoque</th>
                        <th className="py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {produto.variacoes.map((variacao) => (
                        <tr
                          key={variacao.id}
                          className="border-b border-slate-100"
                        >
                          <td className="py-2 pr-2">
                            <CampoSku
                              variacaoId={variacao.id}
                              valor={variacao.sku}
                              desabilitado={!ativo("sku")}
                              aoAlterar={(sku) =>
                                atualizarVariacao(variacao.id, { sku })
                              }
                            />
                          </td>
                          {todosAtributos.map((atributo) => (
                            <td key={atributo.id} className="py-2 pr-2">
                              <SelectBusca
                                className="w-32"
                                valor={variacao.valores[atributo.id] ?? ""}
                                desabilitado={!ativo(atributo.id)}
                                aoAlterar={(valor) =>
                                  atualizarValorVariacao(
                                    variacao.id,
                                    atributo.id,
                                    valor,
                                  )
                                }
                                placeholder={
                                  atributo.opcoes.length === 0
                                    ? "Sem opções"
                                    : "Selecione"
                                }
                                opcoes={[
                                  ...atributo.opcoes,
                                  ...(variacao.valores[atributo.id] &&
                                  !atributo.opcoes.includes(
                                    variacao.valores[atributo.id],
                                  )
                                    ? [variacao.valores[atributo.id]]
                                    : []),
                                ].map((opcao) => ({ valor: opcao, rotulo: opcao }))}
                                limpavel
                              />
                            </td>
                          ))}
                          <td className="py-2 pr-2">
                            <CampoNumero
                              valor={variacao.quantidade}
                              aoAlterar={(valor) =>
                                alterarQuantidadeVariacao(
                                  variacao.id,
                                  valor,
                                )
                              }
                              decimais={0}
                              className={`${classeInput} w-24`}
                            />
                          </td>
                          <td className="py-2 pr-2 font-semibold text-slate-700">
                            {variacao.estoque}
                          </td>
                          <td className="py-2">
                            <button
                              type="button"
                              onClick={() => removerVariacao(variacao.id)}
                              disabled={produto.variacoes.length === 1}
                              className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Remover
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {todosAtributos.some((atributo) => ativo(atributo.id)) ? (
                <div className="mt-4 rounded-2xl border border-dashed border-sky-300 bg-sky-50/50 p-4">
                  <p className="text-sm font-semibold text-slate-700">
                    Opções dos atributos ativos
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Cadastre as opções separadas por vírgula, por exemplo
                    Amarelo, Azul, Vermelho. Elas aparecem na lista de cada
                    variação.
                  </p>

                  <div className="mt-3 space-y-4">
                    {todosAtributos
                      .filter((atributo) => ativo(atributo.id))
                      .map((atributo) => (
                        <div key={atributo.id}>
                          <p className="mb-1 text-xs font-semibold text-slate-600">
                            {atributo.nome}
                          </p>
                          <EditorOpcoes
                            atributo={atributo}
                            valor={novaOpcao[atributo.id] ?? ""}
                            aoAlterarValor={(valor) =>
                              setNovaOpcao((atual) => ({
                                ...atual,
                                [atributo.id]: valor,
                              }))
                            }
                            aoAdicionar={() => adicionarOpcao(atributo.id)}
                            aoExcluir={(opcao) =>
                              excluirOpcao(atributo.id, opcao)
                            }
                          />
                        </div>
                      ))}
                  </div>
                </div>
              ) : null}

              </>
              ) : produto.variacoes[0] ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <Campo rotulo="Código SKU">
                    <CampoSku
                      classeEntrada="min-w-0 flex-1"
                      variacaoId={produto.variacoes[0].id}
                      valor={produto.variacoes[0].sku}
                      desabilitado={!ativo("sku")}
                      aoAlterar={(sku) =>
                        atualizarVariacao(produto.variacoes[0].id, { sku })
                      }
                    />
                  </Campo>
                  <Campo rotulo="Quantidade comprada">
                    <CampoNumero
                      valor={produto.variacoes[0].quantidade}
                      aoAlterar={(valor) =>
                        alterarQuantidadeVariacao(produto.variacoes[0].id, valor)
                      }
                      decimais={0}
                      className={classeInput}
                    />
                  </Campo>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Em estoque</p>
                    <p className="text-lg font-bold text-slate-800">
                      {produto.variacoes[0].estoque} un.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                  <p className="text-sm font-medium text-sky-700">
                    Quantidade total comprada
                  </p>
                  <p className="mt-1 text-2xl font-bold text-sky-800">
                    {quantidadeTotal(produto)} un.
                  </p>
                  <p className="mt-1 text-xs text-sky-700">
                    Soma de todas as variações.
                  </p>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
                  <p className="text-sm font-medium text-sky-700">
                    Custo unitário real
                  </p>
                  <p className="mt-1 text-2xl font-bold text-sky-800">
                    {brl.format(custoUnitario)}
                  </p>
                  <p className="mt-1 text-xs text-sky-700">
                    (compra + frete + embalagem) dividido pela quantidade
                    total.
                  </p>
                </div>
              </div>
            </div>

            ) : null}

            <div className="rounded-3xl border-l-4 border-fuchsia-500 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fuchsia-100 text-sm font-bold text-fuchsia-700">
                  2
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Venda
                  </h3>
                  <p className="text-xs text-slate-500">
                    Custos embutidos, margens e preços válidos para todas as
                    variações do produto.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <Campo rotulo="Taxa de cartão (%)">
                  <CampoNumero
                    valor={produto.taxaCartao}
                    aoAlterar={(valor) =>
                      setProduto({ ...produto, taxaCartao: valor })
                    }
                    className={classeInput}
                  />
                </Campo>

                <Campo rotulo="Impostos sobre venda (%)">
                  <CampoNumero
                    valor={produto.impostos}
                    aoAlterar={(valor) =>
                      setProduto({ ...produto, impostos: valor })
                    }
                    className={classeInput}
                  />
                </Campo>

                <Campo rotulo="Custo fixo rateado (%)">
                  <CampoNumero
                    valor={produto.custoFixoRateado}
                    aoAlterar={(valor) =>
                      setProduto({ ...produto, custoFixoRateado: valor })
                    }
                    className={classeInput}
                  />
                </Campo>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {varejoAtivo ? (
                  <Campo rotulo="Margem desejada no varejo (%)">
                    <CampoNumero
                      valor={produto.margemVarejo}
                      aoAlterar={(valor) =>
                        setProduto({ ...produto, margemVarejo: valor })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}

                {atacadoLiberado ? (
                  <Campo rotulo="Margem desejada no atacado (%)">
                    <CampoNumero
                      valor={produto.margemAtacado}
                      aoAlterar={(valor) =>
                        setProduto({ ...produto, margemAtacado: valor })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}

                {varejoAtivo ? (
                  <Campo rotulo="Preço de venda no varejo (R$)">
                    <CampoNumero
                      valor={produto.precoVendaVarejo}
                      aoAlterar={(valor) =>
                        setProduto({ ...produto, precoVendaVarejo: valor })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}

                {atacadoLiberado ? (
                  <Campo rotulo="Preço de venda no atacado (R$)">
                    <CampoNumero
                      valor={produto.precoVendaAtacado}
                      aoAlterar={(valor) =>
                        setProduto({ ...produto, precoVendaAtacado: valor })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}
              </div>
            </div>

            {erroProduto ? (
              <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {erroProduto}
              </p>
            ) : null}

            <div className="grid gap-3">
              <button
                onClick={cadastrarESalvar}
                className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
              >
                {produto.id ? "Salvar alterações" : "Cadastrar produto"}
              </button>

              {produto.id ? (
                <button
                  onClick={() => {
                    setErroProduto("");
                    setProduto(novoProduto(gerarId()));
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Cancelar edição
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            <div className="h-fit space-y-4 rounded-3xl bg-white p-6 shadow-sm xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto">
              <h2 className="text-lg font-bold text-slate-900">
                Análise de precificação
              </h2>

              <div className="flex flex-wrap gap-2">
                {modalidadesAtivas.map((item) => (
                  <button
                    key={item.valor}
                    onClick={() => setModalidadeAnalise(item.valor)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      modalidadeAnalise === item.valor
                        ? "bg-purple-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-purple-50 p-4">
                <p className="text-sm font-medium text-purple-700">
                  Preço sugerido no {modalidadeAnalise}
                </p>
                <p className="mt-1 text-3xl font-bold text-purple-800">
                  {brl.format(analiseSelecionada.precoSugerido)}
                </p>
                <p className="mt-1 text-xs text-purple-700">
                  Considera custo unitário, taxas, impostos, custos fixos e
                  margem de {analiseSelecionada.margem}%.
                </p>

                <button
                  onClick={aplicarPrecoSugerido}
                  className="mt-3 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-700"
                >
                  Aplicar preço sugerido
                </button>
              </div>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                <Card
                  titulo="Custo unitário"
                  valor={brl.format(custoUnitario)}
                  descricao="Custo real por unidade"
                />
                <Card
                  titulo="Markup"
                  valor={`${analiseSelecionada.markup.toFixed(2)}x`}
                  descricao={`${analiseSelecionada.markupPercentual.toFixed(2)}% sobre o custo`}
                />
                <Card
                  titulo="Custos embutidos"
                  valor={brl.format(analiseSelecionada.custosEmbutidos)}
                  descricao="Taxas, impostos e custos fixos"
                />
                <Card
                  titulo="Lucro bruto"
                  valor={brl.format(analiseSelecionada.lucroBruto)}
                  destaque={
                    analiseSelecionada.lucroBruto >= 0
                      ? "positivo"
                      : "negativo"
                  }
                  descricao={`Margem bruta: ${analiseSelecionada.margemBruta.toFixed(2)}%`}
                />
                <Card
                  titulo="Lucro líquido"
                  valor={brl.format(analiseSelecionada.lucroLiquido)}
                  destaque={
                    analiseSelecionada.lucroLiquido >= 0
                      ? "positivo"
                      : "negativo"
                  }
                  descricao={`Margem líquida: ${analiseSelecionada.margemLiquida.toFixed(2)}%`}
                />
                <Card
                  titulo="Diferença do preço praticado"
                  valor={brl.format(analiseSelecionada.diferencaPreco)}
                  destaque={
                    analiseSelecionada.diferencaPreco >= 0
                      ? "positivo"
                      : "negativo"
                  }
                  descricao="Comparado ao preço sugerido"
                />
              </div>
            </div>
          </div>
        </section>

        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Produtos cadastrados
          </h2>

          {produtos.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Nenhum produto cadastrado ainda.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[1150px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-3">Produto</th>
                    <th className="py-3">Categoria</th>
                    <th className="py-3">Fornecedor</th>
                    <th className="py-3">Variações e estoque</th>
                    <th className="py-3">Custo unit.</th>
                    {varejoAtivo ? (
                      <>
                        <th className="py-3">Varejo</th>
                        <th className="py-3">Lucro varejo</th>
                      </>
                    ) : null}
                    {atacadoLiberado ? (
                      <>
                        <th className="py-3">Atacado</th>
                        <th className="py-3">Lucro atacado</th>
                      </>
                    ) : null}
                    <th className="py-3">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {produtosPaginados.map((item) => {
                    const varejo = calcularPrecificacao(item, "varejo");
                    const atacado = calcularPrecificacao(item, "atacado");

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-slate-100 align-top text-slate-700"
                      >
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <Miniatura
                              src={imagemDoProduto(item)}
                              nome={item.nome}
                              className="h-12 w-12"
                            />
                            <span className="font-medium">{item.nome}</span>
                          </div>
                        </td>
                        <td className="py-3">
                          <p>
                            {item.categoriaId
                              ? nomeCategoria(item.categoriaId)
                              : "—"}
                          </p>
                          {item.subcategoriaId ? (
                            <p className="text-xs text-slate-500">
                              {
                                nomeSubcategoria(
                                  item.categoriaId,
                                  item.subcategoriaId,
                                ).split(" › ")[1]
                              }
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3">
                          {item.fornecedorId ? (
                            <div className="flex items-center gap-2">
                              <Miniatura
                                src={imagemFornecedor(item.fornecedorId)}
                                nome={nomeFornecedor(item.fornecedorId)}
                                className="h-8 w-8"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-slate-700">
                                  {nomeFornecedor(item.fornecedorId)}
                                </p>
                                {codigoFornecedor(item.fornecedorId) ? (
                                  <p className="text-[11px] text-slate-400">
                                    {codigoFornecedor(item.fornecedorId)}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3">
                          <div className="flex max-w-xs flex-wrap gap-1">
                            {item.variacoes.map((variacao) => (
                              <span
                                key={variacao.id}
                                className={`rounded-full px-2 py-1 text-xs font-medium ${
                                  variacao.estoque <=
                                  config.comercial.estoqueBaixo
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {rotuloVariacao(
                                  item,
                                  variacao,
                                  todosAtributos,
                                )}
                                {variacao.sku ? ` • ${variacao.sku}` : ""} (
                                {variacao.estoque})
                              </span>
                            ))}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Total em estoque: {estoqueTotal(item)} un.
                          </p>
                        </td>
                        <td className="py-3">
                          {brl.format(calcularCustoUnitario(item))}
                        </td>
                        {varejoAtivo ? (
                          <>
                            <td className="py-3">
                              {brl.format(item.precoVendaVarejo)}
                            </td>
                            <td
                              className={`py-3 font-semibold ${
                                varejo.lucroLiquido >= 0
                                  ? "text-emerald-600"
                                  : "text-rose-600"
                              }`}
                            >
                              {brl.format(varejo.lucroLiquido)}
                            </td>
                          </>
                        ) : null}
                        {atacadoLiberado ? (
                          <>
                            <td className="py-3">
                              {brl.format(item.precoVendaAtacado)}
                            </td>
                            <td
                              className={`py-3 font-semibold ${
                                atacado.lucroLiquido >= 0
                                  ? "text-emerald-600"
                                  : "text-rose-600"
                              }`}
                            >
                              {brl.format(atacado.lucroLiquido)}
                            </td>
                          </>
                        ) : null}
                        <td className="py-3">
                          <div className="flex gap-2">
                            <button
                              onClick={() => editarProduto(item)}
                              className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => excluirProduto(item.id)}
                              className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                            >
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Paginacao
            pagina={paginaProdutosSegura}
            total={produtos.length}
            porPagina={TAM_PAGINA_PRODUTOS}
            aoMudar={setPaginaProdutos}
          />
        </div>
      </>
  );
}
