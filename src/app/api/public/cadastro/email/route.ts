import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/server/admin';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(160) });

export async function POST(req: Request) {
  if (!limitar(`email-chk:${ipDaRequisicao(req)}`, 40, 60_000)) {
    return NextResponse.json({ message: 'Muitas consultas. Aguarde um instante.' }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json({ message: 'E-mail inválido.' }, { status: 422 });
  }

  const { data, error } = await supabaseAdmin().rpc('email_ja_cadastrado', {
    p_email: parsed.data.email,
  });

  if (error) {
    return NextResponse.json({ message: 'Não foi possível consultar agora.' }, { status: 500 });
  }

  return NextResponse.json({ disponivel: data === false }, { headers: { 'Cache-Control': 'no-store' } });
}
