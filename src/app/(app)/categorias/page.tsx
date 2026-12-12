"use client";

import { useState } from "react";
import {
  atributosBase,
  classeInput,
} from "../../lib/dominio";
import { Campo, ImagemUpload, BotaoExcluir, EditorOpcoes, ListaRolavel } from "../../components/ui";
import { useDados } from "../../dados/DadosProvider";
import { confirmar } from "../../lib/dialogo";

function EditorNome({
  valor,
  aoSalvar,
  aoCancelar,
}: {
  valor: string;
  aoSalvar: (novo: string) => string;
  aoCancelar: () => void;
}) {
  const [texto, setTexto] = useState(valor);
  const [erro, setErro] = useState("");

  function salvar() {
    const mensagem = aoSalvar(texto);

    if (mensagem) setErro(mensagem);
  }

  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap gap-2">
        <input
          autoFocus
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
            setErro("");
          }}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") {
              evento.preventDefault();
              salvar();
            }

            if (evento.key === "Escape") aoCancelar();
          }}
          className={classeInput + " min-w-0 flex-1 py-1.5"}
        />
        <button
          type="button"
          onClick={salvar}
          className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
        >
          Salvar
        </button>
        <button
          type="button"
          onClick={aoCancelar}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Cancelar
        </button>
      </div>
      {erro ? <p className="mt-1 text-xs font-medium text-rose-600">{erro}</p> : null}
    </div>
  );
}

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
    renomearCategoria,
    renomearSubcategoria,
    adicionarAtributo,
    excluirAtributo,
    adicionarOpcao,
    excluirOpcao
  } = useDados();

  const [selecionadas, setSelecionadas] = useState<Record<string, string[]>>({});
  const [editandoNome, setEditandoNome] = useState<string | null>(null);

  function alternarSub(categoriaId: string, subId: string) {
    setSelecionadas((atual) => {
      const lista = atual[categoriaId] ?? [];

      return {
        ...atual,
        [categoriaId]: lista.includes(subId)
          ? lista.filter((id) => id !== subId)
          : [...lista, subId],
      };
    });
  }

  function alternarTodas(categoriaId: string, ids: string[]) {
    setSelecionadas((atual) => {
      const lista = atual[categoriaId] ?? [];
      const todas = ids.length > 0 && ids.every((id) => lista.includes(id));

      return { ...atual, [categoriaId]: todas ? [] : ids };
    });
  }

  async function excluirSelecionadas(categoriaId: string) {
    const categoria = categorias.find((item) => item.id === categoriaId);

    if (!categoria) return;

    const ids = (selecionadas[categoriaId] ?? []).filter((id) =>
      categoria.subcategorias.some((sub) => sub.id === id),
    );

    if (ids.length === 0) return;

    const emUso = produtos.filter(
      (item) => item.categoriaId === categoriaId && ids.includes(item.subcategoriaId),
    ).length;

    const nomes = categoria.subcategorias
      .filter((sub) => ids.includes(sub.id))
      .map((sub) => sub.nome);

    const lista = nomes.length <= 4 ? nomes.join(", ") : nomes.slice(0, 4).join(", ") + " e mais " + (nomes.length - 4);

    const confirmado = await confirmar({
      titulo: ids.length === 1 ? "Excluir subcategoria?" : "Excluir " + ids.length + " subcategorias?",
      mensagem:
        lista +
        (emUso > 0
          ? "\n\n" +
            emUso +
            (emUso === 1 ? " produto usa" : " produtos usam") +
            " essas subcategorias e vai ficar apenas com a categoria."
          : "") +
        "\n\nA exclusão só vale depois de clicar em Salvar alterações.",
      confirmarTexto: "Excluir",
      perigo: true,
    });

    if (!confirmado) return;

    ids.forEach((id) => excluirSubcategoria(categoriaId, id));
    setSelecionadas((atual) => ({ ...atual, [categoriaId]: [] }));
  }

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

              <ImagemUpload recorte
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
                Amarelo, Azul e Vermelho. Para adicionar várias de uma vez,
                separe por vírgula: Lilás, Vermelho, Rosa. Depois ative o
                atributo no produto e escolha a opção em cada variação.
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

            const idsSubs = categoria.subcategorias.map((sub) => sub.id);
            const marcadas = (selecionadas[categoria.id] ?? []).filter((id) =>
              idsSubs.includes(id),
            );
            const todasMarcadas =
              idsSubs.length > 0 && marcadas.length === idsSubs.length;

            return (
              <div
                key={categoria.id}
                className="rounded-3xl bg-white p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <ImagemUpload recorte
                      valor={categoria.imagem}
                      aoAlterar={(imagem) =>
                        alterarImagemCategoria(categoria.id, imagem)
                      }
                      tamanho="h-16 w-16"
                      compacto
                    />
                    {editandoNome === "cat:" + categoria.id ? (
                      <EditorNome
                        valor={categoria.nome}
                        aoCancelar={() => setEditandoNome(null)}
                        aoSalvar={(novo) => {
                          const mensagem = renomearCategoria(categoria.id, novo);

                          if (!mensagem) setEditandoNome(null);

                          return mensagem;
                        }}
                      />
                    ) : (
                      <>
                        <h3 className="min-w-0 truncate text-base font-bold text-slate-900">
                          {categoria.nome}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditandoNome("cat:" + categoria.id)}
                          className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Renomear
                        </button>
                      </>
                    )}
                  </div>

                  <BotaoExcluir
                    rotulo="Excluir categoria"
                    aoClicar={() => excluirCategoria(categoria.id)}
                  />
                </div>

                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-700">
                      Subcategorias
                    </p>

                    {idsSubs.length > 1 ? (
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                        <input
                          type="checkbox"
                          checked={todasMarcadas}
                          onChange={() => alternarTodas(categoria.id, idsSubs)}
                          className="h-4 w-4 accent-purple-600"
                        />
                        Selecionar todas
                      </label>
                    ) : null}
                  </div>

                  {marcadas.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                      <span className="text-sm font-medium text-rose-800">
                        {marcadas.length}{" "}
                        {marcadas.length === 1 ? "selecionada" : "selecionadas"}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelecionadas((atual) => ({
                              ...atual,
                              [categoria.id]: [],
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Limpar
                        </button>
                        <button
                          type="button"
                          onClick={() => excluirSelecionadas(categoria.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Excluir selecionadas
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {categoria.subcategorias.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Nenhuma subcategoria cadastrada.
                    </p>
                  ) : (
                    <div
                      className={
                        "mt-3 space-y-2 " +
                        (categoria.subcategorias.length > 5
                          ? "max-h-[362px] overflow-y-auto pr-2"
                          : "")
                      }
                    >
                      {categoria.subcategorias.map((sub) => {
                        const marcada = marcadas.includes(sub.id);

                        return (
                          <div
                            key={sub.id}
                            className={
                              "flex items-center justify-between gap-3 rounded-xl border p-2 " +
                              (marcada
                                ? "border-rose-200 bg-rose-50"
                                : "border-slate-100 bg-slate-50")
                            }
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <input
                                type="checkbox"
                                checked={marcada}
                                onChange={() => alternarSub(categoria.id, sub.id)}
                                aria-label={"Selecionar " + sub.nome}
                                className="h-4 w-4 shrink-0 accent-purple-600"
                              />
                              <ImagemUpload recorte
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
                              {editandoNome === "sub:" + sub.id ? (
                                <EditorNome
                                  valor={sub.nome}
                                  aoCancelar={() => setEditandoNome(null)}
                                  aoSalvar={(novo) => {
                                    const mensagem = renomearSubcategoria(
                                      categoria.id,
                                      sub.id,
                                      novo,
                                    );

                                    if (!mensagem) setEditandoNome(null);

                                    return mensagem;
                                  }}
                                />
                              ) : (
                                <>
                                  <span className="min-w-0 truncate text-sm font-medium text-slate-700">
                                    {sub.nome}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setEditandoNome("sub:" + sub.id)}
                                    className="shrink-0 rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-300"
                                  >
                                    Renomear
                                  </button>
                                </>
                              )}
                            </div>

                            <BotaoExcluir
                              rotulo="Excluir subcategoria"
                              aoClicar={() =>
                                excluirSubcategoria(categoria.id, sub.id)
                              }
                            />
                          </div>
                        );
                      })}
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

                    <ImagemUpload recorte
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
