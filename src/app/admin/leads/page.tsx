"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Resultado } from "@/server/modules/leads-analytics";
import AdminPagina, { Aviso, Cartao, Indicador } from "../AdminPagina";
import { api, dataBr } from "../adminApi";
import {
  Barras,
  BarrasDuplas,
  Funil,
  MapaDeCalor,
  Rosca,
  SerieTemporal,
  TabelaGrupos,
  moeda,
  numero,
  porcento,
} from "./charts";
import LeadDrawer, { STATUS_COR, STATUS_ROTULO, type Admin } from "./LeadDrawer";

type Opcoes = { ufs: string[]; segmentos: string[]; fontes: string[]; admins: Admin[] };

type Resposta = {
  filtros: { ini: string; fim: string };
  opcoes: Opcoes;
  truncado: boolean;
  dados: Resultado;
};

type LinhaLista = {
  lead_key: string;
  origem_tipo: string;
  nome: string | null;
  empresa: string | null;
  telefone: string | null;
  uf: string | null;
  cidade: string | null;
  fonte_declarada: string | null;
  utm_source: string | null;
  criado_em: string;
  plano: string | null;
  status: string;
  score: number;
  owner_email: string | null;
  next_followup_at: string | null;
};

type Lista = { linhas: LinhaLista[]; total: number; pagina: number; limite: number };

type Filtros = { preset: string; ini: string; fim: string; uf: string; segmento: string; fonte: string; plano: string; tipo: string };

const ABAS = [
  { id: "geral", texto: "Visão geral" },
  { id: "origem", texto: "Origem" },
  { id: "geografia", texto: "Geografia" },
  { id: "negocio", texto: "Negócio" },
  { id: "coortes", texto: "Coortes" },
  { id: "leads", texto: "Leads" },
  { id: "relatorios", texto: "Relatórios" },
] as const;

const PRESETS = [
  { id: "7", texto: "7 dias" },
  { id: "30", texto: "30 dias" },
  { id: "90", texto: "90 dias" },
  { id: "365", texto: "12 meses" },
  { id: "custom", texto: "Personalizado" },
];

const RELATORIOS = [
  { tipo: "lista", titulo: "Lista completa de leads", texto: "Todos os leads do período, com contato, origem, status e pontuação (até 5.000)." },
  { tipo: "origem", titulo: "Origem e retorno", texto: "Leads, contas, assinantes e MRR por fonte, meio e origem declarada." },
  { tipo: "campanhas", titulo: "Qualidade de campanhas", texto: "Volume, conversão e telefones válidos por campanha (UTM)." },
  { tipo: "demografia", titulo: "Demografia e praças", texto: "Resultado por estado e cidade." },
  { tipo: "negocio", titulo: "Perfil de negócio", texto: "Resultado por segmento, tipo de negócio e plano." },
  { tipo: "perdas", titulo: "Motivos de perda", texto: "Por que os leads foram perdidos ou desqualificados." },
  { tipo: "qualidade", titulo: "Qualidade dos dados", texto: "Percentual de preenchimento de cada campo." },
  { tipo: "coortes", titulo: "Coortes por mês", texto: "Ativação e conversão por mês de entrada." },
];

function hojeBrt() {
  return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
}

function somarDias(data: string, dias: number) {
  return new Date(new Date(data + "T12:00:00Z").getTime() + dias * 86400000).toISOString().slice(0, 10);
}

function periodoDoPreset(preset: string) {
  const fim = hojeBrt();

  return { ini: somarDias(fim, -(Number(preset) - 1)), fim };
}

function consulta(filtros: Filtros, extra: Record<string, string> = {}) {
  const parametros = new URLSearchParams({ ini: filtros.ini, fim: filtros.fim });

  for (const chave of ["uf", "segmento", "fonte", "plano", "tipo"] as const) {
    if (filtros[chave]) parametros.set(chave, filtros[chave]);
  }

  for (const [chave, valor] of Object.entries(extra)) {
    if (valor) parametros.set(chave, valor);
  }

  return parametros.toString();
}

function variacao(atual: number, anterior: number) {
  if (anterior === 0) return atual > 0 ? "novo no período" : "sem base de comparação";

  const delta = Math.round(((atual - anterior) / anterior) * 100);

  return (delta >= 0 ? "+" : "") + delta + "% vs. período anterior";
}

