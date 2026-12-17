"use client";

import { useEffect, useState } from "react";
import BotoesExportar from "../../components/BotoesExportar";
import type { DadosExportacao } from "../../lib/exportar";
import { classeInput } from "../../lib/dominio";
import { confirmar } from "../../lib/dialogo";
import EtiquetaPlano from "../../components/EtiquetaPlano";
import { usePlano } from "../../lib/usePlano";

type Forma = {
  chave: string;
  rotulo: string;
  vendido: number;
  esperado: number;
  vendas: number;
  conferir: boolean;
};

type Resumo = {
  abertura: number;
  suprimentos: number;
  sangrias: number;
  vendasDinheiro: number;
  esperado: number;
  vendasQtd: number;
  vendasTotal: number;
  canceladasQtd: number;
  canceladasValor: number;
};

type Caixa = {
  aberto: boolean;
  caixa: { id: string; abertoEm: string; valorAbertura: number } | null;
  movimentos: {
    id: string;
    tipo: "sangria" | "suprimento";
    valor: number;
    observacao: string;
    criadoEm: string;
  }[];
  resumo: Resumo | null;
  porForma: Forma[];
  podeFechar: boolean;
};

type Resultado = {
  expectedAmount: number;
  closingAmount: number;
  difference: number;
  totalDifference: number;
  methods: {
    method: string;
    expected: number;
    counted: number;
    difference: number;
    isCash: boolean;
    salesCount: number;
  }[];
};

type Fechamento = {
  resultado: Resultado;
  resumo: Resumo;
  abertoEm: string;
  fechadoEm: string;
  justificativa: string;
};

const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const lerValor = (texto: string) => {
  const limpo = texto.trim();

  if (!limpo) return null;

  const numero = Number(limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo);

  return Number.isNaN(numero) || numero < 0 ? null : numero;
};

const arredondar = (valor: number) => Math.round(valor * 100) / 100;

const classeCampo = classeInput;

function classeDiferenca(valor: number) {
  if (Math.abs(valor) < 0.01) return "text-emerald-700";

  return valor > 0 ? "text-sky-700" : "text-rose-700";
}

function textoDiferenca(valor: number) {
  if (Math.abs(valor) < 0.01) return "Confere";

  return (valor > 0 ? "Sobra " : "Falta ") + moeda(Math.abs(valor));
}

