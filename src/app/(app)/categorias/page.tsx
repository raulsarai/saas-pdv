"use client";

import {
  atributosBase,
  classeInput,
} from "../../lib/dominio";
import { Campo, ImagemUpload, BotaoExcluir, EditorOpcoes, ListaRolavel } from "../../components/ui";
import { useDados } from "../../dados/DadosProvider";

export default function PaginaCategorias() {
  const {
    produtos,
    categorias,
    atributos,
    produto,
    novaCategoria,
    setNovaCategoria,
    rascunhoSub,
    setRascunhoSub,
    novoAtributo,
    setNovoAtributo,
    novaOpcao,
    setNovaOpcao,
    adicionarCategoria,
    alterarImagemCategoria,
    excluirCategoria,
    adicionarSubcategoria,
    alterarImagemSubcategoria,
    excluirSubcategoria,
    adicionarAtributo,
    excluirAtributo,
    adicionarOpcao,
    excluirOpcao
  } = useDados();

  return (
      <section className="space-y-6">
        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Nova categoria
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              A imagem aparece nos filtros do PDV, nos gráficos do dashboard
              e serve de imagem padrão para produtos sem foto.
            </p>

            <div className="mt-5 grid gap-4">
              <Campo rotulo="Nome da categoria">
                <input
                  value={novaCategoria.nome}
                  onChange={(evento) =>
                    setNovaCategoria({
                      ...novaCategoria,
                      nome: evento.target.value,
                    })
                  }
                  className={classeInput}
                  placeholder="Ex.: Acessórios de cabelo"
                />
              </Campo>

              <ImagemUpload
                valor={novaCategoria.imagem}
                aoAlterar={(imagem) =>
                  setNovaCategoria({ ...novaCategoria, imagem })
                }
              />

              <button
                onClick={adicionarCategoria}
                className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
              >
                Adicionar categoria
              </button>
            </div>
          </div>

          <div className="relative min-h-[420px] rounded-3xl bg-white shadow-sm lg:min-h-0">
            <div className="absolute inset-0 flex flex-col p-6">
              <h2 className="text-lg font-bold text-slate-900">
                Atributos e opções
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Crie o atributo e cadastre as opções dele. Exemplo: Cor com
                Amarelo, Azul e Vermelho. Depois ative o atributo no produto
                e escolha a opção em cada variação.
              </p>

              <ListaRolavel>
                {atributos.map((atributo) => (
                  <div
                    key={atributo.id}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <p className="font-semibold text-slate-800">
                        {atributo.nome}
                      </p>

                      {atributosBase.some(
                        (base) => base.id === atributo.id,
                      ) ? (
                        <span className="rounded-full bg-purple-100 px-2 py-1 text-[10px] font-semibold text-purple-800">
                          Padrão
                        </span>
                      ) : (
                        <BotaoExcluir
                          rotulo="Excluir atributo"
                          aoClicar={() => excluirAtributo(atributo.id)}
                        />
                      )}
                    </div>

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
              </ListaRolavel>

              <div className="mt-4 flex gap-2 border-t border-slate-200 pt-4">
                <input
                  value={novoAtributo}
                  onChange={(evento) =>
                    setNovoAtributo(evento.target.value)
                  }
                  className={`${classeInput} min-w-0 flex-1`}
                  placeholder="Novo atributo. Ex.: Material"
                />
                <button
                  onClick={adicionarAtributo}
                  className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                >
                  Criar
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          {categorias.map((categoria) => {
            const rascunho = rascunhoSub[categoria.id] ?? {
              nome: "",
              imagem: "",
            };

            return (
              <div
                key={categoria.id}
                className="rounded-3xl bg-white p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ImagemUpload
                      valor={categoria.imagem}
                      aoAlterar={(imagem) =>
                        alterarImagemCategoria(categoria.id, imagem)
                      }
                      tamanho="h-16 w-16"
                      compacto
                    />
                    <h3 className="text-base font-bold text-slate-900">
                      {categoria.nome}
                    </h3>
                  </div>

                  <BotaoExcluir
                    rotulo="Excluir categoria"
                    aoClicar={() => excluirCategoria(categoria.id)}
                  />
                </div>

                <div className="mt-5">
                  <p className="text-sm font-semibold text-slate-700">
                    Subcategorias
                  </p>

                  {categoria.subcategorias.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Nenhuma subcategoria cadastrada.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {categoria.subcategorias.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2"
                        >
                          <div className="flex items-center gap-3">
                            <ImagemUpload
                              valor={sub.imagem}
                              aoAlterar={(imagem) =>
                                alterarImagemSubcategoria(
                                  categoria.id,
                                  sub.id,
                                  imagem,
                                )
                              }
                              tamanho="h-12 w-12"
                              compacto
                            />
                            <span className="text-sm font-medium text-slate-700">
                              {sub.nome}
                            </span>
                          </div>

                          <BotaoExcluir
                            rotulo="Excluir subcategoria"
                            aoClicar={() =>
                              excluirSubcategoria(categoria.id, sub.id)
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-4">
                  <p className="text-sm font-semibold text-slate-700">
                    Nova subcategoria
                  </p>

                  <div className="mt-3 grid gap-3">
                    <input
                      value={rascunho.nome}
                      onChange={(evento) =>
                        setRascunhoSub((atual) => ({
                          ...atual,
                          [categoria.id]: {
                            ...rascunho,
                            nome: evento.target.value,
                          },
                        }))
                      }
                      className={classeInput}
                      placeholder="Ex.: Correntes"
                    />

                    <ImagemUpload
                      valor={rascunho.imagem}
                      aoAlterar={(imagem) =>
                        setRascunhoSub((atual) => ({
                          ...atual,
                          [categoria.id]: { ...rascunho, imagem },
                        }))
                      }
                      tamanho="h-14 w-14"
                    />

                    <button
                      onClick={() => adicionarSubcategoria(categoria.id)}
                      className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
                    >
                      Adicionar subcategoria
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
  );
}
