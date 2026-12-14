"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import CampoNumero from "../../../components/CampoNumero";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";
import { calcularCustoUnitario, classeInput } from "../../../lib/dominio";
import type { Produto } from "../../../lib/dominio";
import { isoHoje, moeda, somarDias } from "../../../lib/relatorios";

type LinhaVenda = { varianteId: string; quantidade: number; data: string };
type Fornecedor = { id: string; nome: string };
type Situacao = "comprar-ja" | "planejar" | "ok" | "excesso" | "sem-giro";
type Filtro = "repor" | "todos" | Situacao;

type Linha = {
  chave: string;
  produto: string;
  variacao: string;
  sku: string;
  fornecedorId: string;
  fornecedor: string;
  estoque: number;
  vendido: number;
  giro: number;
  cobertura: number | null;
  sugestao: number;
  custo: number;
  investimento: number;
  situacao: Situacao;
};

const rotulos: Record<Situacao, string> = {
  "comprar-ja": "Comprar já",
  planejar: "Planejar compra",
  ok: "Estoque ok",
  excesso: "Excesso",
  "sem-giro": "Sem giro",
};

const classes: Record<Situacao, string> = {
  "comprar-ja": "bg-rose-100 text-rose-700",
  planejar: "bg-amber-100 text-amber-800",
  ok: "bg-emerald-100 text-emerald-800",
  excesso: "bg-sky-100 text-sky-800",
  "sem-giro": "bg-slate-100 text-slate-600",
};

const prioridade: Record<Situacao, number> = {
  "comprar-ja": 0,
  planejar: 1,
  ok: 2,
  excesso: 3,
  "sem-giro": 4,
};

const numero = (valor: number, casas = 1) => valor.toFixed(casas).replace(".", ",");

