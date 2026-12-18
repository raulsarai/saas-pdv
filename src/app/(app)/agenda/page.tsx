"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CampoNumero from "../../components/CampoNumero";
import { classeInput } from "../../lib/dominio";
import { confirmar } from "../../lib/dialogo";
import { moeda } from "../../lib/relatorios";
import { useAgendaTermos } from "../../lib/useAgendaTermos";

type Status = "pending" | "confirmed" | "checked_in" | "in_service" | "completed" | "canceled" | "no_show";

type ServicoDoAgendamento = { id: string; serviceId: string; nome: string; duracao: number; preco: number };

type Agendamento = {
  id: string;
  cliente: string;
  telefone: string;
  professionalId: string;
  profissional: string;
  cor: string;
  inicio: string;
  fim: string;
  status: Status;
  origem: string;
  observacoes: string;
  total: number;
  sinal: number;
  sinalForma: string;
  motivoCancelamento: string | null;
  concluidoEm: string | null;
  criadoEm: string;
  servicos: ServicoDoAgendamento[];
};

type Resumo = {
  total: number;
  confirmados: number;
  pendentes: number;
  concluidos: number;
  faltas: number;
  cancelados: number;
  receitaPrevista: number;
};

type Profissional = { id: string; name: string; color: string; active: boolean; acceptsOnline: boolean };
type Servico = { id: string; name: string; durationMin: number; price: number; active: boolean };
type Espera = {
  id: string;
  cliente: string;
  telefone: string;
  servico: string;
  profissional: string;
  de: string;
  ate: string;
  observacoes: string;
};

const STATUS: Record<Status, { rotulo: string; cor: string; fundo: string }> = {
  pending: { rotulo: "Pendente", cor: "#a16207", fundo: "#fef3c7" },
  confirmed: { rotulo: "Confirmado", cor: "#6d28d9", fundo: "#ede9fe" },
  checked_in: { rotulo: "Aguardando", cor: "#0e7490", fundo: "#cffafe" },
  in_service: { rotulo: "Em atendimento", cor: "#1d4ed8", fundo: "#dbeafe" },
  completed: { rotulo: "Concluído", cor: "#047857", fundo: "#d1fae5" },
  canceled: { rotulo: "Cancelado", cor: "#be123c", fundo: "#ffe4e6" },
  no_show: { rotulo: "Faltou", cor: "#b45309", fundo: "#ffedd5" },
};

const PROXIMOS: Record<Status, { status: Status; rotulo: string; perigo?: boolean }[]> = {
  pending: [
    { status: "confirmed", rotulo: "Confirmar" },
    { status: "canceled", rotulo: "Cancelar", perigo: true },
  ],
  confirmed: [
    { status: "checked_in", rotulo: "Check-in" },
    { status: "in_service", rotulo: "Iniciar" },
    { status: "no_show", rotulo: "Faltou", perigo: true },
    { status: "canceled", rotulo: "Cancelar", perigo: true },
  ],
  checked_in: [
    { status: "in_service", rotulo: "Iniciar" },
    { status: "no_show", rotulo: "Faltou", perigo: true },
    { status: "canceled", rotulo: "Cancelar", perigo: true },
  ],
  in_service: [
    { status: "completed", rotulo: "Concluir" },
    { status: "canceled", rotulo: "Cancelar", perigo: true },
  ],
  completed: [],
  canceled: [],
  no_show: [],
};

const FUSO = "America/Sao_Paulo";
const secao = "min-w-0 rounded-3xl bg-white p-5 shadow-sm";
type FormAgendamento = {
  professionalId: string;
  date: string;
  time: string;
  serviceIds: string[];
  cliente: string;
  telefone: string;
  observacoes: string;
};

const vazio: FormAgendamento = {
  professionalId: "",
  date: "",
  time: "",
  serviceIds: [],
  cliente: "",
  telefone: "",
  observacoes: "",
};

function isoLocal(instante: Date | string) {
  return new Date(instante).toLocaleDateString("en-CA", { timeZone: FUSO });
}

