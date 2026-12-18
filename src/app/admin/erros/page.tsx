"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao, Indicador } from "../AdminPagina";
import { api, brl, dataHoraBr } from "../adminApi";

type Evento = {
  id: string;
  evento: string;
  pagamento: string | null;
  valor: number | null;
  recebido_em: string;
  processado_em: string | null;
  erro: string | null;
  erro_em: string | null;
  tentativas: number;
  estado: "pendente" | "ignorado" | "ok";
};

type Resumo = { recebidos_24h: number; pendentes: number; ignorados: number; ultimo_recebido: string | null };

const estadoRotulo: Record<Evento["estado"], { texto: string; classe: string }> = {
  pendente: { texto: "Falhou", classe: "bg-rose-100 text-rose-800" },
  ignorado: { texto: "Ignorado", classe: "bg-amber-100 text-amber-800" },
  ok: { texto: "Processado", classe: "bg-emerald-100 text-emerald-800" },
};

export default function PaginaErros() {
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [todos, setTodos] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const corpo = await api<{ eventos: Evento[]; resumo: Resumo }>("/api/v1/admin/erros" + (todos ? "?todos=1" : ""));

      setEventos(corpo.eventos);
      setResumo(corpo.resumo);
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, [todos]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function agir(evento: Evento, acao: "reprocessar" | "descartar") {
    setOcupado(evento.id);
    setAviso("");

    try {
      await api("/api/v1/admin/erros", { id: evento.id, acao });
      setAviso(acao === "reprocessar" ? "Evento reprocessado." : "Evento descartado.");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha na ação.");
      await carregar();
    } finally {
      setOcupado(null);
    }
  }

  return (
    <AdminPagina
      titulo="Erros de integração"
      subtitulo="Eventos de pagamento recebidos do Asaas que falharam ou não acharam a loja."
    >
      {resumo ? (
        <section className="grid gap-3 sm:grid-cols-4">
          <Indicador titulo="Recebidos em 24h" valor={String(resumo.recebidos_24h)} />
          <Indicador titulo="Falharam" valor={String(resumo.pendentes)} detalhe="aguardando novo processamento" />
          <Indicador titulo="Ignorados" valor={String(resumo.ignorados)} detalhe="sem loja correspondente" />
          <Indicador titulo="Último evento" valor={dataHoraBr(resumo.ultimo_recebido)} />
        </section>
      ) : null}

      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={todos}
              onChange={(evento) => setTodos(evento.target.checked)}
              className="h-4 w-4 accent-purple-600"
            />
            Mostrar também os eventos processados
          </label>
        </div>

        <div className="mt-3 space-y-2">
          <Aviso texto={erro} erro />
          <Aviso texto={aviso} />
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Recebido</th>
                <th className="py-2 pr-3">Evento</th>
                <th className="py-2 pr-3 text-right">Valor</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 pr-3">Motivo</th>
                <th className="py-2">Ações</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((evento) => {
                const selo = estadoRotulo[evento.estado];

                return (
                  <tr key={evento.id} className="border-b border-slate-100 align-top last:border-0">
                    <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">{dataHoraBr(evento.recebido_em)}</td>
                    <td className="py-2 pr-3 text-xs text-slate-800">
                      <p className="font-mono">{evento.evento}</p>
                      <p className="font-mono text-[10px] text-slate-400">{evento.pagamento ?? evento.id}</p>
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-900">{evento.valor === null ? "—" : brl(evento.valor)}</td>
                    <td className="py-2 pr-3">
                      <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + selo.classe}>{selo.texto}</span>
                      {evento.tentativas > 0 ? (
                        <p className="mt-1 text-[10px] text-slate-500">{evento.tentativas} tentativa(s)</p>
                      ) : null}
                    </td>
                    <td className="max-w-xs py-2 pr-3 text-xs text-slate-600">{evento.erro ?? "—"}</td>
                    <td className="py-2">
                      {evento.estado !== "ok" ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => agir(evento, "reprocessar")}
                            disabled={ocupado === evento.id}
                            className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            {ocupado === evento.id ? "..." : "Reprocessar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => agir(evento, "descartar")}
                            disabled={ocupado === evento.id}
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50"
                          >
                            Descartar
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {eventos.length === 0 && !erro ? (
            <p className="py-6 text-center text-sm text-slate-500">Nenhum evento com problema.</p>
          ) : null}
        </div>
      </Cartao>
    </AdminPagina>
  );
}
