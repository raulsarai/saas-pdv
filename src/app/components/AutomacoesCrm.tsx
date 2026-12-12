"use client";

import { useEffect, useState } from "react";
import { brl, classeInput } from "../lib/dominio";
import {
  gerarFila,
  listarAutomacoes,
  listarFila,
  marcarEnvio,
  metricasCampanhas,
  salvarAutomacao,
} from "../lib/campanhas";
import type { Automacao, ItemFila } from "../lib/campanhas";

const tipos: { tipo: Automacao["tipo"]; titulo: string; ajuda: string }[] = [
  {
    tipo: "aniversario",
    titulo: "Aniversário",
    ajuda: "Envia no dia do aniversário do cliente.",
  },
  {
    tipo: "inativo",
    titulo: "Cliente inativo",
    ajuda: "Envia para quem não compra há um número de dias.",
  },
  {
    tipo: "primeira_compra",
    titulo: "Primeira compra",
    ajuda: "Envia para quem se cadastrou e ainda não comprou.",
  },
];

export default function AutomacoesCrm({ tenantId }: { tenantId: string }) {
  const [automacoes, setAutomacoes] = useState<Automacao[]>([]);
  const [fila, setFila] = useState<ItemFila[]>([]);
  const [metricas, setMetricas] = useState({ pendentes: 0, enviados: 0, receita: 0 });
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");

  async function recarregar() {
    if (!tenantId) return;

    const [lista, pendentes, resumo] = await Promise.all([
      listarAutomacoes(tenantId),
      listarFila(),
      metricasCampanhas(),
    ]);

    setAutomacoes(lista);
    setFila(pendentes);
    setMetricas(resumo);
  }

  useEffect(() => {
    recarregar().catch((falha) =>
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar automações."),
    );
  }, [tenantId]);

  function configurar(tipo: Automacao["tipo"]) {
    return (
      automacoes.find((item) => item.tipo === tipo) ?? {
        id: "",
        tipo,
        ativo: false,
        dias: tipo === "inativo" ? 90 : 1,
        mensagem: "",
      }
    );
  }

  function alterarLocal(tipo: Automacao["tipo"], parcial: Partial<Automacao>) {
    setAutomacoes((atual) => {
      const existe = atual.some((item) => item.tipo === tipo);
      const base = existe
        ? atual.map((item) => (item.tipo === tipo ? { ...item, ...parcial } : item))
        : [...atual, { ...configurar(tipo), ...parcial }];

      return base;
    });
  }

  async function salvar(tipo: Automacao["tipo"]) {
    const dados = configurar(tipo);
    setErro("");
    setAviso("");

    try {
      await salvarAutomacao(tenantId, tipo, {
        ativo: dados.ativo,
        dias: dados.dias,
        mensagem: dados.mensagem,
      });
      setAviso("Automação salva.");
      await recarregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar.");
    }
  }

  async function executarFila() {
    setErro("");
    setAviso("");

    try {
      const total = await gerarFila();

      setAviso(`${total} novo(s) envio(s) na fila.`);
      await recarregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao gerar a fila.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Pendentes</p>
          <p className="text-2xl font-bold text-slate-900">{metricas.pendentes}</p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Enviados</p>
          <p className="text-2xl font-bold text-slate-900">{metricas.enviados}</p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Receita em 7 dias</p>
          <p className="text-2xl font-bold text-slate-900">{brl.format(metricas.receita)}</p>
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Automações</h2>
          <button
            type="button"
            onClick={executarFila}
            className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
          >
            Gerar fila de hoje
          </button>
        </div>

        {erro ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{erro}</p>
        ) : null}
        {aviso ? (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>
        ) : null}

        <div className="mt-4 grid gap-4">
          {tipos.map(({ tipo, titulo, ajuda }) => {
            const dados = configurar(tipo);

            return (
              <div key={tipo} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{titulo}</p>
                    <p className="text-xs text-slate-500">{ajuda}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={dados.ativo}
                      onChange={(evento) => alterarLocal(tipo, { ativo: evento.target.checked })}
                      className="h-4 w-4"
                    />
                    Ativa
                  </label>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)_auto]">
                  <input
                    type="number"
                    min={1}
                    value={dados.dias}
                    onChange={(evento) =>
                      alterarLocal(tipo, { dias: Number(evento.target.value) || 1 })
                    }
                    className={classeInput}
                    title="Dias"
                  />
                  <input
                    value={dados.mensagem}
                    onChange={(evento) => alterarLocal(tipo, { mensagem: evento.target.value })}
                    className={classeInput}
                    placeholder="Mensagem enviada ao cliente"
                  />
                  <button
                    type="button"
                    onClick={() => salvar(tipo)}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Fila de envios</h2>

        <div className="mt-4 max-h-80 divide-y divide-slate-100 overflow-auto">
          {fila.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Nenhum envio pendente.</p>
          ) : (
            fila.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{item.mensagem}</p>
                  <p className="text-xs text-slate-500">
                    {item.tipo} · {new Date(item.scheduled_for).toLocaleDateString("pt-BR")}
                  </p>
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await marcarEnvio(item.id, "enviado");
                      await recarregar();
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Marcar enviado
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await marcarEnvio(item.id, "cancelado");
                      await recarregar();
                    }}
                    className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
