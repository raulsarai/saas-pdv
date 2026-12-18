import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/server/admin';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';
import { normalizarTelefone } from '@/server/modules/whatsapp';
import { TERMOS_VERSAO } from '@/app/lib/legal';
import { montarAtribuicao, registrarEventoCadastro } from '@/server/modules/leads-atribuicao';

const origemSchema = z
  .object({
    utm_source: z.string().max(80).optional(),
    utm_medium: z.string().max(80).optional(),
    utm_campaign: z.string().max(80).optional(),
    referrer: z.string().max(200).optional(),
  })
  .optional();

const cadastroSchema = z.object({
  nomeLoja: z.string().trim().min(2, 'Informe o nome da loja.').max(60),
  tipoNegocio: z.enum(['comercio', 'servico', 'ambos']),
  ramo: z.string().trim().min(1, 'Escolha o ramo.').max(40),

  nome: z.string().trim().min(3, 'Informe seu nome completo.').max(120),
  cep: z.string().trim().max(12),
  rua: z.string().trim().min(2, 'Informe a rua.').max(120),
  numero: z.string().trim().min(1, 'Informe o número.').max(20),
  bairro: z.string().trim().max(80).optional().default(''),
  cidade: z.string().trim().min(2, 'Informe a cidade.').max(80),
  uf: z.string().trim().length(2, 'Informe o estado.'),

  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(160),
  senha: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.').max(72),

  whatsapp: z.string().trim().max(30),

  origemLead: z.enum(['instagram', 'facebook', 'google', 'youtube', 'tiktok', 'whatsapp', 'indicacao', 'evento', 'outro']),
  origemDetalhe: z.string().trim().max(120).optional().default(''),

  plano: z.enum(['essencial', 'pro', 'scale']).default('essencial'),
  aceiteTermos: z.literal(true, { message: 'É necessário aceitar os Termos de Uso e a Política de Privacidade.' }),
  website: z.string().optional(),
  origem: origemSchema,
});

export async function POST(req: Request) {
  if (!limitar(`cadastro:${ipDaRequisicao(req)}`, 5, 10 * 60_000)) {
    return NextResponse.json(
      { message: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' },
      { status: 429 }
    );
  }

  const parsed = cadastroSchema.safeParse(await req.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 422 }
    );
  }

  const dados = parsed.data;

  if (dados.website) {
    return NextResponse.json({ message: 'Não foi possível concluir o cadastro.' }, { status: 400 });
  }

  const telefone = normalizarTelefone(dados.whatsapp);

  if (!/^55\d{2}9\d{8}$/.test(telefone)) {
    return NextResponse.json({ message: 'Informe um celular válido, com DDD.' }, { status: 422 });
  }

  const admin = supabaseAdmin();

  const { data: criado, error: usuarioError } = await admin.auth.admin.createUser({
    email: dados.email,
    password: dados.senha,
    email_confirm: true,
    user_metadata: { name: dados.nome, phone: telefone },
  });

  if (usuarioError || !criado?.user) {
    const jaExiste =
      usuarioError?.code === 'email_exists' || /already|registered/i.test(usuarioError?.message ?? '');

    if (jaExiste) {
      return NextResponse.json(
        { message: 'Este e-mail já tem cadastro. Entre na sua conta ou recupere a senha.' },
        { status: 409 }
      );
    }

    console.error(
      JSON.stringify({ level: 'ERROR', where: 'cadastro.createUser', message: usuarioError?.message })
    );

    return NextResponse.json({ message: 'Não foi possível criar sua conta agora.' }, { status: 500 });
  }

  const usuarioId = criado.user.id;

  const { data: loja, error: lojaError } = await admin.rpc('criar_conta_loja', {
    p_email: dados.email,
    p_nome_loja: dados.nomeLoja,
    p_plano: dados.plano,
    p_termos_versao: TERMOS_VERSAO,
    p_origem: montarAtribuicao(req, dados.origem),
  });

  if (lojaError || !loja) {
    await admin.auth.admin.deleteUser(usuarioId);

    console.error(
      JSON.stringify({ level: 'ERROR', where: 'cadastro.criar_conta_loja', message: lojaError?.message })
    );

    return NextResponse.json({ message: 'Não foi possível criar sua loja agora. Tente novamente.' }, { status: 500 });
  }

  const resultado = loja as { tenant_id: string; slug: string };

  const { error: perfilError } = await admin
    .from('tenants')
    .update({
      email: dados.email,
      phone: telefone,
      owner_name: dados.nome,
      business_type: dados.tipoNegocio,
      business_segment: dados.ramo,
      referral_source: dados.origemLead,
      referral_detail: dados.origemDetalhe || null,
      zip_code: dados.cep.replace(/\D/g, ''),
      street: dados.rua,
      street_number: dados.numero,
      neighborhood: dados.bairro || null,
      city: dados.cidade,
      state: dados.uf.toUpperCase(),
    })
    .eq('id', resultado.tenant_id);

  if (perfilError) {
    console.error(
      JSON.stringify({ level: 'ERROR', where: 'cadastro.perfil', message: perfilError.message })
    );
  }

  await registrarEventoCadastro(req, admin, resultado.tenant_id, dados.plano);

  return NextResponse.json({ ok: true, slug: resultado.slug }, { status: 201 });
}
