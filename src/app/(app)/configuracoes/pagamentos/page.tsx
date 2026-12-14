"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";

type Gateway = {
  id: string;
  tenant_id: string;
  provider: string;
  label: string;
  environment: string;
  enabled: boolean;
  deposit_pct: number | null;
  has_credentials: boolean;
  last_check_at: string | null;
  last_check_ok: boolean | null;
};

const provedores = [
  { id: "mercado_pago", nome: "Mercado Pago (PIX)", disponivel: true },
  { id: "stripe", nome: "Stripe", disponivel: false },
  { id: "asaas", nome: "Asaas", disponivel: false },
  { id: "pagseguro", nome: "PagSeguro", disponivel: false },
  { id: "manual", nome: "Cobrança manual", disponivel: false },
];

export default function PagamentosPage() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [provider, setProvider] = useState("mercado_pago");
  const [label, setLabel] = useState("Principal");
  const [environment, setEnvironment] = useState("sandbox");
  const [enabled, setEnabled] = useState(true);
  const [depositPct, setDepositPct] = useState("30");
  const [accessToken, setAccessToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabaseBrowser.rpc("list_payment_gateways");

    if (error) {
      setErro(`Não foi possível carregar os gateways: ${error.message}`);
      return;
    }

    setGateways((data ?? []) as Gateway[]);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");

    const tenantId = gateways[0]?.tenant_id;

    if (!tenantId) {
      setErro("Nenhuma loja encontrada para este usuário. Fale com o suporte.");
      return;
    }

    if (!accessToken && !gateways.some((item) => item.provider === provider && item.has_credentials)) {
      setErro("Informe o Access Token do provedor.");
      return;
    }

    setSalvando(true);

    const credentials: Record<string, string> = {};
    if (accessToken) credentials.accessToken = accessToken.trim();
    if (webhookSecret) credentials.webhookSecret = webhookSecret.trim();

    const { error } = await supabaseBrowser.rpc("save_payment_gateway", {
      p_tenant_id: tenantId,
      p_provider: provider,
      p_label: label.trim() || "Principal",
      p_environment: environment,
      p_enabled: enabled,
      p_deposit_pct: Number(depositPct.replace(",", ".")) || 0,
      p_credentials: Object.keys(credentials).length > 0 ? credentials : null,
    });

    setSalvando(false);

    if (error) {
      setErro(`Não foi possível salvar: ${error.message}`);
      return;
    }

    setAccessToken("");
    setWebhookSecret("");
    setAviso("Gateway salvo. O token fica guardado no Vault e não aparece mais na tela.");
    await carregar();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pagamentos</h1>
        <p className="text-sm text-slate-500">
          Configure o gateway usado para cobrar o sinal da reserva. As credenciais ficam no cofre do
          Supabase e nunca são exibidas de volta.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <form onSubmit={salvar} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <div className="space-y-1">
          <label className="text-sm font-medium text-slate-700">Provedor</label>
          <select
            value={provider}
            onChange={(evento) => setProvider(evento.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          >
            {provedores.map((item) => (
              <option key={item.id} value={item.id} disabled={!item.disponivel}>
                {item.nome}{item.disponivel ? "" : " (em breve)"}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Ambiente</label>
            <select
              value={environment}
              onChange={(evento) => setEnvironment(evento.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value="sandbox">Teste (sandbox)</option>
              <option value="production">Produção</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Identificação</label>
            <input
              value={label}
              onChange={(evento) => setLabel(evento.target.value)}
              placeholder="Principal"
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium text-slate-700">Access Token</label>
          <input
            type="password"
            value={accessToken}
            onChange={(evento) => setAccessToken(evento.target.value)}
            placeholder="APP_USR-..."
            autoComplete="off"
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
          <p className="text-xs text-slate-500">
            Deixe em branco para manter o token atual. Ao salvar um novo, o anterior é substituído.
          </p>
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium text-slate-700">Segredo do webhook</label>
          <input
            type="password"
            value={webhookSecret}
            onChange={(evento) => setWebhookSecret(evento.target.value)}
            placeholder="Opcional"
            autoComplete="off"
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-sm font-medium text-slate-700">Sinal (%)</label>
            <input
              inputMode="decimal"
              value={depositPct}
              onChange={(evento) => setDepositPct(evento.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>

          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(evento) => setEnabled(evento.target.checked)}
              className="h-4 w-4"
            />
            Gateway ativo
          </label>
        </div>

        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          URL de retorno do webhook:{" "}
          <code className="break-all">/api/public/webhooks/mercado-pago</code>
        </div>

        <button
          disabled={salvando}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          {salvando ? "Salvando..." : "Salvar gateway"}
        </button>
      </form>

      {gateways.length > 0 ? (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-900">Configurados</h2>
          {gateways.map((item) => (
            <div key={item.id} className="flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <div>
                <p className="font-medium text-slate-800">
                  {provedores.find((p) => p.id === item.provider)?.nome ?? item.provider} · {item.label}
                </p>
                <p className="text-xs text-slate-500">
                  {item.environment === "production" ? "Produção" : "Sandbox"} · sinal de{" "}
                  {item.deposit_pct ?? 30}% · {item.has_credentials ? "credenciais salvas" : "sem credenciais"}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  item.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {item.enabled ? "Ativo" : "Inativo"}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
