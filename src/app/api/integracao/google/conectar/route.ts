import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { googleConfigurado, urlDeConsentimento } from '@/server/modules/google-calendar';

function assinar(payload: string) {
  const chave = process.env.GOOGLE_STATE_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return createHmac('sha256', chave).update(payload).digest('hex');
}

export async function GET(request: Request) {
  if (!googleConfigurado()) {
    return NextResponse.json({ error: 'Google não configurado no servidor.' }, { status: 500 });
  }

  const url = new URL(request.url);
  const professionalId = url.searchParams.get('profissional');
  const tenantId = url.searchParams.get('loja');

  if (!professionalId || !tenantId) {
    return NextResponse.json({ error: 'Profissional ou loja ausente.' }, { status: 400 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (lista) => {
          for (const item of lista) cookieStore.set(item.name, item.value, item.options);
        },
      },
    },
  );

  const { data: usuario } = await supabase.auth.getUser();

  if (!usuario.user) {
    return NextResponse.redirect(new URL('/login', url.origin));
  }

  const { data: vinculo } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', usuario.user.id)
    .maybeSingle();

  if (!vinculo || !['owner', 'manager'].includes(vinculo.role)) {
    return NextResponse.json({ error: 'Sem permissão para conectar a agenda.' }, { status: 403 });
  }

  const payload = Buffer.from(
    JSON.stringify({
      tenantId,
      professionalId,
      userId: usuario.user.id,
      exp: Date.now() + 10 * 60 * 1000,
    }),
  ).toString('base64url');

  const state = `${payload}.${assinar(payload)}`;

  return NextResponse.redirect(urlDeConsentimento(url.origin, state));
}
