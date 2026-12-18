"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao } from "../AdminPagina";
import { api, dataHoraBr } from "../adminApi";

type Linha = {
  quando: string;
  origem: string;
  acao: string;
  tenant_id: string | null;
  loja: string | null;
  usuario: string | null;
  detalhes: Record<string, unknown> | null;
};

const rotulos: Record<string, string> = {
  acesso_painel: "Entrou no painel",
  suporte_iniciar: "Entrou como cliente",
  suporte_encerrar: "Saiu do modo suporte",
  estender_trial: "Estendeu o teste",
  isentar: "Isentou de cobrança",
  inativar_loja: "Inativou a loja",
  reativar_loja: "Reativou a loja",
  zerar_dados: "Zerou os dados",
  alterar_plano: "Alterou o plano",
  aplicar_desconto: "Aplicou desconto",
  remover_desconto: "Removeu desconto",
  desconto_expirado: "Desconto expirou",
  enviar_lembrete: "Enviou lembrete de cobrança",
  exportar_dados: "Exportou os dados",
  criar_cupom: "Criou cupom",
  ativar_cupom: "Ativou cupom",
  desativar_cupom: "Desativou cupom",
  criar_aviso: "Criou aviso",
  criar_flag: "Criou flag",
  excluir_flag: "Excluiu flag",
  flag_loja: "Alterou flag da loja",
  editar_plano: "Editou plano",
  gasto_marketing: "Lançou gasto de marketing",
  reprocessar_evento: "Reprocessou evento de cobrança",
  descartar_evento: "Descartou evento de cobrança",
};

export default function PaginaAuditoria() {
  const [origem, setOrigem] = useState<"plataforma" | "lojas">("plataforma");
  const [acao, setAcao] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");

    try {
      const consulta = new URLSearchParams({ origem });

      if (acao.trim()) consulta.set("acao", acao.trim());

      const corpo = await api<{ linhas: Linha[] }>("/api/v1/admin/auditoria?" + consulta.toString());

      setLinhas(corpo.linhas);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    } finally {
      setCarregando(false);
    }
  }, [origem, acao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <AdminPagina
      titulo="Auditoria"
      subtitulo="Ações da plataforma (painel, suporte, cobrança) e ações críticas dentro das lojas."
    >
      <Cartao>
        <div className="flex flex-wrap items-center gap-2">
          {(["plataforma", "lojas"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setOrigem(item)}
              className={
                "rounded-full px-3 py-1.5 text-xs font-semibold " +
                (origem === item ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")
              }
            >
              {item === "plataforma" ? "Plataforma" : "Dentro das lojas"}
            </button>
          ))}

          <input
            value={acao}
            onChange={(evento) => setAcao(evento.target.value)}
            placeholder="Filtrar por ação (ex.: cancel, suporte)"
            className="ml-auto w-64 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="mt-3">
          <Aviso texto={erro} erro />
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Quando</th>
                <th className="py-2 pr-3">Ação</th>
                <th className="py-2 pr-3">Loja</th>
                <th className="py-2 pr-3">Quem</th>
                <th className="py-2">Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha, indice) => (
                <tr key={indice} className="border-b border-slate-100 align-top last:border-0">
                  <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">{dataHoraBr(linha.quando)}</td>
                  <td className="py-2 pr-3 text-slate-900">
                    {rotulos[linha.acao] ?? linha.acao}
                    {rotulos[linha.acao] ? <p className="font-mono text-[10px] text-slate-400">{linha.acao}</p> : null}
                  </td>
                  <td className="py-2 pr-3 text-xs text-slate-700">{linha.loja ?? "—"}</td>
                  <td className="py-2 pr-3 text-xs text-slate-700">{linha.usuario ?? "sistema"}</td>
                  <td className="max-w-xs py-2 text-[11px] text-slate-500">
                    <code className="break-all">
                      {linha.detalhes && Object.keys(linha.detalhes).length > 0
                        ? JSON.stringify(linha.detalhes).slice(0, 240)
                        : ""}
                    </code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {carregando ? <p className="py-6 text-center text-sm text-slate-500">Carregando...</p> : null}
          {!carregando && linhas.length === 0 && !erro ? (
            <p className="py-6 text-center text-sm text-slate-500">Nenhum registro.</p>
          ) : null}
        </div>
      </Cartao>
    </AdminPagina>
  );
}
