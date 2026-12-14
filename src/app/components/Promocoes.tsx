"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { brl, classeInput, hojeLocal } from "../lib/dominio";
import SelectBusca from "./SelectBusca";
import CampoNumero from "./CampoNumero";
import type { Produto } from "../lib/dominio";
import { calcularCustoUnitario, precoProduto } from "../lib/dominio";
import {
  alternarPromocao,
  excluirPromocao,
  listarPromocoes,
  salvarPromocao,
} from "../lib/promocoes";
import type { Promocao, TipoPromocao } from "../lib/promocoes";

type Escopo = "produto" | "variacao" | "subcategoria" | "categoria";

type CategoriaResumo = {
  id: string;
  nome: string;
  subcategorias: { id: string; nome: string }[];
};

type ProdutoResumo = {
  id: string;
  nome: string;
  precoVarejo: number;
  precoAtacado: number;
  custo: number;
  categoriaId: string;
  subcategoriaId: string;
  variacoes: { id: string; rotulo: string; sku?: string; valores?: Record<string, string> }[];
};

function resumir(produto: Produto): ProdutoResumo {
  return {
    id: produto.id,
    nome: produto.nome,
    precoVarejo: precoProduto(produto, "varejo"),
    precoAtacado: precoProduto(produto, "atacado"),
    custo: calcularCustoUnitario(produto),
    categoriaId: produto.categoriaId,
    subcategoriaId: produto.subcategoriaId,
    variacoes: (produto.variacoes ?? []).map((variacao) => ({
      id: variacao.id,
      sku: variacao.sku,
      valores: variacao.valores ?? {},
      rotulo:
        Object.values(variacao.valores ?? {})
          .filter(Boolean)
          .join(" / ") || variacao.sku || "Variação",
    })),
  };
}

