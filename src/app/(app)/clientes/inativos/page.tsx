"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";

type Inativo = {
  customer_id: string;
  nome: string;
  telefone: string;
  ultima_visita: string;
  dias: number;
  opt_in: boolean;
};

export default function InativosPage() {
  const [dias, setDias] = useState("60");
  const [tenantId, setTenantId] = useState("");
  const [lista, setLista] = useState<Inativo[]>([]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [mensagem, setMensagem] = useState(
    "Sentimos sua falta! Que tal agendar um horário esta semana?",
  );

  const carregar = useCallback(async (janela: string) => {
    setErro("");

    const { data: lojas } = await supabaseBrowser
      .from("tenant_members")
      .select("tenant_id")
      .limit(1);

    const loja = lojas?.[0]?.tenant_id ?? "";
    setTenantId(loja);

    if (!loja) return;

    const { data: config } = await supabaseBrowser.rpc("list_whatsapp_settings");
    const padrao = (config ?? [])[0]?.inactive_days;

    const { data, error } = await supabaseBrowser.rpc("inactive_customers", {
      p_tenant_id: loja,
      p_days: Number(janela || padrao || 60),
    });

    if (error) {
      setErro(error.message);
      return;
    }

    setLista((data ?? []) as Inativo[]);
  }, []);

  useEffect(() => {
    carregar(dias);
  }, [carregar, dias]);

  async function enviar(cliente: Inativo) {
    setErro("");
    setAviso("");

    const { error } = await supabaseBrowser.rpc("enqueue_custom_message", {
      p_tenant_id: tenantId,
      p_customer_id: cliente.customer_id,
      p_body: mensagem.replace("{nome}", cliente.nome.split(" ")[0]),
    });

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(`Mensagem enfileirada para ${cliente.nome}.`);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 text-slate-800">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clientes inativos</h1>
          <p className="text-sm text-slate-500">
            Quem não volta há um tempo, com opção de enviar mensagem pelo WhatsApp.
          </p>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-600">Janela</label>
          <select
            value={dias}
            onChange={(evento) => setDias(evento.target.value)}
            className={classeInput}
          >
            <option value="30">30 dias</option>
            <option value="60">60 dias</option>
            <option value="90">90 dias</option>
          </select>
        </div>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <div className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
        <label className="text-sm font-medium text-slate-700">Mensagem</label>
        <textarea
          value={mensagem}
          onChange={(evento) => setMensagem(evento.target.value)}
          rows={3}
          className={`${classeInput} w-full`}
        />
        <p className="text-xs text-slate-500">Use {"{nome}"} para inserir o primeiro nome.</p>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {lista.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Nenhum cliente inativo nesta janela.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Última visita</th>
                <th className="px-4 py-3">Dias</th>
                <th className="px-4 py-3">Opt-in</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {lista.map((cliente) => (
                <tr key={cliente.customer_id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{cliente.nome}</p>
                    <p className="text-xs text-slate-500">{cliente.telefone || "sem telefone"}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {new Date(cliente.ultima_visita).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{cliente.dias}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        cliente.opt_in ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {cliente.opt_in ? "Sim" : "Não"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => enviar(cliente)}
                      disabled={!cliente.opt_in || !cliente.telefone}
                      className="rounded-xl bg-purple-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Enviar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
