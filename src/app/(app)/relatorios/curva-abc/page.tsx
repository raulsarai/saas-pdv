"use client";

import { useMemo, useState } from "react";
import { Card } from "../../../components/ui";
import CampoNumero from "../../../components/CampoNumero";
import FiltroPeriodo from "../../../components/FiltroPeriodo";
import BotoesExportar from "../../../components/BotoesExportar";
import type { DadosExportacao } from "../../../lib/exportar";
import { classeInput } from "../../../lib/dominio";
import { useVendas } from "../../../lib/useVendas";
import { formatarData, isoHoje, moeda, percentual, primeiroDoMes } from "../../../lib/relatorios";

type Visao = "produto" | "variacao";
type Criterio = "faturamento" | "lucro" | "quantidade";
type Classe = "A" | "B" | "C";

type Item = {
  chave: string;
  nome: string;
  quantidade: number;
  receita: number;
  lucro: number;
  valor: number;
  parte: number;
  acumulado: number;
  classe: Classe;
};

const criterios: { valor: Criterio; rotulo: string }[] = [
  { valor: "faturamento", rotulo: "Faturamento" },
  { valor: "lucro", rotulo: "Lucro" },
  { valor: "quantidade", rotulo: "Quantidade" },
];

const estilos: Record<Classe, { selo: string; barra: string }> = {
  A: { selo: "bg-emerald-100 text-emerald-800", barra: "bg-emerald-500" },
  B: { selo: "bg-amber-100 text-amber-800", barra: "bg-amber-400" },
  C: { selo: "bg-slate-100 text-slate-600", barra: "bg-slate-300" },
};

