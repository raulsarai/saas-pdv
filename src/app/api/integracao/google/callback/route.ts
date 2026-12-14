import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { adminClient } from '@/server/supabase-admin';
import { obterPerfil, trocarCodigoPorTokens } from '@/server/modules/google-calendar';

function assinar(payload: string) {
  const chave = process.env.GOOGLE_STATE_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return createHmac('sha256', chave).update(payload).digest('hex');
}

function lerState(state: string) {
  const [payload, assinatura] = state.split('.');

  if (!payload || !assinatura) return null;

  const esperado = assinar(payload);
  const a = Buffer.from(assinatura);
  const b = Buffer.from(esperado);

  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const dados = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
      tenantId: string;
      professionalId: string;
      userId: string;
      exp: number;
    };

    if (Date.now() > dados.exp) return null;

    return dados;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code') ?? '';
  const erro = url.searchParams.get('error');

  if (erro) {
    return NextResponse.redirect(new URL('/configuracoes/google-agenda?erro=negado', url.origin));
  }

  const dados = lerState(state);

  if (!dados) {
    return NextResponse.json({ error: 'Estado inválido ou expirado.' }, { status: 400 });
  }

  if (!code) {
    return NextResponse.json({ error: 'Código de autorização ausente.' }, { status: 400 });
  }

  const admin = adminClient();

  if (!admin) {
    return NextResponse.json({ error: 'Servidor sem chave de serviço.' }, { status: 500 });
  }

  try {
    const tokens = await trocarCodigoPorTokens(code, url.origin);

    if (!tokens.refreshToken) {
      return NextResponse.redirect(
        new URL('/configuracoes/google-agenda?erro=sem-refresh', url.origin),
      );
    }

    const perfil = await obterPerfil(tokens.accessToken);

    const { error } = await admin.rpc('save_calendar_connection', {
      p_tenant_id: dados.tenantId,
      p_professional_id: dados.professionalId,
      p_google_sub: perfil.sub,
      p_google_email: perfil.email,
      p_calendar_id: 'primary',
      p_refresh_token: tokens.refreshToken,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.redirect(new URL('/configuracoes/google-agenda?ok=1', url.origin));
  } catch (falha) {
    const mensagem = falha instanceof Error ? falha.message : 'Falha na integração.';
    return NextResponse.redirect(
      new URL(`/configuracoes/google-agenda?erro=${encodeURIComponent(mensagem)}`, url.origin),
    );
  }
}
