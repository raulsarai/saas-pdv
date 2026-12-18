import { describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;

const contas = {
  essencial: {
    email: process.env.SUPABASE_TEST_ESSENCIAL_EMAIL,
    password: process.env.SUPABASE_TEST_ESSENCIAL_PASSWORD,
    tenant: process.env.SUPABASE_TEST_ESSENCIAL_TENANT,
  },
  pro: {
    email: process.env.SUPABASE_TEST_PRO_EMAIL,
    password: process.env.SUPABASE_TEST_PRO_PASSWORD,
    tenant: process.env.SUPABASE_TEST_PRO_TENANT,
  },
  scale: {
    email: process.env.SUPABASE_TEST_SCALE_EMAIL,
    password: process.env.SUPABASE_TEST_SCALE_PASSWORD,
    tenant: process.env.SUPABASE_TEST_SCALE_TENANT,
  },
} as const;

type Plano = keyof typeof contas;

const temAmbiente = Boolean(
  url &&
    anonKey &&
    Object.values(contas).every((conta) => conta.email && conta.password && conta.tenant),
);

const UUID_ALEATORIO = '00000000-0000-4000-8000-000000000000';

async function entrar(plano: Plano): Promise<SupabaseClient> {
  const client = createClient(url!, anonKey!);
  const { error } = await client.auth.signInWithPassword({
    email: contas[plano].email!,
    password: contas[plano].password!,
  });

  expect(error).toBeNull();

  return client;
}

function erroDePlano(erro: { code?: string; message?: string } | null, planoMinimo: string) {
  expect(erro).not.toBeNull();
  expect(erro!.code).toBe('42501');
  expect(erro!.message).toContain(planoMinimo.toUpperCase());
}

describe.skipIf(!temAmbiente)('Bloqueio de plano no banco', () => {
  it('uso interno é exclusivo do Scale', async () => {
    for (const plano of ['essencial', 'pro'] as const) {
      const client = await entrar(plano);
      const { error } = await client.rpc('finalize_sale', {
        p_tenant_id: contas[plano].tenant!,
        p_cash_register_id: UUID_ALEATORIO,
        p_idempotency_key: null,
        p_customer_name: null,
        p_discount: 0,
        p_items: [],
        p_payments: [],
        p_courtesy: true,
        p_courtesy_reason: 'teste de plano',
        p_courtesy_authorized_by: UUID_ALEATORIO,
      });

      erroDePlano(error, 'scale');
    }
  });

  it('vários pagamentos são exclusivos do Pro ou acima', async () => {
    const client = await entrar('essencial');
    const pagamentos = [
      { method: 'Pix', amount: 5 },
      { method: 'Dinheiro', amount: 5 },
    ];

    const { error } = await client.rpc('finalize_sale', {
      p_tenant_id: contas.essencial.tenant!,
      p_cash_register_id: UUID_ALEATORIO,
      p_idempotency_key: null,
      p_customer_name: null,
      p_discount: 0,
      p_items: [],
      p_payments: pagamentos,
    });

    erroDePlano(error, 'pro');
  });

  it('fechamento por forma de pagamento é Pro ou acima', async () => {
    const client = await entrar('essencial');
    const { error } = await client.rpc('close_cash_register_v2', {
      p_tenant_id: contas.essencial.tenant!,
      p_register_id: UUID_ALEATORIO,
      p_counts: [],
      p_note: null,
    });

    erroDePlano(error, 'pro');
  });

  it('reabrir venda é Pro ou acima', async () => {
    const client = await entrar('essencial');
    const { error } = await client.rpc('reopen_sale', {
      p_tenant_id: contas.essencial.tenant!,
      p_sale_id: UUID_ALEATORIO,
      p_reason: 'teste de plano',
    });

    erroDePlano(error, 'pro');
  });

  it('auditoria é Pro ou acima', async () => {
    const client = await entrar('essencial');
    const { error } = await client.rpc('list_audit_logs', {
      p_tenant_id: contas.essencial.tenant!,
      p_limit: 5,
    });

    erroDePlano(error, 'pro');
  });

  it('clientes inativos e reposição são Pro ou acima', async () => {
    const client = await entrar('essencial');

    const [inativos, reposicao] = await Promise.all([
      client.rpc('inactive_customers', { p_tenant_id: contas.essencial.tenant!, p_days: 60 }),
      client.rpc('purchase_suggestions', { p_tenant_id: contas.essencial.tenant!, p_days: 90 }),
    ]);

    erroDePlano(inativos.error, 'pro');
    erroDePlano(reposicao.error, 'pro');
  });

  it('Google Agenda e WhatsApp são Scale', async () => {
    const client = await entrar('pro');

    const [agenda, whatsapp] = await Promise.all([
      client.rpc('save_calendar_connection', {
        p_tenant_id: contas.pro.tenant!,
        p_professional_id: UUID_ALEATORIO,
        p_google_sub: 'teste',
        p_google_email: 'teste@exemplo.com',
        p_calendar_id: 'primary',
        p_refresh_token: 'teste',
      }),
      client.rpc('save_whatsapp_settings', {
        p_tenant_id: contas.pro.tenant!,
        p_base_url: 'https://exemplo.com',
        p_instance: 'teste',
        p_api_key: 'teste',
        p_enabled: false,
        p_reminders: false,
        p_waitlist: false,
        p_inactive_days: 60,
        p_daily_limit: 10,
      }),
    ]);

    erroDePlano(agenda.error, 'scale');
    erroDePlano(whatsapp.error, 'scale');
  });

  it('escala permissões: o Scale passa pelo bloqueio e para na validação seguinte', async () => {
    const client = await entrar('scale');

    const { error } = await client.rpc('close_cash_register_v2', {
      p_tenant_id: contas.scale.tenant!,
      p_register_id: UUID_ALEATORIO,
      p_counts: [],
      p_note: null,
    });

    expect(error?.code).not.toBe('42501');
    expect(error?.message ?? '').toContain('Caixa não encontrado');
  });

  it('dono do Essencial continua lendo o que o plano permite', async () => {
    const client = await entrar('essencial');

    const { error } = await client.rpc('plano_efetivo', {
      p_tenant_id: contas.essencial.tenant!,
    });

    expect(error).toBeNull();
  });
});
