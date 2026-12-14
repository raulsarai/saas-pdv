"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { classeInput } from "../../../lib/dominio";
import { Card } from "../../../components/ui";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";

type Linha = {
  chave: string;
  nome: string;
  quantidade: number;
  vendas: number;
  receita: number;
  custo: number;
  embutidos: number;
  comissoes: number;
  lucro: number;
  margem: number;
};

type Visao = "produtos" | "categorias" | "vendedores" | "dias";

type Relatorio = {
  periodo: { de: string; ate: string };
  truncado: boolean;
  resumo: {
    vendas: number;
    itens: number;
    faturamento: number;
    descontos: number;
    ticketMedio: number;
    custo: number;
    embutidos: number;
    comissoes: number;
    lucroBruto: number;
    lucroReal: number;
    margemBruta: number;
    margemReal: number;
  };
  produtos: Linha[];
  categorias: Linha[];
  vendedores: Linha[];
  dias: Linha[];
};

type Campo = "nome" | "vendas" | "quantidade" | "receita" | "custo" | "embutidos" | "comissoes" | "lucro" | "margem";

const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const percentual = (valor: number) => valor.toFixed(1).replace(".", ",") + "%";

function isoHoje() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function somarDias(iso: string, dias: number) {
  const data = new Date(iso + "T12:00:00Z");

  data.setUTCDate(data.getUTCDate() + dias);

  return data.toISOString().slice(0, 10);
}

function primeiroDoMes(iso: string) {
  return iso.slice(0, 8) + "01";
}

const abas: { valor: Visao; rotulo: string; primeira: string }[] = [
  { valor: "produtos", rotulo: "Produtos", primeira: "Produto" },
  { valor: "categorias", rotulo: "Categorias", primeira: "Categoria" },
  { valor: "vendedores", rotulo: "Vendedores", primeira: "Vendedor" },
  { valor: "dias", rotulo: "Dias", primeira: "Data" },
];

const colunas: { campo: Exclude<Campo, "nome">; rotulo: string; dinheiro?: boolean }[] = [
  { campo: "vendas", rotulo: "Vendas" },
  { campo: "quantidade", rotulo: "Qtd." },
  { campo: "receita", rotulo: "Receita", dinheiro: true },
  { campo: "custo", rotulo: "Custo", dinheiro: true },
  { campo: "embutidos", rotulo: "Embutidos", dinheiro: true },
  { campo: "comissoes", rotulo: "Comissões", dinheiro: true },
  { campo: "lucro", rotulo: "Lucro real", dinheiro: true },
  { campo: "margem", rotulo: "Margem" },
];

function selo(margem: number) {
  if (margem < 0) return "bg-rose-100 text-rose-700";
  if (margem < 10) return "bg-amber-100 text-amber-800";

  return "bg-emerald-100 text-emerald-800";
}