export default function Promocoes() {
  const [produtos, setProdutos] = useState<ProdutoResumo[]>([]);
  const [promocoes, setPromocoes] = useState<Promocao[]>([]);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoPromocao>("percentual");
  const [valor, setValor] = useState(0);
  const [escopo, setEscopo] = useState<Escopo>("produto");
  const [alvoId, setAlvoId] = useState("");
  const [variacaoId, setVariacaoId] = useState("");
  const [categorias, setCategorias] = useState<CategoriaResumo[]>([]);
  const [nomesAtributos, setNomesAtributos] = useState<Record<string, string>>({});
  const [inicio, setInicio] = useState(hojeLocal());
  const [fim, setFim] = useState("");
  const [maxPorVenda, setMaxPorVenda] = useState(0);
  const [teto, setTeto] = useState(0);
  const [piso, setPiso] = useState(20);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [alternandoId, setAlternandoId] = useState<string | null>(null);
  const alternandoRef = useRef(false);
  const [modalAtivacao, setModalAtivacao] = useState(false);
  const [ativaOriginal, setAtivaOriginal] = useState(true);

  useEffect(() => {
    fetch("/api/v1/products", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        if (dados?.produtos) {
          setProdutos((dados.produtos as Produto[]).map(resumir));
        }
      })
      .catch(() => null);

    fetch("/api/v1/catalog", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        const lista = (dados?.categorias ?? []) as CategoriaResumo[];
        if (Array.isArray(lista)) setCategorias(lista);

        const atributos = (dados?.atributos ?? []) as { id: string; nome: string }[];
        setNomesAtributos(
          Object.fromEntries(atributos.map((atributo) => [atributo.id, atributo.nome])),
        );
      })
      .catch(() => null);
  }, []);

  async function carregar() {
    try {
      setPromocoes(await listarPromocoes());
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar promoções.");
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  const produto = produtos.find((item) => item.id === alvoId) ?? null;

  const produtosAlvo = useMemo(() => {
    if (escopo === "produto" || escopo === "variacao") return produto ? [produto] : [];
    if (escopo === "subcategoria") {
      return produtos.filter((item) => item.subcategoriaId === alvoId);
    }
    return produtos.filter((item) => item.categoriaId === alvoId);
  }, [escopo, alvoId, produto, produtos]);

  const calculo = useMemo(() => {
    if (produtosAlvo.length === 0) return null;

    const originais = produtosAlvo.map((item) => item.precoVarejo);
    const pisos = produtosAlvo.map((item) =>
      Number((item.custo * (1 + piso / 100)).toFixed(2)),
    );
    const precoOriginal = Number(Math.min(...originais).toFixed(2));
    const precoFinal =
      tipo === "percentual"
        ? Number((precoOriginal * (1 - valor / 100)).toFixed(2))
        : Number(valor.toFixed(2));
    const margens = produtosAlvo.map((item) =>
      precoFinal > 0 ? ((precoFinal - item.custo) / precoFinal) * 100 : 0,
    );
    const margem = Math.min(...margens);
    const minimo = Math.max(...pisos);

    return { precoOriginal, precoFinal, margem, minimo, economia: precoOriginal - precoFinal };
  }, [produtosAlvo, tipo, valor, piso]);

  function limpar() {
    setEditando(null);
    setNome("");
    setTipo("percentual");
    setValor(0);
    setEscopo("produto");
    setAlvoId("");
    setVariacaoId("");
    setInicio(hojeLocal());
    setFim("");
    setMaxPorVenda(0);
    setTeto(0);
    setPiso(20);
    setErro("");
  }

  async function salvar(ativa: boolean) {
    setErro("");
    setAviso("");

    if (!nome.trim()) return setErro("Informe o nome da promoção.");
    if (!alvoId) return setErro("Selecione o alvo da promoção.");
    if (escopo === "variacao" && !variacaoId) return setErro("Selecione a variação.");
    if (valor <= 0) return setErro("Informe um valor maior que zero.");
    if (tipo === "percentual" && valor >= 100) return setErro("O percentual deve ser menor que 100.");
    if (!calculo) return setErro("Produto inválido.");
    if (produtosAlvo.length === 0) return setErro("Nenhum produto encontrado para este alvo.");
    if (calculo.precoFinal >= calculo.precoOriginal) {
      return setErro("O preço promocional precisa ser menor que o preço normal.");
    }
    if (calculo.precoFinal < calculo.minimo) {
      return setErro(
        `Preço abaixo do piso de margem. Mínimo permitido: ${brl.format(calculo.minimo)} (custo ${brl.format(produto?.custo ?? 0)} + ${piso}%).`,
      );
    }
    if (fim && fim < inicio) return setErro("A data final não pode ser anterior à inicial.");

    setSalvando(true);

    try {
      await salvarPromocao({
        id: editando ?? undefined,
        nome: nome.trim(),
        tipo,
        valor: Number(valor.toFixed(2)),
        inicio,
        fim: fim || null,
        ativa,
        max_por_venda: maxPorVenda,
        teto_campanha: teto,
        preco_minimo: calculo.minimo,
        escopo,
        alvoId: escopo === "variacao" ? variacaoId : alvoId,
      });

      setAviso(
        editando
          ? "Promoção atualizada."
          : ativa
            ? "Promoção criada e ativada."
            : "Promoção criada como inativa.",
      );
      limpar();
      await carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar a promoção.");
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(item: Promocao) {
    if (alternandoRef.current) return;

    alternandoRef.current = true;
    setAlternandoId(item.id);
    setErro("");
    setAviso("");

    try {
      await alternarPromocao(item.id, !item.ativa);
      await carregar();
      setAviso(item.ativa ? "Promoção pausada." : "Promoção ativada.");
    } catch (falha) {
      setErro(
        falha instanceof Error ? falha.message : "Falha ao alterar a promoção.",
      );
    } finally {
      alternandoRef.current = false;
      setAlternandoId(null);
    }
  }

  function editar(item: Promocao) {
    const alvo = item.promotion_targets[0];
    const escopoSalvo = (alvo?.escopo ?? "produto") as Escopo;

    setEditando(item.id);
    setAtivaOriginal(item.ativa);
    setNome(item.nome);
    setTipo(item.tipo);
    setValor(item.valor);
    setEscopo(escopoSalvo);
    setInicio(item.inicio);
    setFim(item.fim ?? "");
    setMaxPorVenda(item.max_por_venda);
    setTeto(item.teto_campanha);
    setPiso(20);
    setErro("");
    setAviso("");

    if (escopoSalvo === "variacao") {
      const alvoVariacao = alvo?.target_id ?? "";
      const dono = produtos.find((produtoItem) =>
        produtoItem.variacoes.some((variacaoItem) => variacaoItem.id === alvoVariacao),
      );
      setAlvoId(dono?.id ?? "");
      setVariacaoId(alvoVariacao);
    } else {
      setAlvoId(alvo?.target_id ?? "");
      setVariacaoId("");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function rotuloVariacao(
    produtoItem: ProdutoResumo,
    variacao: { rotulo: string; sku?: string; valores?: Record<string, string> },
  ) {
    const partes = Object.entries(variacao.valores ?? {})
      .filter(([, valor]) => valor)
      .map(([chave, valor]) => {
        const nome = nomesAtributos[chave] ?? (chave.startsWith("attr-") ? "Atributo" : chave);
        return nome + ": " + valor;
      });

    return partes.join(" · ") || variacao.sku || variacao.rotulo || "Variação";
  }

  function nomeAlvo(alvo: { escopo: string; target_id: string }) {
    if (alvo.escopo === "produto") {
      return produtos.find((item) => item.id === alvo.target_id)?.nome ?? "Produto removido";
    }
    if (alvo.escopo === "variacao") {
      for (const produtoItem of produtos) {
        const variacao = produtoItem.variacoes.find((item) => item.id === alvo.target_id);
        if (variacao) return produtoItem.nome + " · " + rotuloVariacao(produtoItem, variacao);
      }
      return "Variação removida";
    }
    if (alvo.escopo === "subcategoria") {
      const categoria = categorias.find((item) =>
        item.subcategorias?.some((sub) => sub.id === alvo.target_id),
      );
      return categoria?.subcategorias.find((sub) => sub.id === alvo.target_id)?.nome ?? "Subcategoria";
    }
    return categorias.find((item) => item.id === alvo.target_id)?.nome ?? "Categoria";
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {editando ? "Editar promoção" : "Nova promoção"}
        </h2>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Nome
            <input
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
              className={classeInput + " mt-1 w-full"}
              placeholder="Ex.: Semana dos perfumes"
            />
          </label>

          <div className="text-sm font-medium text-slate-700">
            Aplica a
            <select
              value={escopo}
              onChange={(evento) => {
                setEscopo(evento.target.value as Escopo);
                setAlvoId("");
                setVariacaoId("");
              }}
              className={classeInput + " mt-1 w-full"}
            >
              <option value="produto">Produto — todas as variações dele</option>
              <option value="variacao">Variação — uma cor, tamanho ou sabor</option>
              <option value="subcategoria">Subcategoria — grupo de produtos</option>
              <option value="categoria">Categoria — todos os produtos dela</option>
            </select>
            <p className="mt-1 text-xs font-normal text-slate-500">
              {escopo === "produto"
                ? "O desconto vale para o produto escolhido, em qualquer cor, tamanho ou sabor."
                : escopo === "variacao"
                  ? "O desconto vale só para a variação escolhida. As outras variações mantêm o preço normal."
                  : escopo === "subcategoria"
                    ? "Toda esta subcategoria entra na promoção, em qualquer produto e variação."
                    : "Toda esta categoria entra na promoção, incluindo todas as subcategorias."}
            </p>
          </div>

          <div className="text-sm font-medium text-slate-700">
            {escopo === "variacao" ? "Variação" : escopo === "produto" ? "Produto" : escopo === "subcategoria" ? "Subcategoria" : "Categoria"}
            <div className="mt-1">
              <SelectBusca
                valor={escopo === "variacao" && variacaoId ? alvoId + "::" + variacaoId : alvoId}
                aoAlterar={(valor) => {
                  if (escopo === "variacao") {
                    const [produtoEscolhido, variacaoEscolhida] = valor.split("::");
                    setAlvoId(produtoEscolhido ?? "");
                    setVariacaoId(variacaoEscolhida ?? "");
                    return;
                  }

                  setAlvoId(valor);
                  setVariacaoId("");
                }}
                opcoes={
                  escopo === "produto"
                    ? produtos.map((item) => ({
                        valor: item.id,
                        rotulo: item.nome + " · " + brl.format(item.precoVarejo),
                      }))
                    : escopo === "variacao"
                      ? produtos.flatMap((item) =>
                          item.variacoes.map((variacao) => ({
                            valor: item.id + "::" + variacao.id,
                            rotulo: item.nome + " · " + rotuloVariacao(item, variacao),
                          })),
                        )
                      : escopo === "subcategoria"
                      ? categorias.flatMap((categoria) =>
                          (categoria.subcategorias ?? []).map((sub) => ({
                            valor: sub.id,
                            rotulo: sub.nome + " · " + categoria.nome,
                          })),
                        )
                      : categorias.map((categoria) => ({
                          valor: categoria.id,
                          rotulo: categoria.nome,
                        }))
                }
                placeholder={escopo === "produto" ? "Buscar produto por nome" : escopo === "variacao" ? "Buscar produto e variação" : "Buscar pelo nome"}
              />
            </div>
          </div>



          <label className="text-sm font-medium text-slate-700">
            Tipo
            <select
              value={tipo}
              onChange={(evento) => setTipo(evento.target.value as TipoPromocao)}
              className={classeInput + " mt-1 w-full"}
            >
              <option value="percentual">Percentual (%)</option>
              <option value="preco_fixo">Preço fixo (R$)</option>
            </select>
          </label>

          <label className="text-sm font-medium text-slate-700">
            {tipo === "percentual" ? "Desconto (%)" : "Preço promocional (R$)"}
            <CampoNumero
              valor={valor}
              aoAlterar={setValor}
              decimais={2}
              selecionarAoFocar
              className={classeInput + " mt-1 w-full"}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Máximo por venda (0 = sem limite)
            <CampoNumero
              valor={maxPorVenda}
              aoAlterar={setMaxPorVenda}
              decimais={0}
              selecionarAoFocar
              className={classeInput + " mt-1 w-full"}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Início
            <input
              type="date"
              value={inicio}
              onChange={(evento) => setInicio(evento.target.value)}
              className={classeInput + " mt-1 w-full"}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Fim (opcional)
            <input
              type="date"
              value={fim}
              onChange={(evento) => setFim(evento.target.value)}
              className={classeInput + " mt-1 w-full"}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Teto da campanha em unidades (0 = sem teto)
            <CampoNumero
              valor={teto}
              aoAlterar={setTeto}
              decimais={0}
              selecionarAoFocar
              className={classeInput + " mt-1 w-full"}
            />
          </label>

          <label className="text-sm font-medium text-slate-700">
            Piso de margem (%)
            <CampoNumero
              valor={piso}
              aoAlterar={setPiso}
              decimais={2}
              selecionarAoFocar
              className={classeInput + " mt-1 w-full"}
            />
          </label>
        </div>

        {calculo && produto ? (
          <div className="mt-4 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-4">
            <div>
              <p className="text-slate-500">Preço normal</p>
              <p className="font-bold text-slate-900">{brl.format(calculo.precoOriginal)}</p>
            </div>
            <div>
              <p className="text-slate-500">Preço promocional</p>
              <p className="font-bold text-purple-700">{brl.format(calculo.precoFinal)}</p>
            </div>
            <div>
              <p className="text-slate-500">Margem</p>
              <p className={"font-bold " + (calculo.margem < piso ? "text-rose-600" : "text-emerald-700")}>
                {calculo.margem.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-slate-500">Piso mínimo</p>
              <p className="font-bold text-slate-900">{brl.format(calculo.minimo)}</p>
            </div>
          </div>
        ) : null}

        {erro ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{erro}</p>
        ) : null}
        {aviso ? (
          <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{aviso}</p>
        ) : null}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (editando) {
                void salvar(ativaOriginal);
                return;
              }
              setModalAtivacao(true);
            }}
            disabled={salvando}
            className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : editando ? "Salvar alterações" : "Criar promoção"}
          </button>
          {editando ? (
            <button
              type="button"
              onClick={limpar}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
          ) : null}
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Promoções cadastradas</h2>

        <div className="mt-4 divide-y divide-slate-100">
          {promocoes.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Nenhuma promoção cadastrada.</p>
          ) : (
            promocoes.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{item.nome}</p>
                  <p className="text-xs text-slate-500">
                    {item.promotion_targets[0]
                      ? nomeAlvo(item.promotion_targets[0])
                      : "Sem produto"}{" "}
                    ·{" "}
                    {item.tipo === "percentual"
                      ? `${item.valor}%`
                      : brl.format(item.valor)}{" "}
                    · {new Date(item.inicio + "T12:00:00").toLocaleDateString("pt-BR")}
                    {item.fim ? ` a ${new Date(item.fim + "T12:00:00").toLocaleDateString("pt-BR")}` : " em diante"}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={
                      "rounded-full px-2 py-0.5 text-xs font-semibold " +
                      (item.ativa ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")
                    }
                  >
                    {item.ativa ? "Ativa" : "Pausada"}
                  </span>
                  <button
                    type="button"
                    onClick={() => alternar(item)}
                    disabled={alternandoId !== null}
                    aria-busy={alternandoId === item.id}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {alternandoId === item.id ? (
                      <>
                        <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
                        {item.ativa ? "Pausando..." : "Ativando..."}
                      </>
                    ) : item.ativa ? (
                      "Pausar"
                    ) : (
                      "Ativar"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => editar(item)}
                    disabled={alternandoId === item.id}
                    className="rounded-lg bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={alternandoId === item.id}
                    onClick={async () => {
                      if (!confirm("Excluir esta promoção?")) return;
                      await excluirPromocao(item.id);
                      await carregar();
                    }}
                    className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {modalAtivacao ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-ativacao"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 id="titulo-ativacao" className="text-lg font-bold text-slate-900">
              Ativar esta promoção?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Toda promoção é criada como inativa. Você pode ativá-la agora ou deixar pausada para revisar depois.
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setModalAtivacao(false);
                  void salvar(false);
                }}
                disabled={salvando}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Criar inativa
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalAtivacao(false);
                  void salvar(true);
                }}
                disabled={salvando}
                className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                Criar e ativar
              </button>
            </div>

            <button
              type="button"
              onClick={() => setModalAtivacao(false)}
              disabled={salvando}
              className="mt-3 w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