function horaLocal(instante: Date | string) {
  return new Date(instante).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit", hour12: false });
}

function minutosLocais(instante: Date | string) {
  const [hora, minuto] = horaLocal(instante).split(":");
  return Number(hora) * 60 + Number(minuto);
}

function somarDias(iso: string, dias: number) {
  const data = new Date(iso + "T12:00:00-03:00");
  data.setDate(data.getDate() + dias);
  return isoLocal(data);
}

function inicioDaSemana(iso: string) {
  const data = new Date(iso + "T12:00:00-03:00");
  const dia = data.getDay();
  const recuo = dia === 0 ? 6 : dia - 1;
  return somarDias(iso, -recuo);
}

function diaDaSemana(iso: string) {
  return ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"][new Date(iso + "T12:00:00-03:00").getDay()];
}

function dataCurta(iso: string) {
  return iso.slice(8, 10) + "/" + iso.slice(5, 7);
}

function formatarDataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
}

const duracaoTexto = (minutos: number) => {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
};

export default function AgendaPage() {
  const termos = useAgendaTermos();
  const [dia, setDia] = useState(() => isoLocal(new Date()));
  const [visao, setVisao] = useState<"dia" | "semana">("dia");
  const [dados, setDados] = useState<{ agendamentos: Agendamento[]; resumo: Resumo } | null>(null);
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [restritoId, setRestritoId] = useState<string | null>(null);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [espera, setEspera] = useState<Espera[]>([]);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [detalhe, setDetalhe] = useState<Agendamento | null>(null);
  const [form, setForm] = useState<FormAgendamento | null>(null);
  const [horarios, setHorarios] = useState<string[] | null>(null);
  const [fatura, setFatura] = useState<{ metodo: string; desconto: number } | null>(null);
  const [esperaForm, setEsperaForm] = useState<{ cliente: string; telefone: string; de: string; ate: string; observacoes: string; professionalId: string; serviceId: string } | null>(null);

  const de = visao === "dia" ? dia : inicioDaSemana(dia);
  const ate = visao === "dia" ? dia : somarDias(de, 6);

  const carregar = useCallback(() => {
    setCarregando(true);

    Promise.all([
      fetch(`/api/v1/agenda/appointments?from=${de}&to=${ate}`, { cache: "no-store" }),
      fetch("/api/v1/agenda/professionals", { cache: "no-store" }),
      fetch("/api/v1/agenda/services", { cache: "no-store" }),
      fetch("/api/v1/agenda/waitlist", { cache: "no-store" }),
    ])
      .then(async ([respostaAgenda, respostaProf, respostaServ, respostaEspera]) => {
        const corpoAgenda = await respostaAgenda.json().catch(() => null);

        if (!respostaAgenda.ok) throw new Error(corpoAgenda?.message ?? "Não foi possível carregar a agenda.");

        setDados({ agendamentos: corpoAgenda.agendamentos as Agendamento[], resumo: corpoAgenda.resumo as Resumo });

        const corpoProf = await respostaProf.json().catch(() => null);
        const corpoServ = await respostaServ.json().catch(() => null);
        const corpoEspera = await respostaEspera.json().catch(() => null);

        const restrito = (corpoProf?.restritoAoProfissionalId as string | null) ?? null;
        setRestritoId(restrito);
        if (restrito) {
          setFiltro(restrito);
        }

        setProfissionais(((corpoProf?.profissionais ?? []) as Profissional[]).filter((item) => item.active));
        setServicos(((corpoServ?.servicos ?? []) as Servico[]).filter((item) => item.active));
        setEspera((corpoEspera?.espera ?? []) as Espera[]);
        setErro("");
      })
      .catch((falha) => setErro(falha instanceof Error ? falha.message : "Falha ao carregar."))
      .finally(() => setCarregando(false));
  }, [de, ate]);

  useEffect(carregar, [carregar, versao]);

  useEffect(() => {
    if (!form || !form.professionalId || form.serviceIds.length === 0 || !form.date) {
      setHorarios(null);
      return;
    }

    let cancelado = false;
    setHorarios(null);

    fetch(`/api/v1/agenda/availability?date=${form.date}&professionalId=${form.professionalId}&serviceIds=${form.serviceIds.join(",")}`, { cache: "no-store" })
      .then((resposta) => resposta.json())
      .then((corpo) => {
        if (cancelado) return;

        setHorarios((corpo?.horarios ?? []) as string[]);

        if (corpo?.motivo === 'sem_grade') {
          setErro("Este profissional não tem horário cadastrado para este dia da semana. Ajuste a grade de trabalho para liberar horários.");
        } else if (corpo?.motivo === 'fora_janela') {
          setErro("Esta data está fora da janela de agendamento configurada.");
        } else {
          setErro("");
        }
      })
      .catch(() => {
        if (!cancelado) setHorarios([]);
      });

    return () => {
      cancelado = true;
    };
  }, [form?.professionalId, form?.serviceIds.join(","), form?.date]);

  const filtrados = useMemo(
    () => (dados?.agendamentos ?? []).filter((item) => !filtro || item.professionalId === filtro),
    [dados, filtro],
  );

  const ativos = filtrados.filter((item) => !["canceled", "no_show"].includes(item.status));
  const receita = ativos.reduce((soma, item) => soma + item.total, 0);

  const profissionaisVisiveis = filtro ? profissionais.filter((item) => item.id === filtro) : profissionais;

  const abertura = Math.min(
    8 * 60,
    ...ativos.map((item) => minutosLocais(item.inicio)).filter((minuto) => Number.isFinite(minuto)),
  );
  const fechamento = Math.max(
    20 * 60,
    ...ativos.map((item) => minutosLocais(item.fim)).filter((minuto) => Number.isFinite(minuto)),
  );
  const inicioGrade = Math.floor(abertura / 60) * 60;
  const fimGrade = Math.ceil(fechamento / 60) * 60;
  const alturaHora = 64;

  function abrirNovo(professionalId = "", date = dia, time = "") {
    setErro("");
    setForm({ ...vazio, professionalId: restritoId ?? professionalId, date, time });
  }

  async function acao(caminho: string, metodo: "POST" | "PUT" | "DELETE", corpo?: unknown) {
    setErro("");
    setOcupado(true);

    try {
      const resposta = await fetch(`/api/v1/agenda/${caminho}`, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const resultado = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(resultado?.message ?? "Não foi possível concluir a operação.");
        return null;
      }

      setVersao((atual) => atual + 1);
      return resultado;
    } catch {
      setErro("Não foi possível concluir a operação.");
      return null;
    } finally {
      setOcupado(false);
    }
  }

  async function salvarAgendamento() {
    if (!form) return;

    const professionalId = restritoId ?? form.professionalId;

    if (!form.cliente.trim() || !professionalId || form.serviceIds.length === 0 || !form.date) {
      setErro("Informe o cliente, o profissional, pelo menos um serviço e a data.");
      return;
    }

    if (!form.time) {
      setErro("Escolha um horário.");
      return;
    }

    const resultado = await acao("appointments", "POST", {
      customerName: form.cliente.trim(),
      customerPhone: form.telefone,
      professionalId,
      serviceIds: form.serviceIds,
      date: form.date,
      time: form.time,
      notes: form.observacoes,
    });

    if (resultado) {
      setForm(null);
      setDia(form.date);
    }
  }

  async function mudarStatus(item: Agendamento, status: Status) {
    let motivo = "";

    if (status === "canceled" || status === "no_show") {
      const resposta = window.prompt(status === "canceled" ? "Motivo do cancelamento:" : "Motivo da falta:");

      if (resposta === null) return;
      if (resposta.trim().length < 3) {
        setErro("Descreva o motivo com pelo menos 3 letras.");
        return;
      }

      motivo = resposta.trim();
    } else if (!(await confirmar(`Marcar como ${STATUS[status].rotulo}?`))) {
      return;
    }

    const ok = await acao("appointments/status", "PUT", { id: item.id, status, reason: motivo });

    if (ok) {
      setDetalhe(null);
    }
  }

  async function faturar(item: Agendamento) {
    if (!fatura) return;

    const total = Math.max(0, item.total - fatura.desconto);

    if (total <= 0) {
      setErro("O valor a receber precisa ser maior que zero.");
      return;
    }

    setErro("");
    setOcupado(true);

    try {
      const resposta = await fetch("/api/v1/agenda/appointments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: item.id,
          discount: fatura.desconto,
          payments: [{ method: fatura.metodo, amount: total }],
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível faturar o atendimento.");
        return;
      }

      setMensagem(
        `Atendimento faturado: venda ${corpo.receipt_number} no valor de ${moeda(Number(corpo.total))}. Comissão gerada: ${moeda(Number(corpo.commission_total))}.`,
      );
      setFatura(null);
      setDetalhe(null);
      setVersao((atual) => atual + 1);
    } catch {
      setErro("Não foi possível faturar o atendimento.");
    } finally {
      setOcupado(false);
    }
  }

  async function remarcar(item: Agendamento) {
    const data = window.prompt("Nova data (AAAA-MM-DD):", isoLocal(item.inicio));

    if (!data) return;

    const hora = window.prompt("Novo horário (HH:MM):", horaLocal(item.inicio));

    if (!hora) return;

    const ok = await acao("appointments", "PUT", {
      id: item.id,
      date: data.trim(),
      time: hora.trim(),
      professionalId: restritoId ?? item.professionalId,
    });

    if (ok) setDetalhe(null);
  }

  async function incluirEspera() {
    if (!esperaForm) return;

    if (!esperaForm.cliente.trim() || !esperaForm.de || !esperaForm.ate) {
      setErro("Informe o nome e o período desejado.");
      return;
    }

    const ok = await acao("waitlist", "PUT", {
      customerName: esperaForm.cliente.trim(),
      customerPhone: esperaForm.telefone,
      serviceId: esperaForm.serviceId || null,
      professionalId: restritoId ?? (esperaForm.professionalId || null),
      desiredFrom: esperaForm.de,
      desiredTo: esperaForm.ate,
      notes: esperaForm.observacoes,
    });

    if (ok) setEsperaForm(null);
  }

  return (
    <div className="space-y-5">
      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
      {mensagem ? <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensagem}</p> : null}

      <section className={secao}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setDia(somarDias(dia, visao === "dia" ? -1 : -7))} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200" aria-label="Anterior">
            ‹
          </button>
          <button type="button" onClick={() => setDia(isoLocal(new Date()))} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">
            Hoje
          </button>
          <button type="button" onClick={() => setDia(somarDias(dia, visao === "dia" ? 1 : 7))} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200" aria-label="Próximo">
            ›
          </button>
          <input type="date" value={dia} onChange={(evento) => evento.target.value && setDia(evento.target.value)} className={classeInput + " w-44!"} aria-label="Data" />

          <div className="flex rounded-xl bg-slate-100 p-1">
            {(["dia", "semana"] as const).map((opcao) => (
              <button key={opcao} type="button" onClick={() => setVisao(opcao)} className={"rounded-lg px-3 py-1.5 text-sm font-semibold capitalize " + (visao === opcao ? "bg-white text-purple-700 shadow-sm" : "text-slate-600")}>
                {opcao}
              </button>
            ))}
          </div>

          {restritoId ? (
            <span className="rounded-xl bg-purple-50 px-3 py-2 text-sm font-semibold text-purple-700">
              Minha agenda{profissionais[0]?.name ? ` · ${profissionais[0].name}` : ""}
            </span>
          ) : (
            <select value={filtro} onChange={(evento) => setFiltro(evento.target.value)} className={classeInput + " w-52!"}>
              <option value="">Todos os profissionais</option>
              {profissionais.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}

          <span className="text-sm font-semibold text-slate-700">
            {visao === "dia" ? `${diaDaSemana(dia)}, ${dataCurta(dia)}` : `${dataCurta(de)} a ${dataCurta(ate)}`}
          </span>

          <button type="button" onClick={() => abrirNovo()} className="ml-auto rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">
            Novo agendamento
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Agendados", String(dados?.resumo.total ?? 0)],
            ["Confirmados", String(dados?.resumo.pendentes ?? 0) + " pendente(s)"],
            ["Concluídos", String(dados?.resumo.concluidos ?? 0)],
            ["Faltas", String(dados?.resumo.faltas ?? 0)],
            ["Cancelados", String(dados?.resumo.cancelados ?? 0)],
            ["Receita prevista", moeda(receita)],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-2xl bg-slate-50 px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{rotulo}</p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900">{valor}</p>
            </div>
          ))}
        </div>
      </section>

      {carregando && !dados ? (
        <p className="text-sm text-slate-500">Carregando a agenda…</p>
      ) : visao === "dia" ? (
        <section className={secao}>
          {profissionaisVisiveis.length === 0 ? (
            <p className="text-sm text-slate-500">Cadastre {termos.profissionais.toLowerCase()} para ver a agenda do dia.</p>
          ) : (
            <div className="overflow-x-auto">
              <div className="flex min-w-[640px] gap-2">
                <div className="w-14 shrink-0" />
                {profissionaisVisiveis.map((profissional) => (
                  <div key={profissional.id} className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center gap-2 rounded-xl px-2 py-1.5" style={{ backgroundColor: profissional.color + "18" }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: profissional.color }} />
                      <span className="truncate text-sm font-bold text-slate-800">{profissional.name}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex min-w-[640px] gap-2">
                <div className="w-14 shrink-0">
                  {Array.from({ length: (fimGrade - inicioGrade) / 60 }, (_, indice) => (
                    <div key={indice} style={{ height: alturaHora }} className="relative">
                      <span className="absolute -top-2 right-1 text-[11px] font-medium text-slate-400">
                        {String((inicioGrade / 60 + indice) % 24).padStart(2, "0")}:00
                      </span>
                    </div>
                  ))}
                </div>

                {profissionaisVisiveis.map((profissional) => {
                  const doDia = filtrados.filter((item) => item.professionalId === profissional.id);

                  return (
                    <div key={profissional.id} className="relative min-w-0 flex-1 rounded-xl bg-slate-50" style={{ height: ((fimGrade - inicioGrade) / 60) * alturaHora }}>
                      {Array.from({ length: (fimGrade - inicioGrade) / 60 }, (_, indice) => (
                        <button
                          key={indice}
                          type="button"
                          onClick={() => abrirNovo(profissional.id, dia, `${String((inicioGrade / 60 + indice) % 24).padStart(2, "0")}:00`)}
                          className="absolute inset-x-0 border-t border-slate-200/70 hover:bg-purple-50/60"
                          style={{ top: indice * alturaHora, height: alturaHora }}
                          aria-label={`Novo agendamento às ${String((inicioGrade / 60 + indice) % 24).padStart(2, "0")}:00`}
                        />
                      ))}

                      {doDia.map((item) => {
                        const topo = ((minutosLocais(item.inicio) - inicioGrade) / 60) * alturaHora;
                        const altura = Math.max(26, ((minutosLocais(item.fim) - minutosLocais(item.inicio)) / 60) * alturaHora - 3);
                        const apagado = item.status === "canceled" || item.status === "no_show";

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setDetalhe(item)}
                            className={"absolute inset-x-1 overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left shadow-sm transition hover:brightness-95 " + (apagado ? "opacity-60" : "")}
                            style={{
                              top: Math.max(0, topo),
                              height: altura,
                              backgroundColor: STATUS[item.status].fundo,
                              borderLeftColor: profissional.color,
                              color: STATUS[item.status].cor,
                            }}
                            title={`${horaLocal(item.inicio)} ${item.cliente} · ${item.servicos.map((servico) => servico.nome).join(", ")}`}
                          >
                            <span className="block truncate text-[11px] font-bold">
                              {horaLocal(item.inicio)} {item.cliente}
                            </span>
                            <span className="block truncate text-[10px] font-medium opacity-90">{item.servicos.map((servico) => servico.nome).join(" + ")}</span>
                            {altura > 48 ? <span className="block truncate text-[10px] opacity-80">{STATUS[item.status].rotulo}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className={secao}>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 7 }, (_, indice) => {
              const data = somarDias(de, indice);
              const doDia = filtrados.filter((item) => isoLocal(item.inicio) === data).sort((a, b) => a.inicio.localeCompare(b.inicio));

              return (
                <div key={data} className={"rounded-2xl border p-3 " + (data === isoLocal(new Date()) ? "border-purple-400 bg-purple-50/40" : "border-slate-200")}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase text-slate-500">{diaDaSemana(data).slice(0, 3)}</p>
                      <p className="text-lg font-bold text-slate-900">{dataCurta(data)}</p>
                    </div>
                    <button type="button" onClick={() => abrirNovo("", data)} className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-purple-700 shadow-sm hover:bg-purple-100">
                      +
                    </button>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    {doDia.length === 0 ? <p className="text-xs text-slate-400">Sem agendamentos</p> : null}
                    {doDia.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDetalhe(item)}
                        className={"block w-full rounded-lg border-l-4 px-2 py-1 text-left " + (item.status === "canceled" || item.status === "no_show" ? "opacity-60" : "")}
                        style={{ backgroundColor: STATUS[item.status].fundo, borderLeftColor: item.cor, color: STATUS[item.status].cor }}
                      >
                        <span className="block truncate text-[11px] font-bold">
                          {horaLocal(item.inicio)} · {item.cliente}
                        </span>
                        <span className="block truncate text-[10px] font-medium opacity-90">{item.profissional}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className={secao}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Lista de espera</h2>
            <p className="text-xs text-slate-500">Quem quer ser avisado quando abrir horário. O aviso automático entra na etapa da página pública.</p>
          </div>
          <button
            type="button"
            onClick={() => setEsperaForm({ cliente: "", telefone: "", de: dia, ate: somarDias(dia, 7), observacoes: "", professionalId: restritoId ?? "", serviceId: "" })}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Incluir na espera
          </button>
        </div>

        {espera.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Ninguém na lista de espera.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">{termos.cliente}</th>
                  <th className="py-2 pr-3">Contato</th>
                  <th className="py-2 pr-3">Serviço</th>
                  <th className="py-2 pr-3">{termos.profissional}</th>
                  <th className="py-2 pr-3">Período desejado</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {espera.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 text-slate-700">
                    <td className="py-2 pr-3 font-medium text-slate-900">{item.cliente}</td>
                    <td className="py-2 pr-3">{item.telefone || "—"}</td>
                    <td className="py-2 pr-3">{item.servico || "Qualquer"}</td>
                    <td className="py-2 pr-3">{item.profissional || "Qualquer"}</td>
                    <td className="py-2 pr-3">
                      {dataCurta(item.de)} a {dataCurta(item.ate)}
                    </td>
                    <td className="py-2 text-right">
                      <button type="button" onClick={() => acao(`waitlist?id=${item.id}`, "DELETE")} className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {form ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="mt-6 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Novo agendamento</h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                {termos.cliente} *
                <input value={form.cliente} onChange={(evento) => setForm({ ...form, cliente: evento.target.value })} className={classeInput} placeholder="Nome" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Telefone
                <input value={form.telefone} onChange={(evento) => setForm({ ...form, telefone: evento.target.value })} className={classeInput} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                {termos.profissional} *
                <select
                  value={restritoId ?? form.professionalId}
                  disabled={Boolean(restritoId)}
                  onChange={(evento) => setForm({ ...form, professionalId: evento.target.value })}
                  className={classeInput}
                >
                  {!restritoId ? <option value="">Escolha</option> : null}
                  {profissionais.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Serviços * (pode escolher mais de um)
                <div className="grid max-h-40 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                  {servicos.length === 0 ? <span className="text-xs text-slate-500">Cadastre serviços primeiro.</span> : null}
                  {servicos.map((servico) => (
                    <label key={servico.id} className="flex items-center gap-2 text-sm font-normal text-slate-800">
                      <input
                        type="checkbox"
                        checked={form.serviceIds.includes(servico.id)}
                        onChange={(evento) =>
                          setForm({
                            ...form,
                            serviceIds: evento.target.checked ? [...form.serviceIds, servico.id] : form.serviceIds.filter((id) => id !== servico.id),
                          })
                        }
                        className="h-4 w-4 accent-purple-600"
                      />
                      {servico.name}
                      <span className="text-xs text-slate-500">
                        {duracaoTexto(servico.durationMin)} · {moeda(servico.price)}
                      </span>
                    </label>
                  ))}
                </div>
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Data *
                <input type="date" value={form.date} onChange={(evento) => setForm({ ...form, date: evento.target.value, time: "" })} className={classeInput} />
              </label>
              <div className="grid gap-1 text-sm font-medium text-slate-700">
                Horário *
                {horarios === null ? (
                  <span className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-normal text-slate-500">
                    {form.professionalId && form.serviceIds.length > 0 ? "Conferindo horários…" : "Escolha o profissional e os serviços"}
                  </span>
                ) : horarios.length === 0 ? (
                  <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-normal text-amber-800">Nenhum horário livre neste dia.</span>
                ) : (
                  <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                    {horarios.map((horario) => (
                      <button
                        key={horario}
                        type="button"
                        onClick={() => setForm({ ...form, time: horario })}
                        className={"rounded-lg px-3 py-1.5 text-xs font-semibold " + (form.time === horario ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}
                      >
                        {horario}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Observações
                <textarea rows={2} value={form.observacoes} onChange={(evento) => setForm({ ...form, observacoes: evento.target.value })} className={classeInput} />
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" disabled={ocupado} onClick={salvarAgendamento} className="rounded-xl bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
                {ocupado ? "Salvando…" : "Agendar"}
              </button>
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {detalhe ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="mt-6 w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{detalhe.cliente}</h2>
                <p className="text-sm text-slate-500">
                  {dataCurta(isoLocal(detalhe.inicio))} · {horaLocal(detalhe.inicio)} às {horaLocal(detalhe.fim)} · {detalhe.profissional}
                </p>
              </div>
              <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ backgroundColor: STATUS[detalhe.status].fundo, color: STATUS[detalhe.status].cor }}>
                {STATUS[detalhe.status].rotulo}
              </span>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
              {detalhe.servicos.map((servico) => (
                <div key={servico.id} className="flex justify-between gap-3">
                  <span className="text-slate-700">
                    {servico.nome} <span className="text-xs text-slate-500">({duracaoTexto(servico.duracao)})</span>
                  </span>
                  <span className="font-semibold text-slate-900">{moeda(servico.preco)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                <span>Total</span>
                <span>{moeda(detalhe.total)}</span>
              </div>
              {detalhe.telefone ? <p className="text-xs text-slate-500">Telefone: {detalhe.telefone}</p> : null}
              {detalhe.observacoes ? <p className="text-xs text-slate-500">Observações: {detalhe.observacoes}</p> : null}
              <p className="text-xs text-slate-500">Criado em {formatarDataHora(detalhe.criadoEm)}</p>
              {detalhe.motivoCancelamento ? <p className="text-xs font-semibold text-rose-700">Motivo: {detalhe.motivoCancelamento}</p> : null}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {PROXIMOS[detalhe.status].map((proximo) => (
                <button
                  key={proximo.status}
                  type="button"
                  disabled={ocupado}
                  onClick={() => mudarStatus(detalhe, proximo.status)}
                  className={
                    "rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 " +
                    (proximo.perigo ? "bg-rose-50 text-rose-700 hover:bg-rose-100" : "bg-purple-600 text-white hover:bg-purple-700")
                  }
                >
                  {proximo.rotulo}
                </button>
              ))}
              {["confirmed", "checked_in", "in_service"].includes(detalhe.status) ? (
                <button
                  type="button"
                  onClick={() => {
                    setErro("");
                    setFatura({ metodo: "pix", desconto: 0 });
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Faturar atendimento
                </button>
              ) : null}
              {!["completed", "canceled"].includes(detalhe.status) ? (
                <button type="button" disabled={ocupado} onClick={() => remarcar(detalhe)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                  Remarcar
                </button>
              ) : null}
              <button type="button" onClick={() => setDetalhe(null)} className="ml-auto rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                Fechar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {fatura && detalhe ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="mt-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Faturar atendimento</h2>
            <p className="mt-1 text-sm text-slate-500">
              {detalhe.cliente} · {detalhe.profissional} · {detalhe.servicos.map((servico) => servico.nome).join(", ")}
            </p>

            <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Serviços</span>
                <span className="font-semibold text-slate-900">{moeda(detalhe.total)}</span>
              </div>
              <label className="flex items-center justify-between gap-3">
                <span className="text-slate-600">Desconto</span>
                <CampoNumero valor={fatura.desconto} aoAlterar={(valor) => setFatura({ ...fatura, desconto: Math.max(0, Math.min(detalhe.total, valor)) })} decimais={2} className={classeInput + " w-28! text-right"} />
              </label>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                <span>A receber</span>
                <span>{moeda(Math.max(0, detalhe.total - fatura.desconto))}</span>
              </div>
            </div>

            <p className="mt-4 text-sm font-medium text-slate-700">Forma de pagamento</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {([
                ["dinheiro", "Dinheiro"],
                ["pix", "Pix"],
                ["debito", "Débito"],
                ["credito", "Crédito"],
              ] as [string, string][]).map(([valor, rotulo]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setFatura({ ...fatura, metodo: valor })}
                  className={"rounded-xl px-4 py-2 text-sm font-semibold " + (fatura.metodo === valor ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}
                >
                  {rotulo}
                </button>
              ))}
            </div>

            <p className="mt-3 text-xs text-slate-500">O valor entra no caixa aberto, na forma escolhida, e o atendimento passa a concluído.</p>

            <div className="mt-5 flex gap-2">
              <button type="button" disabled={ocupado} onClick={() => faturar(detalhe)} className="rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {ocupado ? "Faturando…" : "Confirmar faturamento"}
              </button>
              <button type="button" onClick={() => setFatura(null)} className="rounded-xl border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {esperaForm ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4">
          <div className="mt-6 w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Incluir na lista de espera</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                {termos.cliente} *
                <input value={esperaForm.cliente} onChange={(evento) => setEsperaForm({ ...esperaForm, cliente: evento.target.value })} className={classeInput} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Telefone
                <input value={esperaForm.telefone} onChange={(evento) => setEsperaForm({ ...esperaForm, telefone: evento.target.value })} className={classeInput} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                {termos.profissional}
                <select
                  value={restritoId ?? esperaForm.professionalId}
                  disabled={Boolean(restritoId)}
                  onChange={(evento) => setEsperaForm({ ...esperaForm, professionalId: evento.target.value })}
                  className={classeInput}
                >
                  {!restritoId ? <option value="">Qualquer</option> : null}
                  {profissionais.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Serviço
                <select value={esperaForm.serviceId} onChange={(evento) => setEsperaForm({ ...esperaForm, serviceId: evento.target.value })} className={classeInput}>
                  <option value="">Qualquer</option>
                  {servicos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                De *
                <input type="date" value={esperaForm.de} onChange={(evento) => setEsperaForm({ ...esperaForm, de: evento.target.value })} className={classeInput} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Até *
                <input type="date" value={esperaForm.ate} onChange={(evento) => setEsperaForm({ ...esperaForm, ate: evento.target.value })} className={classeInput} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Observações
                <textarea rows={2} value={esperaForm.observacoes} onChange={(evento) => setEsperaForm({ ...esperaForm, observacoes: evento.target.value })} className={classeInput} />
              </label>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" disabled={ocupado} onClick={incluirEspera} className="rounded-xl bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
                Incluir
              </button>
              <button type="button" onClick={() => setEsperaForm(null)} className="rounded-xl border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
