import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { adminClient } from '@/server/supabase-admin';
import { normalizarTelefone } from '@/server/modules/whatsapp';

// Entrada de contatos vindos de formulários externos (landing pages, Typeform, Zapier etc.).
// Autenticação: cabeçalho x-leads-token igual à variável LEADS_WEBHOOK_TOKEN.

const schema = z.object({
  nome: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160).optional(),
  telefone: z.string().trim().max(30).optional(),
  empresa: z.string().trim().max(120).optional(),
  cnpj: z.string().trim().max(20).optional(),
  segmento: z.string().trim().max(40).optional(),
  tipo_negocio: z.enum(['comercio', 'servico', 'ambos']).optional(),
  uf: z.string().trim().length(2).optional(),
  cidade: z.string().trim().max(80).optional(),
  fonte: z.string().trim().max(40).optional(),
  meio: z.string().trim().max(40).optional(),
  campanha: z.string().trim().max(80).optional(),
  observacao: z.string().trim().max(500).optional(),
  consentimento: z.literal(true, { message: 'O consentimento do contato é obrigatório.' }),
});

function tokenValido(recebido: string | null) {
  const esperado = process.env.LEADS_WEBHOOK_TOKEN;

  if (!esperado || !recebido) return false;

  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);

  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!tokenValido(req.headers.get('x-leads-token'))) {
    return Response.json({ message: 'Token inválido.' }, { status: 401 });
  }

  const entrada = schema.safeParse(await req.json().catch(() => null));

  if (!entrada.success) {
    return Response.json({ message: entrada.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 422 });
  }

  const admin = adminClient();

  if (!admin) return Response.json({ message: 'Serviço indisponível.' }, { status: 503 });

  const dados = entrada.data;
  const telefone = dados.telefone ? normalizarTelefone(dados.telefone) : null;

  const { data, error } = await admin.rpc('prospect_inserir', {
    p_nome: dados.nome,
    p_email: dados.email ?? null,
    p_telefone: telefone,
    p_empresa: dados.empresa ?? null,
    p_cnpj: dados.cnpj ?? null,
    p_segmento: dados.segmento ?? null,
    p_tipo_negocio: dados.tipo_negocio ?? null,
    p_uf: dados.uf ?? null,
    p_cidade: dados.cidade ?? null,
    p_fonte: dados.fonte ?? 'webhook',
    p_meio: dados.meio ?? null,
    p_campanha: dados.campanha ?? null,
    p_observacao: dados.observacao ?? null,
    p_consent_origem: 'webhook',
    p_criado_por: null,
  });

  if (error) {
    const duplicado = /já (existe|tem)/i.test(error.message);

    return Response.json({ message: error.message }, { status: duplicado ? 409 : 400 });
  }

  return Response.json({ ok: true, leadKey: data }, { status: 201 });
}
