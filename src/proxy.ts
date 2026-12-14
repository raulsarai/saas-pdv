import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Domínio raiz do ambiente (ex.: meusistema.com.br, stage.meusistema.com.br ou localhost).
const RAIZ = (process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? '').trim().toLowerCase().replace(/^\.+|:\d+$/g, '');

// Subdomínios que pertencem ao sistema (login, PDV, painel) e não a uma loja.
const RESERVADOS = new Set(['www', 'app', 'stage', 'staging', 'admin', 'api', 'mail', 'login']);

const SLUG = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

// Caminhos públicos liberados no subdomínio de uma loja.
const PUBLICAS = ['/catalogo', '/agendar', '/agendamento', '/api/public', '/_next', '/favicon.ico', '/robots.txt'];

function subdominioDaLoja(host: string) {
  if (!RAIZ || !host.endsWith(`.${RAIZ}`)) return null;

  const sub = host.slice(0, -(RAIZ.length + 1));

  return RESERVADOS.has(sub) ? null : sub;
}

export async function proxy(request: NextRequest) {
  const host = (request.headers.get('host') ?? '').toLowerCase().replace(/:\d+$/, '');
  const loja = subdominioDaLoja(host);

  if (loja !== null) {
    if (!SLUG.test(loja)) return new NextResponse('Loja não encontrada.', { status: 404 });

    const { pathname } = request.nextUrl;

    if (pathname === '/' || pathname === '/agendar') {
      const url = request.nextUrl.clone();

      url.pathname = pathname === '/' ? `/catalogo/${loja}` : `/agendar/${loja}`;

      return NextResponse.rewrite(url);
    }

    if (pathname.startsWith('/catalogo/') && pathname.split('/')[2] !== loja) {
      return new NextResponse('Loja não encontrada.', { status: 404 });
    }

    if (PUBLICAS.some((base) => pathname === base || pathname.startsWith(`${base}/`))) {
      return NextResponse.next();
    }

    // Área restrita (login, PDV, painel): só no subdomínio "app".
    const url = request.nextUrl.clone();

    url.hostname = `app.${RAIZ}`;

    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: ['/((?!_next|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
