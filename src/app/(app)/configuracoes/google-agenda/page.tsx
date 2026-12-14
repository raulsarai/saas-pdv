"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";

type Profissional = { id: string; name: string; tenant_id: string };
type Conexao = {
  id: string;
  tenant_id: string;
  professional_id: string;
  google_email: string;
  calendar_id: string;
  active: boolean;
  last_sync_at: string | null;
  last_error: string | null;
};

export default function GoogleAgendaPage() {
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [conexoes, setConexoes] = useState<Conexao[]>([]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async () => {
    const { data: lista } = await supabaseBrowser
      .from("professionals")
      .select("id, name, tenant_id")
      .order("nome");

    const { data: conexoesData, error } = await supabaseBrowser.rpc("list_calendar_connections");

    if (error) {
      setErro(`Não foi possível carregar as conexões: ${error.message}`);
      return;
    }

    setProfissionais((lista ?? []) as Profissional[]);
    setConexoes((conexoesData ?? []) as Conexao[]);
  }, []);

  useEffect(() => {
    carregar();

    const params = new URLSearchParams(window.location.search);
    if (params.get("ok")) setAviso("Agenda do Google conectada.");
    if (params.get("erro")) setErro(`Falha na conexão: ${params.get("erro")}`);
  }, [carregar]);

  async function desconectar(conexao: Conexao) {
    const { error } = await supabaseBrowser.rpc("delete_calendar_connection", {
      p_connection_id: conexao.id,
    });

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso("Conexão removida.");
    await carregar();
  }

  function conectar(profissional: Profissional) {
    window.location.href = `/api/integracao/google/conectar?profissional=${profissional.id}&loja=${profissional.tenant_id}`;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 text-slate-800">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Google Agenda</h1>
        <p className="text-sm text-slate-500">
          Conecte a agenda de cada profissional. Os atendimentos confirmados são criados
          automaticamente no calendário dele.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Profissionais</h2>

        {profissionais.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum profissional cadastrado.</p>
        ) : null}

        {profissionais.map((profissional) => {
          const conexao = conexoes.find((item) => item.professional_id === profissional.id);

          return (
            <div
              key={profissional.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm"
            >
              <div>
                <p className="font-medium text-slate-800">{profissional.name}</p>
                <p className="text-xs text-slate-500">
                  {conexao
                    ? `Conectado como ${conexao.google_email || "conta Google"}`
                    : "Sem integração"}
                </p>
                {conexao?.last_error ? (
                  <p className="text-xs text-red-600">{conexao.last_error}</p>
                ) : null}
              </div>

              {conexao ? (
                <button
                  onClick={() => desconectar(conexao)}
                  className="rounded-xl bg-red-50 px-3 py-2 font-semibold text-red-600"
                >
                  Desconectar
                </button>
              ) : (
                <button
                  onClick={() => conectar(profissional)}
                  className="rounded-xl bg-purple-600 px-3 py-2 font-semibold text-white"
                >
                  Conectar Google
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-600">
        <p className="font-semibold text-slate-700">Como funciona</p>
        <p className="mt-1">
          Ao conectar, o Google envia um token de longa duração que fica guardado no Vault.
          A sincronização roda a cada 5 minutos e envia apenas atendimentos confirmados.
        </p>
        <input readOnly value="/api/cron/google-calendar" className={`${classeInput} mt-3 w-full`} />
      </div>
    </div>
  );
}
