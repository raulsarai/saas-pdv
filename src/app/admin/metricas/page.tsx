"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao, Indicador } from "../AdminPagina";
import { api, brl, dataHoraBr } from "../adminApi";

type Mes = {
  mes: string;
  cadastros: number;
  novos_pagantes: number;
  cancelados: number;
  base_inicio: number;
  gasto: number | null;
  churn_pct: number | null;
  cac: number | null;
};

type Servico = { estado: "ok" | "falha" | "nao_configurado"; ms: number | null; detalhe?: string };

type Dados = {
  mrr: number;
  arr: number;
  ativas: number;
  arpu: number | null;
  serie: Mes[];
  funil: {
    cadastros_30d: number;
    em_trial: number;
    pagantes_historico: number;
    ativas: number;
    inadimplentes: number;
    canceladas: number;
  };
  snapshots: { dia: string; mrr: number }[];
  resumo: {
    churn_medio_pct: number | null;
    ltv: number | null;
    cac_medio: number | null;
    ltv_cac: number | null;
    conversao_pct: number | null;
    meses_fechados: number;
  };
  saude: {
    vendas_hoje: number;
    faturamento_hoje: number;
    lojas_vendendo_hoje: number;
    lojas_total: number;
    eventos_24h: number;
    eventos_pendentes: number;
    ultimo_evento: string | null;
    avisos_pendentes: number;
    avisos_falhos_24h: number;
    servicos: { api: Servico; banco: Servico; asaas: Servico };
  };
};

const nomeMes = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });

const pct = (valor: number | null) => (valor === null ? "—" : valor.toString().replace(".", ",") + "%");
const real = (valor: number | null) => (valor === null ? "—" : brl(valor));

function Linha({ pontos }: { pontos: { dia: string; mrr: number }[] }) {
  if (pontos.length < 2) {
    return <p className="text-sm text-slate-500">A evolução aparece depois de 2 dias de coleta pelo cron diário.</p>;
  }

  const maximo = Math.max(...pontos.map((p) => p.mrr), 1);
  const minimo = Math.min(...pontos.map((p) => p.mrr));
  const faixa = Math.max(maximo - minimo, 1);
  const largura = 600;
  const altura = 120;

  const caminho = pontos
    .map((ponto, indice) => {
      const x = (indice / (pontos.length - 1)) * largura;
      const y = altura - ((ponto.mrr - minimo) / faixa) * (altura - 16) - 8;

      return (indice === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    })
    .join(" ");

  return (
    <div>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="h-32 w-full" preserveAspectRatio="none" role="img" aria-label="MRR por dia">
        <path d={caminho} fill="none" stroke="#9333ea" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>{new Date(pontos[0].dia + "T12:00:00").toLocaleDateString("pt-BR")}</span>
        <span>
          {brl(pontos[pontos.length - 1].mrr)} em{" "}
          {new Date(pontos[pontos.length - 1].dia + "T12:00:00").toLocaleDateString("pt-BR")}
        </span>
      </p>
    </div>
  );
}

function CartaoServico({ nome, servico }: { nome: string; servico: Servico }) {
  const cores = {
    ok: "bg-emerald-100 text-emerald-800",
    falha: "bg-rose-100 text-rose-800",
    nao_configurado: "bg-slate-200 text-slate-700",
  };

  const textos = { ok: "No ar", falha: "Com falha", nao_configurado: "Não configurado" };

  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{nome}</p>
      <span className={"mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-semibold " + cores[servico.estado]}>
        {textos[servico.estado]}
      </span>
      <p className="mt-1 text-[11px] text-slate-500">
        {servico.ms !== null && servico.ms > 0 ? servico.ms + " ms" : ""}
        {servico.detalhe ? (servico.ms ? " · " : "") + servico.detalhe : ""}
      </p>
    </div>
  );
}