export default function RelatoriosPage() {
  const hoje = isoHoje();
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [dados, setDados] = useState<Relatorio | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [visao, setVisao] = useState<Visao>("produtos");
  const [ordem, setOrdem] = useState<{ campo: Campo; crescente: boolean }>({
    campo: "lucro",
    crescente: false,
  });

  const carregar = useCallback(async (inicio: string, fim: string) => {
    setCarregando(true);
    setErro("");

    try {
      const resposta = await fetch(
        "/api/v1/reports/profit?de=" + inicio + "&ate=" + fim,
        { cache: "no-store" },
      );
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível gerar o relatório.");
        return;
      }

      setDados(corpo);
    } catch {
      setErro("Não foi possível gerar o relatório.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (de <= ate) carregar(de, ate);
  }, [de, ate, carregar]);

  function periodo(inicio: string, fim: string) {
    setDe(inicio);
    setAte(fim);
  }

  function mudarVisao(nova: Visao) {
    setVisao(nova);
    setOrdem(
      nova === "dias"
        ? { campo: "nome", crescente: true }
        : { campo: "lucro", crescente: false },
    );
  }

  function ordenarPor(campo: Campo) {
    setOrdem((atual) =>
      atual.campo === campo
        ? { campo, crescente: !atual.crescente }
        : { campo, crescente: campo === "nome" },
    );
  }

  const linhas = useMemo(() => {
    if (!dados) return [];

    const copia = [...dados[visao]];
    const fator = ordem.crescente ? 1 : -1;

    copia.sort((a, b) => {
      if (ordem.campo === "nome") {
        const chaveA = visao === "dias" ? a.chave : a.nome;
        const chaveB = visao === "dias" ? b.chave : b.nome;

        return fator * chaveA.localeCompare(chaveB, "pt-BR");
      }

      return fator * (a[ordem.campo] - b[ordem.campo]);
    });

    return copia;
  }, [dados, visao, ordem]);

  const resumo = dados?.resumo;
  const aba = abas.find((item) => item.valor === visao) ?? abas[0];

  const cascata = resumo
    ? [
        { rotulo: "Faturamento", valor: resumo.faturamento, cor: "bg-purple-500" },
        { rotulo: "− Custo dos produtos", valor: resumo.custo, cor: "bg-slate-400" },
        { rotulo: "− Custos embutidos (cartão, impostos, fixos)", valor: resumo.embutidos, cor: "bg-amber-400" },
        { rotulo: "− Comissões", valor: resumo.comissoes, cor: "bg-sky-400" },
        {
          rotulo: "= Lucro real",
          valor: resumo.lucroReal,
          cor: resumo.lucroReal >= 0 ? "bg-emerald-500" : "bg-rose-500",
        },
      ]
    : [];

  const totais = linhas.reduce(
    (soma, linha) => ({
      quantidade: soma.quantidade + linha.quantidade,
      receita: soma.receita + linha.receita,
      custo: soma.custo + linha.custo,
      embutidos: soma.embutidos + linha.embutidos,
      comissoes: soma.comissoes + linha.comissoes,
      lucro: soma.lucro + linha.lucro,
    }),
    { quantidade: 0, receita: 0, custo: 0, embutidos: 0, comissoes: 0, lucro: 0 },
  );

  function montarExportacao(): DadosExportacao {
    return {
      arquivo: `lucro-real-${visao}-${de}-a-${ate}`,
      titulo: `Lucro real por ${aba.rotulo.toLowerCase()}`,
      periodo: `Período: ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`,
      resumo: resumo
        ? [
            { rotulo: "Faturamento", valor: moeda(resumo.faturamento) },
            { rotulo: "Custo dos produtos", valor: moeda(resumo.custo) },
            { rotulo: "Custos embutidos", valor: moeda(resumo.embutidos) },
            { rotulo: "Comissões", valor: moeda(resumo.comissoes) },
            { rotulo: "Lucro bruto", valor: moeda(resumo.lucroBruto) },
            { rotulo: "Lucro real", valor: moeda(resumo.lucroReal) },
            { rotulo: "Margem real", valor: percentual(resumo.margemReal) },
          ]
        : [],
      colunas: [
        { titulo: aba.primeira },
        { titulo: "Vendas", tipo: "inteiro" },
        { titulo: "Qtd.", tipo: "inteiro" },
        { titulo: "Receita", tipo: "moeda" },
        { titulo: "Custo", tipo: "moeda" },
        { titulo: "Embutidos", tipo: "moeda" },
        { titulo: "Comissões", tipo: "moeda" },
        { titulo: "Lucro real", tipo: "moeda" },
        { titulo: "Margem", tipo: "percentual" },
      ],
      linhas: linhas.map((linha) => [
        linha.nome,
        linha.vendas,
        linha.quantidade,
        linha.receita,
        linha.custo,
        linha.embutidos,
        linha.comissoes,
        linha.lucro,
        linha.margem,
      ]),
      total: [
        "Total",
        "",
        totais.quantidade,
        totais.receita,
        totais.custo,
        totais.embutidos,
        totais.comissoes,
        totais.lucro,
        totais.receita > 0 ? (totais.lucro / totais.receita) * 100 : 0,
      ],
    };
  }

  const botaoPeriodo =
    "rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200";

  const mesPassadoFim = somarDias(primeiroDoMes(hoje), -1);

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lucro real</h2>
            <p className="mt-1 text-xs text-slate-500">
              Faturamento menos custo dos produtos, custos embutidos e comissões.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              De
              <input
                type="date"
                value={de}
                onChange={(evento) => setDe(evento.target.value)}
                className={classeInput}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Até
              <input
                type="date"
                value={ate}
                onChange={(evento) => setAte(evento.target.value)}
                className={classeInput}
              />
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className={botaoPeriodo} onClick={() => periodo(hoje, hoje)}>
            Hoje
          </button>
          <button type="button" className={botaoPeriodo} onClick={() => periodo(somarDias(hoje, -6), hoje)}>
            Últimos 7 dias
          </button>
          <button type="button" className={botaoPeriodo} onClick={() => periodo(primeiroDoMes(hoje), hoje)}>
            Este mês
          </button>
          <button
            type="button"
            className={botaoPeriodo}
            onClick={() => periodo(primeiroDoMes(mesPassadoFim), mesPassadoFim)}
          >
            Mês passado
          </button>
          {carregando ? <span className="text-xs text-slate-500">Carregando…</span> : null}
        </div>

        {de > ate ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            A data inicial precisa ser anterior à data final.
          </p>
        ) : null}
        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
        ) : null}
        {dados?.truncado ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            O período tem muitas vendas e o relatório mostra só as 5.000 primeiras. Reduza o intervalo.
          </p>
        ) : null}
      </div>

      {resumo ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card
              titulo="Faturamento"
              valor={moeda(resumo.faturamento)}
              descricao={resumo.vendas + " vendas • ticket médio " + moeda(resumo.ticketMedio)}
            />
            <Card
              titulo="Lucro bruto"
              valor={moeda(resumo.lucroBruto)}
              destaque={resumo.lucroBruto >= 0 ? "positivo" : "negativo"}
              descricao={"Margem bruta: " + percentual(resumo.margemBruta)}
            />
            <Card
              titulo="Lucro real"
              valor={moeda(resumo.lucroReal)}
              destaque={resumo.lucroReal >= 0 ? "positivo" : "negativo"}
              descricao={"Margem real: " + percentual(resumo.margemReal)}
            />
            <Card titulo="Custo dos produtos" valor={moeda(resumo.custo)} descricao="Inclui insumos e sacolas do cadastro" />
            <Card titulo="Custos embutidos" valor={moeda(resumo.embutidos)} descricao="Taxa de cartão, impostos e custo fixo" />
            <Card titulo="Comissões" valor={moeda(resumo.comissoes)} descricao={"Descontos dados: " + moeda(resumo.descontos)} />
          </div>

          <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Para onde foi cada real</h2>
            <div className="mt-4 space-y-3">
              {cascata.map((linha) => {
                const largura =
                  resumo.faturamento > 0
                    ? Math.min(100, Math.max(0, (Math.abs(linha.valor) / resumo.faturamento) * 100))
                    : 0;

                return (
                  <div key={linha.rotulo}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-slate-700">{linha.rotulo}</span>
                      <span className="shrink-0 font-semibold text-slate-900">
                        {moeda(linha.valor)}
                        {resumo.faturamento > 0 ? (
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            {percentual((linha.valor / resumo.faturamento) * 100)}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="mt-1 h-3 rounded-full bg-slate-100">
                      <div className={"h-3 rounded-full " + linha.cor} style={{ width: largura + "%" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {abas.map((item) => (
                  <button
                    key={item.valor}
                    type="button"
                    onClick={() => mudarVisao(item.valor)}
                    className={
                      "rounded-full px-4 py-2 text-sm font-semibold transition " +
                      (visao === item.valor
                        ? "bg-purple-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                    }
                  >
                    {item.rotulo}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                href={
                  "/api/v1/reports/profit?de=" + de + "&ate=" + ate + "&formato=csv&visao=" + visao
                }
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Baixar CSV ({aba.rotulo.toLowerCase()})
              </a>
                <BotoesExportar dados={montarExportacao} desabilitado={linhas.length === 0} somentePdf />
              </div>
            </div>

            {linhas.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3">
                        <button type="button" onClick={() => ordenarPor("nome")} className="font-semibold hover:text-slate-800">
                          {aba.primeira}
                          {ordem.campo === "nome" ? (ordem.crescente ? " ▲" : " ▼") : ""}
                        </button>
                      </th>
                      {colunas.map((coluna) => (
                        <th key={coluna.campo} className="py-2 pr-3 text-right">
                          <button
                            type="button"
                            onClick={() => ordenarPor(coluna.campo)}
                            className="font-semibold hover:text-slate-800"
                          >
                            {coluna.rotulo}
                            {ordem.campo === coluna.campo ? (ordem.crescente ? " ▲" : " ▼") : ""}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((linha) => (
                      <tr key={linha.chave} className="border-b border-slate-100 text-slate-700">
                        <td className="max-w-[240px] truncate py-3 pr-3 font-medium text-slate-900">
                          {linha.nome}
                        </td>
                        {colunas.map((coluna) => (
                          <td key={coluna.campo} className="py-3 pr-3 text-right">
                            {coluna.campo === "margem" ? (
                              <span className={"rounded-full px-2 py-1 text-xs font-semibold " + selo(linha.margem)}>
                                {percentual(linha.margem)}
                              </span>
                            ) : coluna.dinheiro ? (
                              <span
                                className={
                                  coluna.campo === "lucro"
                                    ? "font-semibold " + (linha.lucro >= 0 ? "text-emerald-700" : "text-rose-700")
                                    : ""
                                }
                              >
                                {moeda(linha[coluna.campo])}
                              </span>
                            ) : (
                              linha[coluna.campo]
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
