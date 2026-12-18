"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao } from "../AdminPagina";
import { api, dataHoraBr } from "../adminApi";

type Linha = {
  id: string;
  titulo: string;
  mensagem: string;
  tipo: "info" | "aviso" | "manutencao" | "novidade";
  alvo_plano: string | null;
  loja: string | null;
  link: string | null;
  inicio: string;
  fim: string | null;
  ativo: boolean;
  vigente: boolean;
};

const tipos = [
  { id: "info", nome: "Informação" },
  { id: "aviso", nome: "Alerta" },
  { id: "manutencao", nome: "Manutenção" },
  { id: "novidade", nome: "Novidade" },
] as const;

export default function PaginaAvisos() {
  const [avisos, setAvisos] = useState<Linha[]>([]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [tipo, setTipo] = useState<(typeof tipos)[number]["id"]>("info");
  const [plano, setPlano] = useState("");
  const [slug, setSlug] = useState("");
  const [link, setLink] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");

  const carregar = useCallback(async () => {
    try {
      const corpo = await api<{ avisos: Linha[] }>("/api/v1/admin/avisos");

      setAvisos(corpo.avisos);
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function criar() {
    setAviso("");
    setSalvando(true);

    try {
      await api("/api/v1/admin/avisos", {
        acao: "criar",
        titulo,
        mensagem,
        tipo,
        plano: plano || null,
        slug: slug.trim() || null,
        link: link.trim() || null,
        inicio: inicio || null,
        fim: fim || null,
      });

      setAviso("Aviso publicado.");
      setTitulo("");
      setMensagem("");
      setLink("");
      setSlug("");
      setFim("");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao criar.");
    } finally {
      setSalvando(false);
    }
  }

  async function agir(corpo: Record<string, unknown>) {
    setAviso("");

    try {
      await api("/api/v1/admin/avisos", corpo);
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha na ação.");
    }
  }

  return (
    <AdminPagina
      titulo="Avisos dentro do sistema"
      subtitulo="Faixas no topo para as lojas: manutenção programada, novidades e alertas. Cada pessoa pode dispensar o aviso."
    >
      <Cartao titulo="Novo aviso">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">
            Título
            <input
              value={titulo}
              onChange={(evento) => setTitulo(evento.target.value)}
              maxLength={120}
              placeholder="Manutenção programada"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Tipo
            <select
              value={tipo}
              onChange={(evento) => setTipo(evento.target.value as typeof tipo)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            >
              {tipos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
            Mensagem
            <textarea
              value={mensagem}
              onChange={(evento) => setMensagem(evento.target.value)}
              rows={2}
              maxLength={600}
              placeholder="Domingo, das 02h às 04h, o sistema ficará indisponível."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Para quem
            <select
              value={plano}
              onChange={(evento) => setPlano(evento.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            >
              <option value="">Todas as lojas</option>
              <option value="essencial">Plano Essencial</option>
              <option value="pro">Plano Pro</option>
              <option value="scale">Plano Scale</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Só para uma loja (endereço)
            <input
              value={slug}
              onChange={(evento) => setSlug(evento.target.value)}
              placeholder="vazio = todas"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Começa em
            <input
              type="datetime-local"
              value={inicio}
              onChange={(evento) => setInicio(evento.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Termina em
            <input
              type="datetime-local"
              value={fim}
              onChange={(evento) => setFim(evento.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
            Link (opcional)
            <input
              value={link}
              onChange={(evento) => setLink(evento.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
        </div>

        <div className="mt-3 space-y-2">
          <Aviso texto={aviso} />
        </div>

        <button
          type="button"
          onClick={criar}
          disabled={salvando || titulo.trim().length < 2 || mensagem.trim().length < 2}
          className="mt-3 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
        >
          {salvando ? "Publicando..." : "Publicar aviso"}
        </button>
      </Cartao>

      <Cartao titulo="Avisos criados">
        <Aviso texto={erro} erro />

        <ul className="mt-2 space-y-3">
          {avisos.map((item) => (
            <li key={item.id} className="rounded-2xl border border-slate-100 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {item.titulo}{" "}
                    <span
                      className={
                        "ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold " +
                        (item.vigente ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600")
                      }
                    >
                      {item.vigente ? "No ar" : item.ativo ? "Fora do período" : "Desativado"}
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{item.mensagem}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {tipos.find((t) => t.id === item.tipo)?.nome} · {item.alvo_plano ? "plano " + item.alvo_plano : "todos os planos"}
                    {item.loja ? " · só " + item.loja : ""} · {dataHoraBr(item.inicio)}
                    {item.fim ? " até " + dataHoraBr(item.fim) : " sem data final"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => agir({ acao: "alternar", id: item.id, ativo: !item.ativo })}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {item.ativo ? "Desativar" : "Ativar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => agir({ acao: "excluir", id: item.id })}
                    className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        {avisos.length === 0 && !erro ? <p className="py-4 text-center text-sm text-slate-500">Nenhum aviso.</p> : null}
      </Cartao>
    </AdminPagina>
  );
}