export default function PaginaMetricas() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [mesGasto, setMesGasto] = useState("");
  const [valorGasto, setValorGasto] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setDados(await api<Dados>("/api/v1/admin/metricas"));
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (!mesGasto && dados?.serie.length) setMesGasto(dados.serie[dados.serie.length - 1].mes.slice(0, 7));
  }, [dados, mesGasto]);

  async function salvarGasto() {
    setAviso("");
    setSalvando(true);

    try {
      await api("/api/v1/admin/metricas", { mes: mesGasto, valor: Number(valorGasto.replace(",", ".")), nota: null });
      setAviso("Gasto de " + mesGasto + " salvo.");
      setValorGasto("");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <AdminPagina
      titulo="Métricas do negócio"
      subtitulo="Receita, perda de clientes, funil de conversão e saúde do sistema."
    >
      <Aviso texto={erro} erro />

      {dados ? (
        <>
          <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Indicador titulo="MRR" valor={brl(dados.mrr)} detalhe={"ARR " + brl(dados.arr)} />
            <Indicador titulo="Assinaturas ativas" valor={String(dados.ativas)} detalhe={"ARPU " + real(dados.arpu)} />
            <Indicador
              titulo="Churn mensal"
              valor={pct(dados.resumo.churn_medio_pct)}
              detalhe={dados.resumo.meses_fechados + " mês(es) fechado(s)"}
            />
            <Indicador titulo="LTV" valor={real(dados.resumo.ltv)} detalhe="ARPU ÷ churn" />
            <Indicador titulo="CAC" valor={real(dados.resumo.cac_medio)} detalhe="gasto ÷ novos pagantes" />
            <Indicador
              titulo="LTV / CAC"
              valor={dados.resumo.ltv_cac === null ? "—" : dados.resumo.ltv_cac.toString().replace(".", ",") + "x"}
              detalhe="acima de 3x é saudável"
            />
          </section>

          {dados.resumo.churn_medio_pct === null || dados.resumo.churn_medio_pct === 0 ? (
            <Aviso texto="Churn e LTV só aparecem depois que houver assinantes que pagaram e cancelaram em meses fechados. Com poucos clientes, os números oscilam muito." />
          ) : null}

          <div className="grid gap-5 lg:grid-cols-2">
            <Cartao titulo="Funil de conversão">
              <ul className="space-y-2 text-sm">
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Cadastros (30 dias)</span>
                  <span className="font-semibold text-slate-900">{dados.funil.cadastros_30d}</span>
                </li>
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Em teste agora</span>
                  <span className="font-semibold text-slate-900">{dados.funil.em_trial}</span>
                </li>
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Já pagaram alguma vez</span>
                  <span className="font-semibold text-slate-900">{dados.funil.pagantes_historico}</span>
                </li>
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Ativas hoje</span>
                  <span className="font-semibold text-emerald-700">{dados.funil.ativas}</span>
                </li>
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Inadimplentes</span>
                  <span className="font-semibold text-rose-700">{dados.funil.inadimplentes}</span>
                </li>
                <li className="flex justify-between border-b border-slate-100 pb-1">
                  <span className="text-slate-600">Canceladas</span>
                  <span className="font-semibold text-slate-900">{dados.funil.canceladas}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-slate-600">Conversão do teste em pago</span>
                  <span className="font-semibold text-purple-700">{pct(dados.resumo.conversao_pct)}</span>
                </li>
              </ul>
              <p className="mt-2 text-[11px] text-slate-500">
                A conversão considera lojas cadastradas há mais de 14 dias.
              </p>
            </Cartao>

            <Cartao titulo="Evolução do MRR">
              <Linha pontos={dados.snapshots} />
            </Cartao>
          </div>

          <Cartao titulo="Mês a mês">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-3">Mês</th>
                    <th className="py-2 pr-3 text-right">Cadastros</th>
                    <th className="py-2 pr-3 text-right">Novos pagantes</th>
                    <th className="py-2 pr-3 text-right">Cancelados</th>
                    <th className="py-2 pr-3 text-right">Churn</th>
                    <th className="py-2 pr-3 text-right">Gasto em marketing</th>
                    <th className="py-2 text-right">CAC</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.serie.map((mes) => (
                    <tr key={mes.mes} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3 font-semibold capitalize text-slate-900">{nomeMes(mes.mes)}</td>
                      <td className="py-2 pr-3 text-right text-slate-800">{mes.cadastros}</td>
                      <td className="py-2 pr-3 text-right text-slate-800">{mes.novos_pagantes}</td>
                      <td className="py-2 pr-3 text-right text-slate-800">{mes.cancelados}</td>
                      <td className="py-2 pr-3 text-right text-slate-800">{pct(mes.churn_pct)}</td>
                      <td className="py-2 pr-3 text-right text-slate-800">{real(mes.gasto)}</td>
                      <td className="py-2 text-right font-semibold text-slate-900">{real(mes.cac)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-slate-50 p-3">
              <label className="block text-xs font-semibold text-slate-700">
                Mês
                <input
                  type="month"
                  value={mesGasto}
                  onChange={(evento) => setMesGasto(evento.target.value)}
                  className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Gasto em marketing (R$)
                <input
                  value={valorGasto}
                  onChange={(evento) => setValorGasto(evento.target.value)}
                  inputMode="decimal"
                  placeholder="0,00"
                  className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                />
              </label>
              <button
                type="button"
                onClick={salvarGasto}
                disabled={salvando || !mesGasto || valorGasto.trim() === ""}
                className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
              >
                {salvando ? "Salvando..." : "Salvar gasto"}
              </button>
              <p className="text-[11px] text-slate-500">O CAC usa o gasto lançado aqui. Sem gasto, fica em branco.</p>
            </div>

            <div className="mt-2">
              <Aviso texto={aviso} />
            </div>
          </Cartao>

          <Cartao titulo="Saúde do sistema">
            <div className="grid gap-3 sm:grid-cols-3">
              <CartaoServico nome="API" servico={dados.saude.servicos.api} />
              <CartaoServico nome="Banco de dados" servico={dados.saude.servicos.banco} />
              <CartaoServico nome="Pagamentos (Asaas)" servico={dados.saude.servicos.asaas} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Indicador
                titulo="Vendas hoje"
                valor={String(dados.saude.vendas_hoje)}
                detalhe={brl(dados.saude.faturamento_hoje)}
              />
              <Indicador
                titulo="Lojas vendendo hoje"
                valor={dados.saude.lojas_vendendo_hoje + " de " + dados.saude.lojas_total}
              />
              <Indicador
                titulo="Eventos de pagamento (24h)"
                valor={String(dados.saude.eventos_24h)}
                detalhe={dados.saude.eventos_pendentes + " pendente(s) · último " + dataHoraBr(dados.saude.ultimo_evento)}
              />
              <Indicador
                titulo="Avisos por e-mail"
                valor={dados.saude.avisos_pendentes + " na fila"}
                detalhe={dados.saude.avisos_falhos_24h + " falha(s) em 24h"}
              />
            </div>
          </Cartao>
        </>
      ) : !erro ? (
        <p className="text-sm text-slate-500">Carregando métricas...</p>
      ) : null}
    </AdminPagina>
  );
}