function csvDeLinhas(linhas: LinhaLista[]) {
  const cabecalho = ["nome", "empresa", "telefone", "uf", "cidade", "origem_declarada", "fonte", "status", "pontuacao", "plano", "criado_em"];
  const celula = (valor: unknown) => {
    const texto = valor === null || valor === undefined ? "" : String(valor);

    return /[";\n]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
  };

  const corpo = linhas.map((l) =>
    [l.nome, l.empresa, l.telefone, l.uf, l.cidade, l.fonte_declarada, l.utm_source, STATUS_ROTULO[l.status] ?? l.status, l.score, l.plano, l.criado_em]
      .map(celula)
      .join(";")
  );

  return "\ufeff" + [cabecalho.join(";"), ...corpo].join("\r\n");
}

export default function PaginaLeads() {
  const inicial = periodoDoPreset("90");
  const [filtros, setFiltros] = useState<Filtros>({ preset: "90", ...inicial, uf: "", segmento: "", fonte: "", plano: "", tipo: "" });
  const [aba, setAba] = useState<(typeof ABAS)[number]["id"]>("geral");
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const [lista, setLista] = useState<Lista | null>(null);
  const [erroLista, setErroLista] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [scoreMin, setScoreMin] = useState("");
  const [soTelefone, setSoTelefone] = useState(false);
  const [soCnpj, setSoCnpj] = useState(false);
  const [ordem, setOrdem] = useState("recentes");
  const [pagina, setPagina] = useState(1);

  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [loteStatus, setLoteStatus] = useState("");
  const [loteDono, setLoteDono] = useState("");
  const [loteMotivo, setLoteMotivo] = useState("");
  const [aviso, setAviso] = useState("");

  const [aberto, setAberto] = useState<string | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);

    try {
      setResposta(await api<Resposta>("/api/v1/admin/leads/metricas?" + consulta(filtros)));
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    } finally {
      setCarregando(false);
    }
  }, [filtros]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const carregarLista = useCallback(async () => {
    try {
      setLista(
        await api<Lista>(
          "/api/v1/admin/leads?" +
            consulta(filtros, {
              status: statusFiltro,
              busca: buscaAplicada,
              scoreMin,
              soTelefone: soTelefone ? "1" : "",
              soCnpj: soCnpj ? "1" : "",
              ordem,
              pagina: String(pagina),
            }),
        ),
      );
      setErroLista("");
    } catch (falha) {
      setErroLista(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, [filtros, statusFiltro, buscaAplicada, scoreMin, soTelefone, soCnpj, ordem, pagina]);

  useEffect(() => {
    if (aba === "leads") carregarLista();
  }, [aba, carregarLista]);

  function mudarFiltro(parcial: Partial<Filtros>) {
    setPagina(1);
    setSelecionados([]);
    setFiltros((atual) => ({ ...atual, ...parcial }));
  }

  function escolherPreset(preset: string) {
    if (preset === "custom") {
      mudarFiltro({ preset });

      return;
    }

    mudarFiltro({ preset, ...periodoDoPreset(preset) });
  }

  async function aplicarLote() {
    setAviso("");

    try {
      await api("/api/v1/admin/leads", {
        acao: "lote",
        chaves: selecionados,
        status: loteStatus || null,
        ownerId: loteDono || null,
        motivo: loteMotivo || null,
      });

      setAviso(selecionados.length + " lead(s) atualizado(s).");
      setSelecionados([]);
      await Promise.all([carregarLista(), carregar()]);
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao atualizar.");
    }
  }

  function exportarSelecionados() {
    const linhas = (lista?.linhas ?? []).filter((l) => selecionados.includes(l.lead_key));
    const blob = new Blob([csvDeLinhas(linhas)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");

    link.href = URL.createObjectURL(blob);
    link.download = "leads-selecionados.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const dados = resposta?.dados;
  const opcoes = resposta?.opcoes;

  const leituras = useMemo(() => {
    if (!dados) return [];

    const itens: string[] = [];
    const fontes = dados.origem.fonte.filter((f) => f.cadastros >= 3);
    const melhor = [...fontes].sort((a, b) => (b.conversao ?? 0) - (a.conversao ?? 0))[0];

    if (dados.origem.fonte[0]) {
      itens.push(`Maior origem: ${dados.origem.fonte[0].nome}, com ${dados.origem.fonte[0].leads} lead(s).`);
    }

    if (melhor && (melhor.conversao ?? 0) > 0) {
      itens.push(`Melhor conversão (mín. 3 contas): ${melhor.nome}, com ${porcento(melhor.conversao)} virando assinante.`);
    }

    if (dados.geografia.uf[0]) {
      itens.push(`Praça mais forte: ${dados.geografia.uf[0].nome}, com ${dados.geografia.uf[0].leads} lead(s).`);
    }

    if (dados.origem.sem_rastreio > 0) {
      itens.push(`${dados.origem.sem_rastreio} lead(s) disseram vir de canal digital, mas não têm origem rastreada.`);
    }

    if (dados.kpis.quentes > 0) {
      itens.push(`${dados.kpis.quentes} lead(s) quente(s) ainda sem assinar: veja a aba Leads ordenada por pontuação.`);
    }

    return itens;
  }, [dados]);

  const admins = opcoes?.admins ?? [];
  const k = dados?.kpis;

  return (
    <AdminPagina
      titulo="Inteligência de leads"
      subtitulo="De onde vêm os leads, quem são, que negócio têm e o que vira assinatura."
    >
      <Cartao>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => escolherPreset(preset.id)}
                className={
                  "rounded-full px-3 py-1.5 text-xs font-semibold " +
                  (filtros.preset === preset.id ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")
                }
              >
                {preset.texto}
              </button>
            ))}
          </div>

          {filtros.preset === "custom" ? (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={filtros.ini}
                max={filtros.fim}
                onChange={(evento) => mudarFiltro({ ini: evento.target.value })}
                aria-label="Início"
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
              />
              <span className="text-xs text-slate-500">até</span>
              <input
                type="date"
                value={filtros.fim}
                min={filtros.ini}
                onChange={(evento) => mudarFiltro({ fim: evento.target.value })}
                aria-label="Fim"
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
              />
            </div>
          ) : null}

          {(
            [
              ["uf", "Estado", opcoes?.ufs ?? []],
              ["segmento", "Segmento", opcoes?.segmentos ?? []],
              ["fonte", "Origem", opcoes?.fontes ?? []],
            ] as const
          ).map(([chave, rotulo, valores]) => (
            <select
              key={chave}
              value={filtros[chave]}
              onChange={(evento) => mudarFiltro({ [chave]: evento.target.value } as Partial<Filtros>)}
              aria-label={rotulo}
              className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
            >
              <option value="">{rotulo}: todos</option>
              {valores.map((valor) => (
                <option key={valor} value={valor}>
                  {valor}
                </option>
              ))}
            </select>
          ))}

          <select
            value={filtros.plano}
            onChange={(evento) => mudarFiltro({ plano: evento.target.value })}
            aria-label="Plano"
            className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
          >
            <option value="">Plano: todos</option>
            <option value="essencial">Essencial</option>
            <option value="pro">Pro</option>
            <option value="scale">Scale</option>
          </select>

          <select
            value={filtros.tipo}
            onChange={(evento) => mudarFiltro({ tipo: evento.target.value })}
            aria-label="Tipo"
            className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
          >
            <option value="">Tipo: todos</option>
            <option value="cadastro">Criaram conta</option>
            <option value="prospect">Contatos (prospects)</option>
          </select>

          <button
            type="button"
            onClick={() => setNovoAberto(true)}
            className="ml-auto rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            Novo lead manual
          </button>
        </div>

        <p className="mt-2 text-[11px] text-slate-500">
          {dataBr(filtros.ini)} a {dataBr(filtros.fim)}
          {carregando ? " · atualizando..." : ""}
        </p>
      </Cartao>

      <Aviso texto={erro} erro />
      {resposta?.truncado ? <Aviso texto="O período tem mais de 20.000 leads: a análise considera só os primeiros 20.000. Reduza o período." erro /> : null}

      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-white px-3 py-2 shadow-sm">
        {ABAS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setAba(item.id)}
            className={
              "rounded-full px-3 py-1.5 text-xs font-semibold " +
              (aba === item.id ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")
            }
          >
            {item.texto}
          </button>
        ))}
      </div>

      {dados && k ? (
        <>
          {aba === "geral" ? (
            <>
              <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Indicador titulo="Leads no período" valor={numero(k.leads)} detalhe={variacao(k.leads, k.anterior.leads)} />
                <Indicador titulo="Lead → conta (teste)" valor={porcento(k.lead_para_trial)} detalhe={`${k.cadastros} contas, ${k.prospects} contatos`} />
                <Indicador
                  titulo="Conta → assinante"
                  valor={porcento(k.trial_para_pago)}
                  detalhe={k.trial_para_pago_anterior === null ? "sem período anterior" : "antes: " + porcento(k.trial_para_pago_anterior)}
                />
                <Indicador titulo="Ativação (1ª venda)" valor={porcento(k.ativacao)} detalhe={`${k.ativaram} loja(s) venderam`} />
                <Indicador
                  titulo="Tempo até pagar"
                  valor={k.tempo_mediano_pagar === null ? "—" : k.tempo_mediano_pagar + " dias"}
                  detalhe={k.tempo_medio_pagar === null ? "mediana" : "mediana · média " + k.tempo_medio_pagar + " dias"}
                />
                <Indicador titulo="MRR ganho (estimado)" valor={moeda(k.mrr_ganho)} detalhe="preço de tabela das assinaturas ativas" />
                <Indicador titulo="MRR em teste (pipeline)" valor={moeda(k.mrr_pipeline)} detalhe="se todos os testes virarem assinatura" />
                <Indicador
                  titulo="CAC / custo por lead"
                  valor={k.cac === null ? "—" : moeda(k.cac)}
                  detalhe={k.custo_por_lead === null ? "lance o gasto em Métricas" : moeda(k.custo_por_lead) + " por lead"}
                />
              </section>

              {leituras.length > 0 ? (
                <Cartao titulo="Leitura rápida">
                  <ul className="space-y-1 text-sm text-slate-700">
                    {leituras.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </Cartao>
              ) : null}

              <div className="grid gap-5 lg:grid-cols-2">
                <Cartao titulo="Funil de conversão">
                  <Funil etapas={dados.funil} />
                  {!dados.rastreio.ativo ? (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      As duas primeiras etapas dependem do rastreio de visitas, que começa a coletar depois da instalação deste pacote.
                    </p>
                  ) : (
                    <p className="mt-3 text-[11px] text-slate-500">Rastreio de visitas ativo desde {dataBr(dados.rastreio.desde)}.</p>
                  )}
                </Cartao>

                <Cartao titulo={dados.periodo.semanal ? "Aquisição por semana" : "Aquisição por dia"}>
                  <SerieTemporal pontos={dados.serie} />
                </Cartao>

                <Cartao titulo="Origem dos leads (rastreada)">
                  <Rosca fatias={dados.origem.fonte.slice(0, 8).map((i) => ({ nome: i.nome, valor: i.leads }))} />
                </Cartao>

                <Cartao titulo="Situação do funil comercial">
                  <Barras
                    itens={dados.status.filter((s) => s.leads > 0).map((s) => ({ nome: STATUS_ROTULO[s.nome] ?? s.nome, valor: s.leads }))}
                  />
                </Cartao>

                <Cartao titulo="Quando os leads chegam">
                  <MapaDeCalor matriz={dados.momento.calor} />
                  <p className="mt-2 text-[11px] text-slate-500">Dia da semana e hora do cadastro, no horário de Brasília.</p>
                </Cartao>

                <Cartao titulo="Pontuação dos leads">
                  <Barras
                    itens={dados.scores.map((s) => ({
                      nome: s.nome,
                      valor: s.leads,
                      detalhe: s.convertidos > 0 ? s.convertidos + " assinante(s)" : undefined,
                    }))}
                  />
                </Cartao>
              </div>
            </>
          ) : null}

          {aba === "origem" ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Cartao titulo="Origem declarada no cadastro">
                <TabelaGrupos titulo="Origem" linhas={dados.origem.declarada} />
              </Cartao>
              <Cartao titulo="Primeiro toque × último toque">
                <BarrasDuplas
                  rotuloA="Primeiro toque"
                  rotuloB="Último toque"
                  itens={dados.origem.primeiro_x_ultimo.map((i) => ({ nome: i.nome, a: i.primeiro, b: i.ultimo }))}
                />
              </Cartao>
              <Cartao titulo="Fonte rastreada (UTM e referrer)">
                <TabelaGrupos titulo="Fonte" linhas={dados.origem.fonte} />
              </Cartao>
              <Cartao titulo="Meio">
                <TabelaGrupos titulo="Meio" linhas={dados.origem.meio} />
              </Cartao>
              <div className="lg:col-span-2">
                <Cartao titulo="Qualidade de campanhas">
                  <TabelaGrupos titulo="Fonte / meio / campanha" linhas={dados.origem.campanhas} />
                  {dados.origem.campanhas.length === 0 ? (
                    <p className="text-xs text-slate-500">Nenhuma campanha com utm_campaign no período. Use links com UTM nos anúncios.</p>
                  ) : null}
                </Cartao>
              </div>
              <Cartao titulo="Sites de origem (referrer)">
                <Barras itens={dados.origem.referrers.map((i) => ({ nome: i.nome, valor: i.leads }))} />
              </Cartao>
              <Cartao titulo="Páginas de entrada">
                <Barras itens={dados.origem.paginas.map((i) => ({ nome: i.nome, valor: i.leads }))} />
              </Cartao>
            </div>
          ) : null}

          {aba === "geografia" ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Cartao titulo="Leads por estado">
                <Barras itens={dados.geografia.uf.slice(0, 12).map((i) => ({ nome: i.nome, valor: i.leads, detalhe: i.convertidos + " assin." }))} />
              </Cartao>
              <Cartao titulo="Principais cidades">
                <Barras itens={dados.geografia.cidades.map((i) => ({ nome: i.nome, valor: i.leads, detalhe: i.convertidos + " assin." }))} cor="#34d399" />
              </Cartao>
              <div className="lg:col-span-2">
                <Cartao titulo="Resultado por estado">
                  <TabelaGrupos titulo="Estado" linhas={dados.geografia.uf} />
                </Cartao>
              </div>
              <Cartao titulo="Dispositivo">
                <Rosca fatias={dados.tecnologia.dispositivo.map((i) => ({ nome: i.nome, valor: i.leads }))} />
              </Cartao>
              <Cartao titulo="Sistema e navegador">
                <Barras itens={dados.tecnologia.sistema.map((i) => ({ nome: i.nome, valor: i.leads }))} cor="#38bdf8" />
                <div className="mt-4">
                  <Barras itens={dados.tecnologia.navegador.map((i) => ({ nome: i.nome, valor: i.leads }))} cor="#fbbf24" />
                </div>
                <p className="mt-2 text-[11px] text-slate-500">Dispositivo, sistema e navegador só existem para cadastros feitos depois da instalação do rastreio.</p>
              </Cartao>
            </div>
          ) : null}

          {aba === "negocio" ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Cartao titulo="Segmento">
                <Barras itens={dados.negocio.segmento.slice(0, 12).map((i) => ({ nome: i.nome, valor: i.leads, detalhe: porcento(i.conversao) + " conv." }))} cor="#34d399" />
              </Cartao>
              <Cartao titulo="Tipo de negócio">
                <Rosca fatias={dados.negocio.tipo.map((i) => ({ nome: i.nome, valor: i.leads }))} />
              </Cartao>
              <div className="lg:col-span-2">
                <Cartao titulo="Segmento × tipo de negócio (conversão em assinante)">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 uppercase tracking-wide text-slate-500">
                          <th className="py-2 pr-2">Segmento</th>
                          <th className="py-2 pr-2 text-right">Comércio</th>
                          <th className="py-2 pr-2 text-right">Serviço</th>
                          <th className="py-2 text-right">Ambos</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dados.negocio.matriz.map((linha) => (
                          <tr key={linha.segmento} className="border-b border-slate-100 last:border-0">
                            <td className="py-2 pr-2 font-medium text-slate-900">{linha.segmento}</td>
                            {linha.celulas.map((celula) => (
                              <td key={celula.tipo} className="py-2 pr-2 text-right text-slate-800">
                                {celula.leads === 0 ? "—" : `${celula.leads} · ${porcento(celula.conversao)}`}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">
                    Faixa de faturamento e quantidade de funcionários não são coletadas no cadastro hoje. Os blocos abaixo usam o uso do sistema como indicador de porte.
                  </p>
                </Cartao>
              </div>
              <Cartao titulo="Porte pelo catálogo (produtos cadastrados)">
                <TabelaGrupos titulo="Produtos" linhas={dados.negocio.porte_produtos} />
              </Cartao>
              <Cartao titulo="Porte pelo uso (vendas feitas)">
                <TabelaGrupos titulo="Vendas" linhas={dados.negocio.porte_vendas} />
              </Cartao>
              <Cartao titulo="Plano escolhido">
                <TabelaGrupos titulo="Plano" linhas={dados.negocio.plano} />
              </Cartao>
              <Cartao titulo="Motivos de perda">
                <Barras itens={dados.perdas.map((i) => ({ nome: i.nome, valor: i.leads }))} cor="#fb7185" />
              </Cartao>
            </div>
          ) : null}

          {aba === "coortes" ? (
            <div className="grid gap-5">
              <Cartao titulo="Coortes por mês de entrada">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-2">Mês</th>
                        <th className="py-2 pr-2 text-right">Contas</th>
                        <th className="py-2 pr-2 text-right">Contatos</th>
                        <th className="py-2 pr-2 text-right">Ativaram</th>
                        <th className="py-2 pr-2 text-right">Assinantes</th>
                        <th className="py-2 pr-2">Ativação</th>
                        <th className="py-2 pr-2">Conversão</th>
                        <th className="py-2 text-right">Dias até pagar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dados.coortes.map((linha) => (
                        <tr key={linha.mes} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-2 font-semibold text-slate-900">{linha.mes}</td>
                          <td className="py-2 pr-2 text-right text-slate-800">{linha.cadastros}</td>
                          <td className="py-2 pr-2 text-right text-slate-800">{linha.prospects}</td>
                          <td className="py-2 pr-2 text-right text-slate-800">{linha.ativaram}</td>
                          <td className="py-2 pr-2 text-right text-slate-800">{linha.convertidos}</td>
                          {[linha.pct_ativaram, linha.pct_convertidos].map((valor, indice) => (
                            <td key={indice} className="py-2 pr-2">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-20 rounded-full bg-slate-200">
                                  <div className="h-2 rounded-full bg-sky-400" style={{ width: Math.min(100, valor ?? 0) + "%" }} />
                                </div>
                                <span className="text-slate-700">{porcento(valor)}</span>
                              </div>
                            </td>
                          ))}
                          <td className="py-2 text-right text-slate-800">{linha.dias_mediano_pagar ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {dados.coortes.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p> : null}
                <p className="mt-2 text-[11px] text-slate-500">Para ver mais meses, escolha o período de 12 meses.</p>
              </Cartao>
              <Cartao titulo="Qualidade dos dados capturados">
                <Barras itens={dados.qualidade.map((i) => ({ nome: i.campo, valor: i.pct ?? 0 }))} formato={(n) => porcento(n)} cor="#2dd4bf" />
              </Cartao>
            </div>
          ) : null}
        </>
      ) : null}

      {aba === "leads" ? (
        <Cartao>
          <div className="flex flex-wrap items-end gap-2">
            <form
              onSubmit={(evento) => {
                evento.preventDefault();
                setPagina(1);
                setBuscaAplicada(busca);
              }}
              className="flex gap-2"
            >
              <input
                value={busca}
                onChange={(evento) => setBusca(evento.target.value)}
                placeholder="Nome, loja, e-mail ou telefone"
                className="w-60 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              <button type="submit" className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
                Buscar
              </button>
            </form>

            <select
              value={statusFiltro}
              onChange={(evento) => {
                setPagina(1);
                setStatusFiltro(evento.target.value);
              }}
              className="rounded-xl border border-slate-200 px-2 py-2 text-xs text-slate-900"
            >
              <option value="">Status: todos</option>
              {Object.entries(STATUS_ROTULO).map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
            </select>

            <select
              value={ordem}
              onChange={(evento) => setOrdem(evento.target.value)}
              className="rounded-xl border border-slate-200 px-2 py-2 text-xs text-slate-900"
            >
              <option value="recentes">Mais recentes</option>
              <option value="score">Maior pontuação</option>
              <option value="followup">Próximo contato</option>
              <option value="nome">Nome (A-Z)</option>
            </select>

            <input
              value={scoreMin}
              onChange={(evento) => {
                setPagina(1);
                setScoreMin(evento.target.value.replace(/\D/g, "").slice(0, 3));
              }}
              placeholder="Pontuação mín."
              inputMode="numeric"
              className="w-28 rounded-xl border border-slate-200 px-2 py-2 text-xs text-slate-900"
            />

            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={soTelefone} onChange={(evento) => setSoTelefone(evento.target.checked)} className="h-4 w-4" />
              Com telefone
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={soCnpj} onChange={(evento) => setSoCnpj(evento.target.checked)} className="h-4 w-4" />
              Com CNPJ
            </label>
          </div>

          {selecionados.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">{selecionados.length} selecionado(s)</p>
              <select
                value={loteStatus}
                onChange={(evento) => setLoteStatus(evento.target.value)}
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="">Manter status</option>
                {Object.entries(STATUS_ROTULO).map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
              <select
                value={loteDono}
                onChange={(evento) => setLoteDono(evento.target.value)}
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="">Manter responsável</option>
                {admins.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.email}
                  </option>
                ))}
              </select>
              {loteStatus === "lost" || loteStatus === "disqualified" ? (
                <input
                  value={loteMotivo}
                  onChange={(evento) => setLoteMotivo(evento.target.value)}
                  placeholder="Motivo da perda"
                  className="rounded-xl border border-slate-200 px-2 py-1.5 text-xs text-slate-900"
                />
              ) : null}
              <button
                type="button"
                onClick={aplicarLote}
                disabled={!loteStatus && !loteDono}
                className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Aplicar
              </button>
              <button type="button" onClick={exportarSelecionados} className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800">
                Exportar seleção
              </button>
            </div>
          ) : null}

          <div className="mt-3 space-y-2">
            <Aviso texto={aviso} />
            <Aviso texto={erroLista} erro />
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="w-8 py-2 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos"
                      checked={Boolean(lista && lista.linhas.length > 0 && lista.linhas.every((l) => selecionados.includes(l.lead_key)))}
                      onChange={(evento) =>
                        setSelecionados(evento.target.checked ? (lista?.linhas ?? []).map((l) => l.lead_key) : [])
                      }
                      className="h-4 w-4"
                    />
                  </th>
                  <th className="py-2 pr-3">Lead</th>
                  <th className="py-2 pr-3">Local</th>
                  <th className="py-2 pr-3">Origem</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Pontos</th>
                  <th className="py-2 pr-3">Responsável</th>
                  <th className="py-2">Entrou</th>
                </tr>
              </thead>
              <tbody>
                {(lista?.linhas ?? []).map((linha) => (
                  <tr
                    key={linha.lead_key}
                    className="cursor-pointer border-b border-slate-100 last:border-0"
                    onClick={() => setAberto(linha.lead_key)}
                  >
                    <td className="py-2 pr-2" onClick={(evento) => evento.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label="Selecionar lead"
                        checked={selecionados.includes(linha.lead_key)}
                        onChange={(evento) =>
                          setSelecionados((atual) =>
                            evento.target.checked ? [...atual, linha.lead_key] : atual.filter((chave) => chave !== linha.lead_key),
                          )
                        }
                        className="h-4 w-4"
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <p className="font-semibold text-slate-900">{linha.nome ?? "—"}</p>
                      <p className="text-xs text-slate-500">
                        {linha.empresa ?? ""}
                        {linha.origem_tipo === "prospect" ? " · contato" : ""}
                      </p>
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-700">{[linha.cidade, linha.uf].filter(Boolean).join(", ") || "—"}</td>
                    <td className="py-2 pr-3 text-xs text-slate-700">
                      {linha.fonte_declarada ?? "—"}
                      {linha.utm_source && linha.utm_source !== linha.fonte_declarada ? " · " + linha.utm_source : ""}
                    </td>
                    <td className="py-2 pr-3">
                      <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (STATUS_COR[linha.status] ?? "bg-slate-200 text-slate-700")}>
                        {STATUS_ROTULO[linha.status] ?? linha.status}
                      </span>
                      {linha.next_followup_at ? (
                        <p className="mt-1 text-[10px] text-slate-500">retornar {dataBr(linha.next_followup_at)}</p>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold text-slate-900">{linha.score}</td>
                    <td className="py-2 pr-3 text-xs text-slate-600">{linha.owner_email ?? "—"}</td>
                    <td className="py-2 text-xs text-slate-600">{dataBr(linha.criado_em)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {lista && lista.linhas.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Nenhum lead com esses filtros.</p> : null}
          </div>

          {lista && lista.total > lista.limite ? (
            <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
              <span>
                {(lista.pagina - 1) * lista.limite + 1} a {Math.min(lista.pagina * lista.limite, lista.total)} de {lista.total}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  disabled={pagina <= 1}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-40"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setPagina((p) => p + 1)}
                  disabled={pagina * lista.limite >= lista.total}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            </div>
          ) : null}
        </Cartao>
      ) : null}

      {aba === "relatorios" ? (
        <Cartao titulo="Relatórios prontos (CSV)">
          <p className="mb-3 text-xs text-slate-600">Usam o período e os filtros escolhidos acima. Abrem direto no Excel e no Google Planilhas.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {RELATORIOS.map((relatorio) => (
              <a
                key={relatorio.tipo}
                href={"/api/v1/admin/leads/exportar?" + consulta(filtros) + "&relatorio=" + relatorio.tipo}
                className="block rounded-2xl border border-slate-200 p-4 hover:bg-slate-50"
              >
                <p className="text-sm font-bold text-slate-900">{relatorio.titulo}</p>
                <p className="mt-1 text-xs text-slate-600">{relatorio.texto}</p>
                <p className="mt-2 text-xs font-semibold text-slate-800">Baixar CSV</p>
              </a>
            ))}
          </div>
        </Cartao>
      ) : null}

      {!dados && carregando && !erro ? <p className="text-sm text-slate-500">Carregando análise...</p> : null}

      {aberto ? (
        <LeadDrawer
          chave={aberto}
          admins={admins}
          aoFechar={() => setAberto(null)}
          aoAlterar={() => {
            carregarLista();
            carregar();
          }}
        />
      ) : null}

      {novoAberto ? (
        <NovoLead
          aoFechar={() => setNovoAberto(false)}
          aoCriar={async () => {
            setNovoAberto(false);
            setAviso("Lead criado.");
            await Promise.all([carregar(), aba === "leads" ? carregarLista() : Promise.resolve()]);
          }}
          segmentos={opcoes?.segmentos ?? []}
        />
      ) : null}
    </AdminPagina>
  );
}

function NovoLead({ aoFechar, aoCriar, segmentos }: { aoFechar: () => void; aoCriar: () => void; segmentos: string[] }) {
  const [campos, setCampos] = useState({
    nome: "",
    email: "",
    telefone: "",
    empresa: "",
    cnpj: "",
    segmento: "",
    tipoNegocio: "",
    uf: "",
    cidade: "",
    fonte: "indicacao",
    campanha: "",
    observacao: "",
  });
  const [consentimento, setConsentimento] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const mudar = (chave: keyof typeof campos, valor: string) => setCampos((atual) => ({ ...atual, [chave]: valor }));

  async function salvar() {
    setErro("");
    setSalvando(true);

    try {
      await api("/api/v1/admin/leads", {
        acao: "criar",
        nome: campos.nome,
        email: campos.email || null,
        telefone: campos.telefone || null,
        empresa: campos.empresa || null,
        cnpj: campos.cnpj || null,
        segmento: campos.segmento || null,
        tipoNegocio: campos.tipoNegocio || null,
        uf: campos.uf || null,
        cidade: campos.cidade || null,
        fonte: campos.fonte || "manual",
        campanha: campos.campanha || null,
        observacao: campos.observacao || null,
        consentimento,
      });

      aoCriar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao criar.");
      setSalvando(false);
    }
  }

  const entrada = "mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-slate-900">Novo lead manual</h2>
        <p className="mt-1 text-xs text-slate-600">Para contatos que ainda não criaram conta: indicações, conversas no Instagram ou WhatsApp, eventos.</p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="col-span-2 block text-xs font-semibold text-slate-700">
            Nome
            <input value={campos.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={120} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            WhatsApp
            <input value={campos.telefone} onChange={(e) => mudar("telefone", e.target.value)} placeholder="(11) 90000-0000" className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            E-mail
            <input value={campos.email} onChange={(e) => mudar("email", e.target.value)} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Empresa
            <input value={campos.empresa} onChange={(e) => mudar("empresa", e.target.value)} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            CNPJ
            <input value={campos.cnpj} onChange={(e) => mudar("cnpj", e.target.value)} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Segmento
            <input list="segmentos-leads" value={campos.segmento} onChange={(e) => mudar("segmento", e.target.value)} className={entrada} />
            <datalist id="segmentos-leads">
              {segmentos.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Tipo de negócio
            <select value={campos.tipoNegocio} onChange={(e) => mudar("tipoNegocio", e.target.value)} className={entrada}>
              <option value="">Não informado</option>
              <option value="comercio">Comércio</option>
              <option value="servico">Serviço</option>
              <option value="ambos">Ambos</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Cidade
            <input value={campos.cidade} onChange={(e) => mudar("cidade", e.target.value)} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            UF
            <input value={campos.uf} onChange={(e) => mudar("uf", e.target.value.toUpperCase().slice(0, 2))} className={entrada} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Como chegou
            <select value={campos.fonte} onChange={(e) => mudar("fonte", e.target.value)} className={entrada}>
              {["indicacao", "instagram", "facebook", "google", "youtube", "tiktok", "whatsapp", "evento", "outro"].map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Campanha
            <input value={campos.campanha} onChange={(e) => mudar("campanha", e.target.value)} className={entrada} />
          </label>
          <label className="col-span-2 block text-xs font-semibold text-slate-700">
            Observação
            <textarea value={campos.observacao} onChange={(e) => mudar("observacao", e.target.value)} rows={2} maxLength={500} className={entrada} />
          </label>
        </div>

        <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
          <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} className="mt-0.5 h-4 w-4" />
          Esta pessoa autorizou o contato comercial (LGPD).
        </label>

        {erro ? <p className="mt-3 text-xs font-medium text-rose-700">{erro}</p> : null}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={aoFechar} className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">
            Cancelar
          </button>
          <button
            type="button"
            onClick={salvar}
            disabled={salvando || campos.nome.trim().length < 2 || (!campos.email.trim() && !campos.telefone.trim()) || !consentimento}
            className="flex-1 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
          >
            {salvando ? "Salvando..." : "Criar lead"}
          </button>
        </div>
      </div>
    </div>
  );
}
