"use client";

import { useEffect, useState } from "react";

type Dados = {
  cliente: string;
  loja: string;
  profissional: string;
  professionalId: string;
  servicos: string[];
  serviceIds: string[];
  slug: string;
  inicio: string;
  status: string;
  total: number;
  janelaCancelamento: number;
};

const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-purple-500";
const STATUS: Record<string, string> = {
  pending: "Aguardando confirmação",
  confirmed: "Confirmado",
  checked_in: "Aguardando atendimento",
  in_service: "Em atendimento",
  completed: "Concluído",
  canceled: "Cancelado",
  no_show: "Faltou",
};

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" });

const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export default function GerenciarAgendamento({ token, dados }: { token: string; dados: Dados }) {
  const [atual, setAtual] = useState(dados);
  const [modo, setModo] = useState<"ver" | "remarcar">("ver");
  const [data, setData] = useState(hoje());
  const [horarios, setHorarios] = useState<string[] | null>(null);
  const [hora, setHora] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (modo !== "remarcar" || !data || !atual.professionalId || atual.serviceIds.length === 0) return;

    let cancelado = false;
    setHorarios(null);

    fetch(`/api/public/agenda/${atual.slug}/availability?date=${data}&professionalId=${atual.professionalId}&serviceIds=${atual.serviceIds.join(",")}`)
      .then((resposta) => resposta.json())
      .then((corpo) => {
        if (!cancelado) setHorarios((corpo?.horarios ?? []) as string[]);
      })
      .catch(() => {
        if (!cancelado) setHorarios([]);
      });

    return () => {
      cancelado = true;
    };
  }, [modo, data, atual.professionalId, atual.slug, atual.serviceIds.join(",")]);

  async function cancelar() {
    if (!window.confirm("Cancelar este agendamento?")) return;

    setOcupado(true);
    setErro("");

    try {
      const resposta = await fetch(`/api/public/agenda/manage/${token}/cancel`, { method: "POST" });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível cancelar.");
        return;
      }

      setAtual({ ...atual, status: "canceled" });
      setMensagem("Agendamento cancelado.");
    } finally {
      setOcupado(false);
    }
  }

  async function remarcar() {
    if (!hora) {
      setErro("Escolha o novo horário.");
      return;
    }

    setOcupado(true);
    setErro("");

    try {
      const resposta = await fetch(`/api/public/agenda/manage/${token}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: data, time: hora }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível remarcar.");
        return;
      }

      setMensagem("Agendamento remarcado. Você receberá a confirmação.");
      setModo("ver");
      setAtual({ ...atual, inicio: corpo.inicio });
    } finally {
      setOcupado(false);
    }
  }

  const podeMexer = !["canceled", "completed", "no_show"].includes(atual.status);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">{atual.loja}</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Meu agendamento</h1>

          <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">{atual.servicos.join(" + ")}</p>
            <p className="mt-1">{atual.profissional}</p>
            <p className="mt-1 capitalize">{quando(atual.inicio)}</p>
            <p className="mt-2 inline-block rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800">
              {STATUS[atual.status] ?? atual.status}
            </p>
          </div>

          {erro ? <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">{erro}</p> : null}
          {mensagem ? <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700">{mensagem}</p> : null}

          {podeMexer && modo === "ver" ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => setModo("remarcar")} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">
                Remarcar
              </button>
              <button type="button" disabled={ocupado} onClick={cancelar} className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
                Cancelar
              </button>
            </div>
          ) : null}

          <p className="mt-3 text-xs text-slate-500">
            Remarcar ou cancelar online é permitido até {atual.janelaCancelamento} horas antes do atendimento.
          </p>
        </div>

        {podeMexer && modo === "remarcar" ? (
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Escolha o novo horário</h2>
            <input type="date" min={hoje()} value={data} onChange={(evento) => { setData(evento.target.value); setHora(""); }} className={campo + " mt-3 max-w-xs"} />

            <div className="mt-3">
              {horarios === null ? (
                <p className="text-sm text-slate-500">Conferindo horários…</p>
              ) : horarios.length === 0 ? (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Nenhum horário livre neste dia.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {horarios.map((horario) => (
                    <button key={horario} type="button" onClick={() => setHora(horario)} className={"rounded-xl px-4 py-2 text-sm font-semibold " + (hora === horario ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")}>
                      {horario}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex gap-2">
              <button type="button" disabled={ocupado || !hora} onClick={remarcar} className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
                {ocupado ? "Salvando…" : "Confirmar novo horário"}
              </button>
              <button type="button" onClick={() => setModo("ver")} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                Voltar
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
