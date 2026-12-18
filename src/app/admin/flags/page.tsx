"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao } from "../AdminPagina";
import { api, dataBr } from "../adminApi";

type Flag = { chave: string; nome: string; descricao: string | null; lojas_ativas: number; criada_em: string };

export default function PaginaFlags() {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [chave, setChave] = useState("");
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");

  const carregar = useCallback(async () => {
    try {
      const corpo = await api<{ flags: Flag[] }>("/api/v1/admin/flags");

      setFlags(corpo.flags);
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
      await api("/api/v1/admin/flags", { acao: "criar", chave, nome, descricao: descricao.trim() || null });
      setAviso("Flag criada. Ligue por loja no Raio-X.");
      setChave("");
      setNome("");
      setDescricao("");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao criar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(item: Flag) {
    setAviso("");

    try {
      await api("/api/v1/admin/flags", { acao: "excluir", chave: item.chave });
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao excluir.");
    }
  }

  return (
    <AdminPagina
      titulo="Flags de recursos"
      subtitulo="Libere um recurso novo para poucas lojas antes de abrir para todo mundo. Cada loja é ligada no Raio-X."
    >
      <Cartao titulo="Nova flag">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-slate-700">
            Chave (usada no código)
            <input
              value={chave}
              onChange={(evento) => setChave(evento.target.value.toLowerCase())}
              placeholder="catalogo.novo-layout"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Nome
            <input
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
              maxLength={80}
              placeholder="Novo layout do catálogo"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Descrição
            <input
              value={descricao}
              onChange={(evento) => setDescricao(evento.target.value)}
              maxLength={300}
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
          disabled={salvando || chave.trim().length < 3 || nome.trim().length < 2}
          className="mt-3 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
        >
          {salvando ? "Criando..." : "Criar flag"}
        </button>

        <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          No código: <span className="font-mono">const ligada = useFlag(&quot;chave&quot;)</span> na tela e{" "}
          <span className="font-mono">await flagAtiva(ctx.tenantId, &quot;chave&quot;)</span> no servidor. Uma flag só muda o
          comportamento de um recurso que o código já consulta.
        </p>
      </Cartao>

      <Cartao titulo="Flags criadas">
        <Aviso texto={erro} erro />

        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Chave</th>
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3 text-right">Lojas ligadas</th>
                <th className="py-2 pr-3">Criada</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {flags.map((item) => (
                <tr key={item.chave} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-3 font-mono text-xs text-slate-800">{item.chave}</td>
                  <td className="py-2 pr-3 text-slate-900">
                    {item.nome}
                    {item.descricao ? <p className="text-xs text-slate-500">{item.descricao}</p> : null}
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-slate-900">{item.lojas_ativas}</td>
                  <td className="py-2 pr-3 text-xs text-slate-600">{dataBr(item.criada_em)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => excluir(item)}
                      className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700"
                    >
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {flags.length === 0 && !erro ? <p className="py-4 text-center text-sm text-slate-500">Nenhuma flag.</p> : null}
        </div>
      </Cartao>
    </AdminPagina>
  );
}
