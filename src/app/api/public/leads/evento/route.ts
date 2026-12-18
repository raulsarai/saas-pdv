import { z } from 'zod';
import { adminClient } from '@/server/supabase-admin';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';
import { classificarToque, ehBot, parseUserAgent } from '@/server/modules/leads-atribuicao';

// Recebe eventos anônimos de navegação das páginas públicas. Não guarda IP nem dados pessoais.

const CAMINHOS = new Set(['/', '/cadastro', '/escolher-plano', '/login', '/termos', '/privacidade']);

const schema = z.object({
  visitorId: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
  evento: z.enum(['page_view', 'form_start', 'plan_view']),
  caminho: z.string().max(120),
  toque: z
    .object({
      utm_source: z.string().max(80).nullish(),
      utm_medium: z.string().max(80).nullish(),
      utm_campaign: z.string().max(80).nullish(),
      utm_term: z.string().max(80).nullish(),
      utm_content: z.string().max(80).nullish(),
      referrer_host: z.string().max(80).nullish(),
      click_id: z.string().max(80).nullish(),
    })
    .optional(),
});

function vazio() {
  return new Response(null, { status: 204 });
}

export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');

  if (ehBot(ua)) return vazio();

  if (!limitar('lead-evento:' + ipDaRequisicao(req), 120, 10 * 60_000)) return vazio();

  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success || !CAMINHOS.has(entrada.data.caminho)) return vazio();

  if (!limitar('lead-evento-visitante:' + entrada.data.visitorId, 40, 10 * 60_000)) return vazio();

  const admin = adminClient();

  if (!admin) return vazio();

  const toque = classificarToque(entrada.data.toque);

  const { error } = await admin.from('lead_events').insert({
    visitor_id: entrada.data.visitorId,
    event_name: entrada.data.evento,
    page_path: entrada.data.caminho,
    referrer_host: toque.referrer_host ?? null,
    utm: toque,
    device: parseUserAgent(ua ?? ''),
  });

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'leads.evento', message: error.message }));
  }

  return vazio();
}