export default function RelatorioReposicao() {
  const hoje = isoHoje();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [vendas, setVendas] = useState<LinhaVenda[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [janela, setJanela] = useState(30);
  const [prazo, setPrazo] = useState(7);
  const [desejada, setDesejada] = useState(30);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("repor");
  const [fornecedorFiltro, setFornecedorFiltro] = useState("todos");
  const [limite, setLimite] = useState(50);

  useEffect(() => {
    let cancelado = false;

    Promise.all([
      fetch("/api/v1/products", { cache: "no-store" }),
      fetch("/api/v1/sales", { cache: "no-store" }),
      fetch("/api/v1/suppliers", { cache: "no-store" }).catch(() => null),
    ])
      .then(async ([respostaProdutos, respostaVendas, respostaFornecedores]) => {
        const corpoProdutos = await respostaProdutos.json().catch(() => null);
        const corpoVendas = await respostaVendas.json().catch(() => null);
        const corpoFornecedores = respostaFornecedores?.ok
          ? await respostaFornecedores.json().catch(() => null)
          : null;

        if (!respostaProdutos.ok) throw new Error(corpoProdutos?.message ?? "Não foi possível carregar os produtos.");
        if (!respostaVendas.ok) throw new Error(corpoVendas?.message ?? "Não foi possível carregar as vendas.");
        if (cancelado) return;

        setProdutos(corpoProdutos.produtos ?? []);
        setVendas((corpoVendas.vendas ?? []) as LinhaVenda[]);
        setFornecedores((corpoFornecedores?.fornecedores ?? []) as Fornecedor[]);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    setLimite(50);
  }, [filtro, fornecedorFiltro, busca]);

  const linhas = useMemo<Linha[]>(() => {
    const dias = Math.max(1, Math.round(janela));
    const inicio = somarDias(hoje, -(dias - 1));
    const vendido = new Map<string, number>();

    vendas.forEach((venda) => {
      if (venda.data < inicio || venda.data > hoje) return;

      vendido.set(venda.varianteId, (vendido.get(venda.varianteId) ?? 0) + venda.quantidade);
    });

    const nomes = new Map(fornecedores.map((fornecedor) => [fornecedor.id, fornecedor.nome]));
    const agora = Date.now();

    return produtos
      .filter((produto) => !produto.ehKit)
      .flatMap((produto) => {
        const custo = calcularCustoUnitario(produto);
        const criadoEm = (produto as { criadoEm?: string }).criadoEm;
        const diasDeVida = criadoEm
          ? Math.max(1, Math.floor((agora - new Date(criadoEm).getTime()) / 86400000) + 1)
          : dias;
        const observados = Math.max(1, Math.min(dias, Math.max(7, diasDeVida)));
        const fornecedorId = produto.fornecedorId ?? "";

        return produto.variacoes.map((variacao) => {
          const total = Math.max(0, vendido.get(variacao.id) ?? 0);
          const giro = total / observados;
          const estoque = Math.max(0, variacao.estoque);
          const cobertura = giro > 0 ? estoque / giro : null;
          const necessidade = giro * (prazo + desejada);
          const sugestao = giro > 0 ? Math.max(0, Math.ceil(necessidade - estoque)) : 0;

          let situacao: Situacao = "ok";

          if (giro === 0) situacao = "sem-giro";
          else if (cobertura !== null && cobertura < prazo) situacao = "comprar-ja";
          else if (sugestao > 0) situacao = "planejar";
          else if (cobertura !== null && cobertura > desejada * 3 + prazo) situacao = "excesso";

          return {
            chave: variacao.id,
            produto: produto.nome,
            variacao: Object.values(variacao.valores ?? {}).filter(Boolean).join(" / ") || "Único",
            sku: variacao.sku,
            fornecedorId,
            fornecedor: nomes.get(fornecedorId) ?? "Sem fornecedor",
            estoque,
            vendido: total,
            giro,
            cobertura,
            sugestao,
            custo,
            investimento: sugestao * custo,
            situacao,
          };
        });
      });
  }, [produtos, vendas, fornecedores, janela, prazo, desejada, hoje]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return linhas
      .filter((linha) => {
        if (filtro === "repor" && linha.sugestao <= 0) return false;
        if (filtro !== "repor" && filtro !== "todos" && linha.situacao !== filtro) return false;
        if (fornecedorFiltro === "sem" && linha.fornecedorId) return false;
        if (fornecedorFiltro !== "todos" && fornecedorFiltro !== "sem" && linha.fornecedorId !== fornecedorFiltro) {
          return false;
        }
        if (!termo) return true;

        return (
          linha.produto.toLowerCase().includes(termo) ||
          linha.variacao.toLowerCase().includes(termo) ||
          linha.sku.toLowerCase().includes(termo)
        );
      })
      .sort(
        (a, b) =>
          prioridade[a.situacao] - prioridade[b.situacao] ||
          (a.cobertura ?? Infinity) - (b.cobertura ?? Infinity) ||
          a.produto.localeCompare(b.produto, "pt-BR"),
      );
  }, [linhas, busca, filtro, fornecedorFiltro]);

  const aRepor = linhas.filter((linha) => linha.sugestao > 0);
  const urgentes = linhas.filter((linha) => linha.situacao === "comprar-ja").length;
  const unidadesSugeridas = aRepor.reduce((soma, linha) => soma + linha.sugestao, 0);
  const investimento = aRepor.reduce((soma, linha) => soma + linha.investimento, 0);

  const porFornecedor = useMemo(() => {
    const mapa = new Map<string, { id: string; nome: string; itens: number; unidades: number; valor: number }>();

    linhas
      .filter((linha) => linha.sugestao > 0)
      .forEach((linha) => {
        const atual = mapa.get(linha.fornecedorId) ?? {
          id: linha.fornecedorId || "sem",
          nome: linha.fornecedor,
          itens: 0,
          unidades: 0,
          valor: 0,
        };

        mapa.set(linha.fornecedorId, {
          ...atual,
          itens: atual.itens + 1,
          unidades: atual.unidades + linha.sugestao,
          valor: atual.valor + linha.investimento,
        });
      });

    return Array.from(mapa.values()).sort((a, b) => b.valor - a.valor);
  }, [linhas]);

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `sugestao-de-compra-${hoje}`,
      titulo: "Sugestão de compra",
      periodo: `Vendas dos últimos ${janela} dias · prazo de entrega ${prazo} dias · estoque desejado para ${desejada} dias`,
      resumo: [
        { rotulo: "Comprar já", valor: String(urgentes) },
        { rotulo: "Itens a repor", valor: String(aRepor.length) },
        { rotulo: "Unidades sugeridas", valor: String(unidadesSugeridas) },
        { rotulo: "Investimento estimado", valor: moeda(investimento) },
      ],
      colunas: [
        { titulo: "Produto" },
        { titulo: "Variação" },
        { titulo: "SKU" },
        { titulo: "Fornecedor" },
        { titulo: "Estoque", tipo: "inteiro" },
        { titulo: "Vendido", tipo: "inteiro" },
        { titulo: "Giro (un./dia)" },
        { titulo: "Cobertura (dias)", tipo: "inteiro" },
        { titulo: "Sugestão (un.)", tipo: "inteiro" },
        { titulo: "Custo unit.", tipo: "moeda" },
        { titulo: "Investimento", tipo: "moeda" },
        { titulo: "Situação" },
      ],
      linhas: visiveis.map((linha) => [
        linha.produto,
        linha.variacao,
        linha.sku,
        linha.fornecedor,
        linha.estoque,
        linha.vendido,
        numero(linha.giro, 2),
        linha.cobertura === null ? "" : Math.round(linha.cobertura),
        linha.sugestao,
        linha.custo,
        linha.investimento,
        rotulos[linha.situacao],
      ]),
      total: [
        "Total",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        visiveis.reduce((soma, linha) => soma + linha.sugestao, 0),
        "",
        visiveis.reduce((soma, linha) => soma + linha.investimento, 0),
        "",
      ],
    };
  }

  const botao = (ativo: boolean) =>
    "rounded-full px-4 py-2 text-sm font-semibold transition " +
    (ativo ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");

  const filtros: { valor: Filtro; rotulo: string }[] = [
    { valor: "repor", rotulo: "Precisa repor" },
    { valor: "comprar-ja", rotulo: "Comprar já" },
    { valor: "excesso", rotulo: "Excesso" },
    { valor: "sem-giro", rotulo: "Sem giro" },
    { valor: "todos", rotulo: "Todos" },
  ];

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Sugestão de compra</h2>
        <p className="mt-1 text-xs text-slate-500">
          Calcula quanto comprar de cada variação com base no que ela vende por dia e em quantos dias o estoque
          atual dura.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Olhar as vendas dos últimos (dias)
            <CampoNumero valor={janela} aoAlterar={setJanela} decimais={0} className={classeInput} />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Prazo de entrega do fornecedor (dias)
            <CampoNumero valor={prazo} aoAlterar={setPrazo} decimais={0} className={classeInput} />
          </label>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Quero estoque para (dias)
            <CampoNumero valor={desejada} aoAlterar={setDesejada} decimais={0} className={classeInput} />
          </label>
        </div>

        <details className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold text-slate-900">Como a sugestão é calculada</summary>
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
            <p>
              <strong>Giro</strong> é a média de unidades vendidas por dia: unidades vendidas na janela ÷ dias da
              janela. Cancelamentos descontam. Produtos cadastrados há poucos dias usam só o tempo que já existem
              (mínimo de 7 dias).
            </p>
            <p>
              <strong>Cobertura</strong> é quantos dias o estoque atual dura no ritmo atual: estoque ÷ giro.
            </p>
            <p>
              <strong>Sugestão</strong> = giro × (prazo de entrega + dias de estoque desejado) − estoque atual.
              Arredondada para cima; se der negativo, não precisa comprar.
            </p>
            <p>
              Exemplo: uma variação vende 2 un./dia, o fornecedor entrega em 7 dias e você quer estoque para 30
              dias. Ela precisa de 2 × (7 + 30) = 74 un. Se tem 20 em estoque, a sugestão é comprar 54 un. Como 20
              ÷ 2 = 10 dias de cobertura (maior que o prazo de 7), ainda dá tempo: aparece como &ldquo;Planejar
              compra&rdquo;. Se tivesse só 10 un. (5 dias), o estoque acaba antes da entrega e aparece como
              &ldquo;Comprar já&rdquo;.
            </p>
            <p>
              <strong>Excesso</strong>: cobertura maior que 3× o estoque desejado + prazo. <strong>Sem giro</strong>:
              nenhuma venda na janela (não sugere compra). Kits não entram. Uso interno conta como saída de estoque.
            </p>
          </div>
        </details>

        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando...</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          titulo="Comprar já"
          valor={String(urgentes)}
          destaque={urgentes > 0 ? "negativo" : "neutro"}
          descricao="O estoque acaba antes da entrega"
        />
        <Card titulo="Itens a repor" valor={String(aRepor.length)} descricao={"de " + linhas.length + " variações"} />
        <Card titulo="Unidades sugeridas" valor={String(unidadesSugeridas)} />
        <Card titulo="Investimento estimado" valor={moeda(investimento)} descricao="A custo unitário real" />
      </div>

      {porFornecedor.length > 0 ? (
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Pedido por fornecedor</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {porFornecedor.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFornecedorFiltro(item.id);
                  setFiltro("repor");
                }}
                className="rounded-2xl border border-slate-200 p-4 text-left transition hover:border-purple-300 hover:bg-purple-50"
              >
                <p className="truncate text-sm font-semibold text-slate-900">{item.nome}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {item.itens} variações · {item.unidades} un.
                </p>
                <p className="mt-2 text-base font-bold text-purple-700">{moeda(item.valor)}</p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {filtros.map((item) => (
              <button key={item.valor} type="button" className={botao(filtro === item.valor)} onClick={() => setFiltro(item.valor)}>
                {item.rotulo}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={fornecedorFiltro}
              onChange={(evento) => setFornecedorFiltro(evento.target.value)}
              className={classeInput + " w-48"}
            >
              <option value="todos">Todos os fornecedores</option>
              <option value="sem">Sem fornecedor</option>
              {fornecedores.map((fornecedor) => (
                <option key={fornecedor.id} value={fornecedor.id}>
                  {fornecedor.nome}
                </option>
              ))}
            </select>
            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar produto, variação ou SKU"
              className={classeInput + " w-64"}
            />
            <BotoesExportar dados={montarExportacao} desabilitado={visiveis.length === 0} />
          </div>
        </div>

        {visiveis.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            {filtro === "repor" ? "Nada precisa ser reposto com esses parâmetros." : "Nenhum item encontrado."}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Produto</th>
                  <th className="py-2 pr-3">Variação</th>
                  <th className="py-2 pr-3">Fornecedor</th>
                  <th className="py-2 pr-3 text-right">Estoque</th>
                  <th className="py-2 pr-3 text-right">Vendido</th>
                  <th className="py-2 pr-3 text-right">Giro/dia</th>
                  <th className="py-2 pr-3 text-right">Cobertura</th>
                  <th className="py-2 pr-3 text-right">Sugestão</th>
                  <th className="py-2 pr-3 text-right">Investimento</th>
                  <th className="py-2">Situação</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.slice(0, limite).map((linha) => (
                  <tr key={linha.chave} className="border-b border-slate-100 text-slate-700">
                    <td className="max-w-[220px] truncate py-3 pr-3 font-medium text-slate-900">{linha.produto}</td>
                    <td className="py-3 pr-3">{linha.variacao}</td>
                    <td className="max-w-[160px] truncate py-3 pr-3">{linha.fornecedor}</td>
                    <td className="py-3 pr-3 text-right">{linha.estoque}</td>
                    <td className="py-3 pr-3 text-right">{linha.vendido}</td>
                    <td className="py-3 pr-3 text-right">{numero(linha.giro, 2)}</td>
                    <td className="py-3 pr-3 text-right">
                      {linha.cobertura === null ? "—" : Math.round(linha.cobertura) + " d"}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-slate-900">
                      {linha.sugestao > 0 ? linha.sugestao : "—"}
                    </td>
                    <td className="py-3 pr-3 text-right">{linha.sugestao > 0 ? moeda(linha.investimento) : "—"}</td>
                    <td className="py-3">
                      <span className={"rounded-full px-2 py-1 text-xs font-semibold " + classes[linha.situacao]}>
                        {rotulos[linha.situacao]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {visiveis.length > limite ? (
          <button
            type="button"
            onClick={() => setLimite((atual) => atual + 50)}
            className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Mostrar mais ({visiveis.length - limite} restantes)
          </button>
        ) : null}
      </div>
    </section>
  );
}