export default function RelatorioCurvaAbc() {
  const { linhas, erro, carregando } = useVendas();
  const [de, setDe] = useState(() => primeiroDoMes(isoHoje()));
  const [ate, setAte] = useState(isoHoje);
  const [visao, setVisao] = useState<Visao>("produto");
  const [criterio, setCriterio] = useState<Criterio>("faturamento");
  const [limiteA, setLimiteA] = useState(80);
  const [limiteB, setLimiteB] = useState(95);
  const [limite, setLimite] = useState(50);

  const itens = useMemo<Item[]>(() => {
    const mapa = new Map<string, { nome: string; quantidade: number; receita: number; lucro: number }>();

    linhas.forEach((linha) => {
      if (linha.data < de || linha.data > ate) return;

      const chave = visao === "produto" ? linha.produtoId : linha.varianteId;
      const nome =
        visao === "produto"
          ? linha.nomeProduto
          : linha.nomeProduto + (linha.rotuloVariacao ? " · " + linha.rotuloVariacao : "");
      const receita = linha.quantidade * linha.precoPraticado;
      const custo = linha.quantidade * linha.custoUnitario;
      const embutidos = (receita * (linha.percEmbutidos || 0)) / 100;
      const atual = mapa.get(chave) ?? { nome, quantidade: 0, receita: 0, lucro: 0 };

      mapa.set(chave, {
        nome,
        quantidade: atual.quantidade + linha.quantidade,
        receita: atual.receita + receita,
        lucro: atual.lucro + receita - custo - embutidos,
      });
    });

    const base = Array.from(mapa.entries())
      .map(([chave, dados]) => ({
        chave,
        ...dados,
        valor: criterio === "faturamento" ? dados.receita : criterio === "lucro" ? dados.lucro : dados.quantidade,
      }))
      .sort((a, b) => b.valor - a.valor);

    const total = base.reduce((soma, item) => soma + Math.max(0, item.valor), 0);
    let acumulado = 0;

    return base.map((item) => {
      if (item.valor <= 0 || total <= 0) {
        return { ...item, parte: 0, acumulado: 100, classe: "C" as Classe };
      }

      const antes = acumulado;
      const parte = (item.valor / total) * 100;

      acumulado += parte;

      const classe: Classe = antes < limiteA ? "A" : antes < limiteB ? "B" : "C";

      return { ...item, parte, acumulado: Math.min(100, acumulado), classe };
    });
  }, [linhas, de, ate, visao, criterio, limiteA, limiteB]);

  const formatar = (valor: number) => (criterio === "quantidade" ? String(Math.round(valor)) : moeda(valor));
  const total = itens.reduce((soma, item) => soma + Math.max(0, item.valor), 0);

  const resumo = (["A", "B", "C"] as Classe[]).map((classe) => {
    const grupo = itens.filter((item) => item.classe === classe);
    const valor = grupo.reduce((soma, item) => soma + Math.max(0, item.valor), 0);

    return {
      classe,
      quantidade: grupo.length,
      pctItens: itens.length > 0 ? (grupo.length / itens.length) * 100 : 0,
      valor,
      pctValor: total > 0 ? (valor / total) * 100 : 0,
    };
  });

  function montarExportacao(): DadosExportacao {
    const rotuloCriterio = criterios.find((item) => item.valor === criterio)?.rotulo ?? "";

    return {
      arquivo: `curva-abc-${visao}-${criterio}-${de}-a-${ate}`,
      titulo: `Curva ABC por ${visao === "produto" ? "produto" : "variação"} (${rotuloCriterio.toLowerCase()})`,
      periodo: `Período: ${formatarData(de)} a ${formatarData(ate)} · A até ${limiteA}% · B até ${limiteB}%`,
      resumo: resumo.map((item) => ({
        rotulo: "Classe " + item.classe,
        valor: `${item.quantidade} itens (${percentual(item.pctItens)}) · ${percentual(item.pctValor)} do total`,
      })),
      colunas: [
        { titulo: "#", tipo: "inteiro" },
        { titulo: visao === "produto" ? "Produto" : "Variação" },
        { titulo: "Qtd.", tipo: "inteiro" },
        { titulo: "Faturamento", tipo: "moeda" },
        { titulo: "Lucro", tipo: "moeda" },
        { titulo: "% do total", tipo: "percentual" },
        { titulo: "% acumulado", tipo: "percentual" },
        { titulo: "Classe" },
      ],
      linhas: itens.map((item, indice) => [
        indice + 1,
        item.nome,
        item.quantidade,
        item.receita,
        item.lucro,
        item.parte,
        item.acumulado,
        item.classe,
      ]),
    };
  }

  const botao = (ativo: boolean) =>
    "rounded-full px-4 py-2 text-sm font-semibold transition " +
    (ativo ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Curva ABC</h2>
        <p className="mt-1 text-xs text-slate-500">
          Ordena o que você vende pelo peso no resultado. A classe A são os poucos itens que respondem pela maior
          parte do total; a C, a longa cauda que pesa pouco.
        </p>
        <div className="mt-4">
          <FiltroPeriodo de={de} ate={ate} aoMudar={(a, b) => { setDe(a); setAte(b); setLimite(50); }} />
        </div>
        {erro ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
        {carregando ? <p className="mt-4 text-xs text-slate-500">Carregando...</p> : null}

        <div className="mt-4 flex flex-wrap items-end gap-6">
          <div className="grid gap-1">
            <span className="text-xs font-medium text-slate-600">Agrupar por</span>
            <div className="flex gap-2">
              <button type="button" className={botao(visao === "produto")} onClick={() => setVisao("produto")}>Produto</button>
              <button type="button" className={botao(visao === "variacao")} onClick={() => setVisao("variacao")}>Variação</button>
            </div>
          </div>
          <div className="grid gap-1">
            <span className="text-xs font-medium text-slate-600">Ordenar por</span>
            <div className="flex gap-2">
              {criterios.map((item) => (
                <button key={item.valor} type="button" className={botao(criterio === item.valor)} onClick={() => setCriterio(item.valor)}>
                  {item.rotulo}
                </button>
              ))}
            </div>
          </div>
          <label className="grid gap-1 text-xs font-medium text-slate-600">
            Classe A até (%)
            <div className="w-24"><CampoNumero valor={limiteA} aoAlterar={(valor) => setLimiteA(Math.min(valor, limiteB))} decimais={0} className={classeInput} /></div>
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-600">
            Classe B até (%)
            <div className="w-24"><CampoNumero valor={limiteB} aoAlterar={(valor) => setLimiteB(Math.min(100, Math.max(valor, limiteA)))} decimais={0} className={classeInput} /></div>
          </label>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {resumo.map((item) => (
          <Card
            key={item.classe}
            titulo={"Classe " + item.classe}
            valor={percentual(item.pctValor) + " do total"}
            descricao={`${item.quantidade} itens (${percentual(item.pctItens)} do mix) · ${formatar(item.valor)}`}
            destaque={item.classe === "A" ? "positivo" : "neutro"}
          />
        ))}
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Ranking</h2>
          <BotoesExportar dados={montarExportacao} desabilitado={itens.length === 0} />
        </div>

        {itens.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Sem vendas no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">{visao === "produto" ? "Produto" : "Variação"}</th>
                  <th className="py-2 pr-3 text-right">Qtd.</th>
                  <th className="py-2 pr-3 text-right">Faturamento</th>
                  <th className="py-2 pr-3 text-right">Lucro</th>
                  <th className="py-2 pr-3 text-right">% do total</th>
                  <th className="w-40 py-2 pr-3">% acumulado</th>
                  <th className="py-2">Classe</th>
                </tr>
              </thead>
              <tbody>
                {itens.slice(0, limite).map((item, indice) => (
                  <tr key={item.chave} className="border-b border-slate-100 text-slate-700">
                    <td className="py-3 pr-3 text-slate-500">{indice + 1}</td>
                    <td className="max-w-[280px] truncate py-3 pr-3 font-medium text-slate-900">{item.nome}</td>
                    <td className="py-3 pr-3 text-right">{item.quantidade}</td>
                    <td className="py-3 pr-3 text-right">{moeda(item.receita)}</td>
                    <td className={"py-3 pr-3 text-right " + (item.lucro < 0 ? "text-rose-700" : "")}>{moeda(item.lucro)}</td>
                    <td className="py-3 pr-3 text-right">{percentual(item.parte)}</td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-slate-100">
                          <div className={"h-2 rounded-full " + estilos[item.classe].barra} style={{ width: item.acumulado + "%" }} />
                        </div>
                        <span className="w-12 text-right text-xs text-slate-500">{percentual(item.acumulado)}</span>
                      </div>
                    </td>
                    <td className="py-3">
                      <span className={"rounded-full px-2.5 py-1 text-xs font-bold " + estilos[item.classe].selo}>{item.classe}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {itens.length > limite ? (
          <button type="button" onClick={() => setLimite((atual) => atual + 50)} className="mt-4 rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">
            Mostrar mais ({itens.length - limite} restantes)
          </button>
        ) : null}

        <p className="mt-4 text-xs text-slate-500">
          Lucro = faturamento − custo − custos embutidos (cartão, impostos, fixos), antes das comissões. Itens sem
          contribuição positiva entram na classe C. Cancelamentos descontam; uso interno não entra.
        </p>
      </div>
    </section>
  );
}