export default function CaixaPage() {
  const { permite } = usePlano();
  const porForma = permite("caixa.por_forma");
  const [dados, setDados] = useState<Caixa | null>(null);
  const [versao, setVersao] = useState(0);
  const [valor, setValor] = useState("");
  const [observacao, setObservacao] = useState("");
  const [tipo, setTipo] = useState<"sangria" | "suprimento">("sangria");
  const [contagens, setContagens] = useState<Record<string, string>>({});
  const [justificativa, setJustificativa] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [fechamento, setFechamento] = useState<Fechamento | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/cash", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (cancelado) return;

        if (!resposta.ok) {
          setErro(corpo?.message ?? "Não foi possível carregar o caixa.");
          return;
        }

        setDados(corpo as Caixa);
      })
      .catch(() => {
        if (!cancelado) setErro("Não foi possível carregar o caixa.");
      });

    return () => {
      cancelado = true;
    };
  }, [versao]);

  async function enviar(caminho: string, corpo: Record<string, unknown>) {
    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch(`/api/v1/cash/${caminho}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const resultado = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(resultado?.message ?? "Não foi possível concluir a operação.");
        setVersao((atual) => atual + 1);
        return null;
      }

      setValor("");
      setObservacao("");
      setVersao((atual) => atual + 1);

      return resultado;
    } catch {
      setErro("Não foi possível concluir a operação.");
      return null;
    } finally {
      setEnviando(false);
    }
  }

  const formas = dados?.porForma ?? [];

  const contadoDe = (forma: Forma) => {
    const digitado = contagens[forma.chave];

    if (digitado !== undefined) return lerValor(digitado);
    if (!forma.conferir) return forma.esperado;

    return forma.chave === "dinheiro" ? null : forma.esperado;
  };

  const textoContado = (forma: Forma) => {
    const digitado = contagens[forma.chave];

    if (digitado !== undefined) return digitado;

    return forma.chave === "dinheiro" || !forma.conferir ? "" : forma.esperado.toFixed(2).replace(".", ",");
  };

  const diferencas = formas.map((forma) => {
    const contado = contadoDe(forma);

    return { forma, contado, diferenca: contado === null ? null : arredondar(contado - forma.esperado) };
  });

  const completo = diferencas.every((item) => item.contado !== null);
  const diferencaTotal = arredondar(diferencas.reduce((soma, item) => soma + (item.diferenca ?? 0), 0));
  const temDiferenca = diferencas.some((item) => item.diferenca !== null && Math.abs(item.diferenca) >= 0.01);

  async function fecharCaixa() {
    if (!dados?.caixa || !dados.resumo) return;

    if (!completo) {
      setErro("Informe o valor contado de todas as formas de pagamento.");
      return;
    }

    if (temDiferenca && justificativa.trim().length < 3) {
      setErro("Há diferença no fechamento. Descreva a justificativa.");
      return;
    }

    const resumoDia = dados.resumo;
    const abertoEm = dados.caixa.abertoEm;
    const aviso = temDiferenca
      ? `Fechar o caixa com diferença total de ${moeda(diferencaTotal)}? Isso não pode ser desfeito.`
      : "Fechar o caixa? Isso não pode ser desfeito.";

    if (!(await confirmar(aviso))) return;

    const resultado = await enviar("close", {
      registerId: dados.caixa.id,
      counts: diferencas
        .filter((item) => item.forma.conferir)
        .map((item) => ({ method: item.forma.rotulo, amount: item.contado ?? 0 })),
      note: justificativa.trim(),
    });

    if (resultado) {
      setFechamento({
        resultado: resultado as Resultado,
        resumo: resumoDia,
        abertoEm,
        fechadoEm: new Date().toISOString(),
        justificativa: justificativa.trim(),
      });
      setContagens({});
      setJustificativa("");
    }
  }

  function montarExportacao(): DadosExportacao {
    const atual = fechamento!;

    return {
      arquivo: `fechamento-caixa-${atual.fechadoEm.slice(0, 10)}`,
      titulo: "Fechamento de caixa",
      periodo: `Aberto em ${new Date(atual.abertoEm).toLocaleString("pt-BR")} · fechado em ${new Date(atual.fechadoEm).toLocaleString("pt-BR")}`,
      resumo: [
        { rotulo: "Fundo de troco", valor: moeda(atual.resumo.abertura) },
        { rotulo: "Suprimentos", valor: moeda(atual.resumo.suprimentos) },
        { rotulo: "Sangrias", valor: moeda(atual.resumo.sangrias) },
        { rotulo: "Vendas", valor: `${atual.resumo.vendasQtd} · ${moeda(atual.resumo.vendasTotal)}` },
        { rotulo: "Diferença total", valor: textoDiferenca(atual.resultado.totalDifference) },
        { rotulo: "Justificativa", valor: atual.justificativa || "—" },
      ],
      colunas: [
        { titulo: "Forma de pagamento" },
        { titulo: "Vendas", tipo: "inteiro" },
        { titulo: "Esperado", tipo: "moeda" },
        { titulo: "Contado", tipo: "moeda" },
        { titulo: "Diferença", tipo: "moeda" },
      ],
      linhas: atual.resultado.methods.map((item) => [
        item.method,
        item.salesCount,
        item.expected,
        item.counted,
        item.difference,
      ]),
      total: [
        "Total",
        "",
        atual.resultado.methods.reduce((soma, item) => soma + item.expected, 0),
        atual.resultado.methods.reduce((soma, item) => soma + item.counted, 0),
        atual.resultado.totalDifference,
      ],
    };
  }

  if (fechamento) {
    const { resultado } = fechamento;

    return (
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Caixa fechado</h1>
            <p className="text-sm text-slate-500">
              {new Date(fechamento.abertoEm).toLocaleString("pt-BR")} até{" "}
              {new Date(fechamento.fechadoEm).toLocaleString("pt-BR")}
            </p>
          </div>
          <span
            className={
              "rounded-full px-3 py-1 text-sm font-semibold " +
              (Math.abs(resultado.totalDifference) < 0.01 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800")
            }
          >
            {textoDiferenca(resultado.totalDifference)}
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow-sm">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-3">Forma</th>
                <th className="py-2 pr-3 text-right">Vendas</th>
                <th className="py-2 pr-3 text-right">Esperado</th>
                <th className="py-2 pr-3 text-right">Contado</th>
                <th className="py-2 text-right">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {resultado.methods.map((item) => (
                <tr key={item.method} className="border-b border-slate-100 text-slate-700">
                  <td className="py-3 pr-3 font-medium text-slate-900">{item.method}</td>
                  <td className="py-3 pr-3 text-right">{item.salesCount}</td>
                  <td className="py-3 pr-3 text-right">{moeda(item.expected)}</td>
                  <td className="py-3 pr-3 text-right">{moeda(item.counted)}</td>
                  <td className={"py-3 text-right font-semibold " + classeDiferenca(item.difference)}>
                    {textoDiferenca(item.difference)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {fechamento.justificativa ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Justificativa: {fechamento.justificativa}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <BotoesExportar dados={montarExportacao} />
          <button
            type="button"
            onClick={() => setFechamento(null)}
            className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700"
          >
            Abrir novo caixa
          </button>
        </div>
      </div>
    );
  }

  if (!dados) {
    return (
      <div className="p-6">
        {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : <p className="text-slate-500">Carregando caixa…</p>}
      </div>
    );
  }

  if (!dados.aberto) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-2xl font-bold text-slate-900">Abrir caixa</h1>

        {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}

        <label className="block text-sm font-medium text-slate-700">
          Fundo de troco
          <input
            type="number"
            min="0"
            step="0.01"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            className={classeCampo + " mt-1"}
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Observação
          <input value={observacao} onChange={(evento) => setObservacao(evento.target.value)} className={classeCampo + " mt-1"} />
        </label>

        <button
          type="button"
          disabled={enviando}
          onClick={() => enviar("open", { openingAmount: Number(valor || 0), note: observacao })}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
        >
          Abrir caixa
        </button>
      </div>
    );
  }

  const resumo = dados.resumo!;
  const pendentes = diferencas.filter((item) => item.contado === null).map((item) => item.forma.rotulo);
  const motivoBloqueio = enviando
    ? "Fechando o caixa…"
    : !dados.podeFechar
      ? "seu perfil não pode fechar o caixa. Peça a um gerente ou ao proprietário, ou libere em Configurações."
      : pendentes.length > 0
        ? `informe o valor contado em ${pendentes.join(", ")}.`
        : temDiferenca && justificativa.trim().length < 3
          ? "há diferença no fechamento, descreva a justificativa."
          : "";

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Caixa aberto</h1>
          <p className="text-sm text-slate-500">Desde {new Date(dados.caixa!.abertoEm).toLocaleString("pt-BR")}</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-700">Aberto</span>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Fundo de troco", moeda(resumo.abertura)],
          ["Suprimentos", moeda(resumo.suprimentos)],
          ["Sangrias", moeda(resumo.sangrias)],
          ["Vendas do turno", `${resumo.vendasQtd} · ${moeda(resumo.vendasTotal)}`],
        ].map(([rotulo, texto]) => (
          <div key={rotulo} className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{rotulo}</p>
            <p className="text-lg font-bold text-slate-900">{texto}</p>
          </div>
        ))}
      </div>

      {resumo.canceladasQtd > 0 ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {resumo.canceladasQtd} venda(s) cancelada(s) neste turno ({moeda(resumo.canceladasValor)}). Elas não entram no esperado.
        </p>
      ) : null}

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Sangria ou suprimento</h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={tipo}
            onChange={(evento) => setTipo(evento.target.value as "sangria" | "suprimento")}
            className={classeInput + " w-auto!"}
          >
            <option value="sangria">Sangria (retirada)</option>
            <option value="suprimento">Suprimento (entrada)</option>
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Valor"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            className={classeInput + " w-32!"}
          />
          <input
            placeholder="Observação"
            value={observacao}
            onChange={(evento) => setObservacao(evento.target.value)}
            className={classeInput + " min-w-40 flex-1"}
          />
          <button
            type="button"
            disabled={enviando}
            onClick={() =>
              enviar("movement", {
                registerId: dados.caixa!.id,
                type: tipo,
                amount: Number(valor || 0),
                note: observacao,
              })
            }
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            Registrar
          </button>
        </div>

        {dados.movimentos.length > 0 ? (
          <div className="space-y-2 pt-2">
            {dados.movimentos.map((movimento) => (
              <div key={movimento.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="font-semibold capitalize text-slate-700">{movimento.tipo}</span>
                <span className="min-w-0 flex-1 truncate text-slate-500">
                  {new Date(movimento.criadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  {movimento.observacao ? " · " + movimento.observacao : ""}
                </span>
                <span className={movimento.tipo === "sangria" ? "font-bold text-red-600" : "font-bold text-emerald-600"}>
                  {movimento.tipo === "sangria" ? "-" : "+"}
                  {moeda(movimento.valor)}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <div>
          <h2 className="font-semibold text-slate-900">Fechar caixa: conferência por forma de pagamento</h2>
          <p className="mt-1 text-sm text-slate-500">
            Conte o dinheiro da gaveta e confira os demais valores com a maquininha, o extrato do Pix ou o comprovante
            de cada forma. Pix e cartões já vêm preenchidos com o valor esperado; ajuste se algo não bater.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-3">Forma</th>
                <th className="py-2 pr-3 text-right">Vendas</th>
                <th className="py-2 pr-3 text-right">Esperado</th>
                <th className="w-40 py-2 pr-3 text-right">Contado</th>
                <th className="py-2 text-right">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {diferencas.map(({ forma, diferenca }) => (
                <tr key={forma.chave} className="border-b border-slate-100 text-slate-700">
                  <td className="py-3 pr-3 font-medium text-slate-900">
                    {forma.rotulo}
                    {forma.chave !== "dinheiro" ? <EtiquetaPlano recurso="caixa.por_forma" className="ml-2 align-middle" /> : null}
                    {forma.chave === "dinheiro" ? (
                      <span className="block text-xs font-normal text-slate-500">
                        fundo + suprimentos − sangrias + vendas
                      </span>
                    ) : null}
                    {!forma.conferir ? <span className="block text-xs font-normal text-slate-500">não entra na conferência</span> : null}
                  </td>
                  <td className="py-3 pr-3 text-right">{forma.vendas}</td>
                  <td className="py-3 pr-3 text-right">{moeda(forma.esperado)}</td>
                  <td className="py-3 pr-3 text-right">
                    {forma.conferir ? (
                      <input
                        inputMode="decimal"
                        value={textoContado(forma)}
                        placeholder="0,00"
                        aria-label={"Valor contado em " + forma.rotulo}
                        disabled={forma.chave !== "dinheiro" && !porForma}
                        onChange={(evento) => setContagens((atual) => ({ ...atual, [forma.chave]: evento.target.value }))}
                        className={
                          classeInput +
                          " text-right disabled:cursor-not-allowed disabled:opacity-60 " +
                          (contadoDe(forma) === null ? "border-amber-400 ring-2 ring-amber-200" : "")
                        }
                      />
                    ) : (
                      moeda(forma.esperado)
                    )}
                  </td>
                  <td className={"py-3 text-right font-semibold " + (diferenca === null ? "text-slate-400" : classeDiferenca(diferenca))}>
                    {diferenca === null ? "Informe" : textoDiferenca(diferenca)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="text-slate-900">
                <td className="py-3 pr-3 font-bold">Total</td>
                <td className="py-3 pr-3 text-right">{formas.reduce((soma, forma) => soma + forma.vendas, 0)}</td>
                <td className="py-3 pr-3 text-right font-bold">{moeda(arredondar(formas.reduce((soma, forma) => soma + forma.esperado, 0)))}</td>
                <td />
                <td className={"py-3 text-right font-bold " + classeDiferenca(diferencaTotal)}>
                  {completo ? textoDiferenca(diferencaTotal) : "—"}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {temDiferenca ? (
          <label className="block text-sm font-medium text-slate-700">
            Justificativa da diferença *
            <textarea
              rows={2}
              value={justificativa}
              onChange={(evento) => setJustificativa(evento.target.value)}
              placeholder="Ex.: troco dado a mais, sangria sem registro, taxa da maquininha…"
              className={classeCampo + " mt-1"}
            />
          </label>
        ) : null}

        <span title={motivoBloqueio ? "Para fechar: " + motivoBloqueio : undefined} className="block">
          <button
            type="button"
            disabled={motivoBloqueio !== ""}
            aria-describedby={motivoBloqueio ? "motivo-bloqueio" : undefined}
            onClick={fecharCaixa}
            className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Fechando…" : "Fechar caixa"}
          </button>
        </span>

        {motivoBloqueio && !enviando ? (
          <p id="motivo-bloqueio" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
            Para fechar: {motivoBloqueio}
          </p>
        ) : null}

      </div>
    </div>
  );
}
