"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";

type Config = {
  id: string;
  tenant_id: string;
  base_url: string;
  instance: string;
  enabled: boolean;
  reminders_enabled: boolean;
  waitlist_enabled: boolean;
  inactive_days: number;
  daily_limit: number;
  has_key: boolean;
};

export default function WhatsAppPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [instance, setInstance] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [reminders, setReminders] = useState(true);
  const [waitlist, setWaitlist] = useState(true);
  const [inactiveDays, setInactiveDays] = useState("60");
  const [dailyLimit, setDailyLimit] = useState("200");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabaseBrowser.rpc("list_whatsapp_settings");

    if (error) {
      setErro(`Não foi possível carregar: ${error.message}`);
      return;
    }

    const linha = (data ?? [])[0] as Config | undefined;

    if (!linha) return;

    setConfig(linha);
    setBaseUrl(linha.base_url);
    setInstance(linha.instance);
    setEnabled(linha.enabled);
    setReminders(linha.reminders_enabled);
    setWaitlist(linha.waitlist_enabled);
    setInactiveDays(String(linha.inactive_days));
    setDailyLimit(String(linha.daily_limit));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");

    const tenantId = config?.tenant_id;

    if (!tenantId) {
      setErro("Nenhuma loja encontrada para este usuário.");
      return;
    }

    if (!apiKey && !config?.has_key) {
      setErro("Informe a API key da Evolution.");
      return;
    }

    setSalvando(true);

    const { error } = await supabaseBrowser.rpc("save_whatsapp_settings", {
      p_tenant_id: tenantId,
      p_base_url: baseUrl.trim(),
      p_instance: instance.trim(),
      p_api_key: apiKey.trim() || null,
      p_enabled: enabled,
      p_reminders: reminders,
      p_waitlist: waitlist,
      p_inactive_days: Number(inactiveDays),
      p_daily_limit: Number(dailyLimit) || 200,
    });

    setSalvando(false);

    if (error) {
      setErro(`Não foi possível salvar: ${error.message}`);
      return;
    }

    setApiKey("");
    setAviso("Configuração salva. A API key fica no Vault.");
    await carregar();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 text-slate-800">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">WhatsApp</h1>
        <p className="text-sm text-slate-500">
          Conexão com a Evolution API para lembretes, lista de espera e reengajamento.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <form onSubmit={salvar} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <div className="space-y-1">
          <label className="text-sm font-medium text-slate-700">URL da Evolution</label>
          <input
            value={baseUrl}
            onChange={(evento) => setBaseUrl(evento.target.value)}
            placeholder="https://evolution.seudominio.com"
            className={classeInput}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Instância</label>
            <input
              value={instance}
              onChange={(evento) => setInstance(evento.target.value)}
              placeholder="salao-principal"
              className={classeInput}
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">API key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(evento) => setApiKey(evento.target.value)}
              placeholder={config?.has_key ? "Mantida no Vault" : "Sua chave"}
              autoComplete="off"
              className={classeInput}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Janela de inativos</label>
            <select
              value={inactiveDays}
              onChange={(evento) => setInactiveDays(evento.target.value)}
              className={classeInput}
            >
              <option value="30">30 dias</option>
              <option value="60">60 dias</option>
              <option value="90">90 dias</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Limite diário de envios</label>
            <input
              inputMode="numeric"
              value={dailyLimit}
              onChange={(evento) => setDailyLimit(evento.target.value)}
              className={classeInput}
            />
          </div>
        </div>

        <div className="space-y-2 text-sm text-slate-700">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Integração ativa
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={reminders} onChange={(e) => setReminders(e.target.checked)} />
            Lembrete 24 horas antes
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={waitlist} onChange={(e) => setWaitlist(e.target.checked)} />
            Aviso de vaga para lista de espera
          </label>
        </div>

        <button
          disabled={salvando}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          {salvando ? "Salvando..." : "Salvar configuração"}
        </button>
      </form>

      <div className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-600">
        <p className="font-semibold text-slate-700">Cron de envio</p>
        <p className="mt-1">
          Configure um agendador a cada 5 minutos chamando{" "}
          <code className="break-all">/api/cron/whatsapp</code> com o cabeçalho{" "}
          <code>x-cron-secret</code>. Sem isso, as mensagens ficam na fila.
        </p>
      </div>
    </div>
  );
}
