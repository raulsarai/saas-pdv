import { adminClient } from '@/server/supabase-admin';

// Atribuição de origem dos cadastros: lê o cookie de rastreio, classifica a origem
// e guarda o resultado junto do cadastro.

export type Toque = {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_term?: string | null;
  utm_content?: string | null;
  referrer_host?: string | null;
  click_id?: string | null;
};

type Cookie = { v?: string; f?: Toque; l?: Toque; p?: string };

type OrigemCadastro = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  referrer?: string;
};

export const NOME_COOKIE = 'lumos_attr';

const BUSCADORES = ['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'brave', 'yandex'];

const SOCIAIS: [string, string][] = [
  ['instagram', 'instagram'],
  ['facebook', 'facebook'],
  ['fb.com', 'facebook'],
  ['messenger', 'facebook'],
  ['youtube', 'youtube'],
  ['tiktok', 'tiktok'],
  ['linkedin', 'linkedin'],
  ['wa.me', 'whatsapp'],
  ['whatsapp', 'whatsapp'],
  ['t.co', 'twitter'],
  ['twitter', 'twitter'],
  ['x.com', 'twitter'],
  ['pinterest', 'pinterest'],
];

function limpar(valor: unknown, max = 80) {
  if (typeof valor !== 'string') return null;

  const texto = valor.trim().slice(0, max);

  return texto === '' ? null : texto;
}

export function hostDe(url: string | null | undefined) {
  if (!url) return null;

  try {
    const alvo = url.includes('://') ? url : 'https://' + url;

    return new URL(alvo).hostname.replace(/^www\./, '').toLowerCase().slice(0, 80);
  } catch {
    return null;
  }
}

// Transforma o que o navegador viu (UTMs, referrer, ids de clique) em origem/meio legíveis.
export function classificarToque(bruto: Toque | undefined | null): Toque {
  const toque = bruto ?? {};
  const fonte = limpar(toque.utm_source)?.toLowerCase() ?? null;
  const host = limpar(toque.referrer_host)?.toLowerCase() ?? null;
  const clique = limpar(toque.click_id);

  const base: Toque = {
    utm_source: fonte,
    utm_medium: limpar(toque.utm_medium)?.toLowerCase() ?? null,
    utm_campaign: limpar(toque.utm_campaign),
    utm_term: limpar(toque.utm_term),
    utm_content: limpar(toque.utm_content),
    referrer_host: host,
    click_id: clique,
  };

  if (fonte) return base;

  if (clique?.startsWith('gclid')) return { ...base, utm_source: 'google', utm_medium: 'cpc' };
  if (clique?.startsWith('fbclid')) return { ...base, utm_source: 'facebook', utm_medium: 'social_pago_ou_link' };
  if (clique?.startsWith('ttclid')) return { ...base, utm_source: 'tiktok', utm_medium: 'cpc' };
  if (clique?.startsWith('msclkid')) return { ...base, utm_source: 'bing', utm_medium: 'cpc' };

  if (host) {
    if (BUSCADORES.some((nome) => host.includes(nome))) {
      return { ...base, utm_source: host.split('.').find((parte) => BUSCADORES.includes(parte)) ?? host, utm_medium: 'organico' };
    }

    const social = SOCIAIS.find(([trecho]) => host.includes(trecho));

    if (social) return { ...base, utm_source: social[1], utm_medium: 'social' };

    return { ...base, utm_source: host, utm_medium: 'referral' };
  }

  return { ...base, utm_source: 'direto', utm_medium: 'nenhum' };
}

export function parseUserAgent(ua: string) {
  const u = ua.toLowerCase();

  const tipo = /ipad|tablet|(android(?!.*mobile))/.test(u) ? 'tablet' : /mobi|iphone|android/.test(u) ? 'mobile' : 'desktop';

  const so = /iphone|ipad|ios/.test(u)
    ? 'iOS'
    : /android/.test(u)
      ? 'Android'
      : /windows/.test(u)
        ? 'Windows'
        : /mac os|macintosh/.test(u)
          ? 'macOS'
          : /linux/.test(u)
            ? 'Linux'
            : 'Outro';

  const navegador = /edg\//.test(u)
    ? 'Edge'
    : /opr\/|opera/.test(u)
      ? 'Opera'
      : /samsungbrowser/.test(u)
        ? 'Samsung'
        : /chrome|crios/.test(u)
          ? 'Chrome'
          : /firefox|fxios/.test(u)
            ? 'Firefox'
            : /safari/.test(u)
              ? 'Safari'
              : 'Outro';

  return { tipo, so, navegador };
}

export function ehBot(ua: string | null | undefined) {
  return !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i.test(ua);
}

export function lerCookie(cabecalho: string | null): Cookie | null {
  if (!cabecalho) return null;

  const par = cabecalho.split(';').map((parte) => parte.trim()).find((parte) => parte.startsWith(NOME_COOKIE + '='));

  if (!par) return null;

  try {
    const bruto = JSON.parse(decodeURIComponent(par.slice(NOME_COOKIE.length + 1))) as Cookie;

    if (typeof bruto !== 'object' || bruto === null) return null;

    return {
      v: limpar(bruto.v, 64) ?? undefined,
      f: bruto.f,
      l: bruto.l,
      p: limpar(bruto.p, 120) ?? undefined,
    };
  } catch {
    return null;
  }
}

// Monta o objeto gravado em tenants.signup_source (mantém as chaves antigas utm_* e referrer).
export function montarAtribuicao(req: Request, origem: OrigemCadastro | undefined) {
  const cookie = lerCookie(req.headers.get('cookie'));
  const ua = req.headers.get('user-agent') ?? '';
  const legado: Toque = {
    utm_source: origem?.utm_source ?? null,
    utm_medium: origem?.utm_medium ?? null,
    utm_campaign: origem?.utm_campaign ?? null,
    referrer_host: hostDe(origem?.referrer),
  };

  const primeiro = cookie?.f ?? legado;
  const ultimo = cookie?.l ?? primeiro;

  return {
    ...(origem ?? {}),
    visitor_id: cookie?.v ?? null,
    first_touch: classificarToque(primeiro),
    last_touch: classificarToque(ultimo),
    landing_page: cookie?.p ?? null,
    device: parseUserAgent(ua),
  };
}

type Cliente = { from: (tabela: string) => { insert: (linha: unknown) => PromiseLike<{ error: { message: string } | null }> } };

// Registra a conclusão do cadastro no funil (não deve impedir o cadastro se falhar).
export async function registrarEventoCadastro(req: Request, admin: unknown, tenantId: string, plano: string) {
  try {
    const cliente = (admin ?? adminClient()) as Cliente | null;

    if (!cliente) return;

    const cookie = lerCookie(req.headers.get('cookie'));
    const ua = req.headers.get('user-agent') ?? '';

    await cliente.from('lead_events').insert({
      visitor_id: cookie?.v ?? 'sv-' + crypto.randomUUID().replace(/-/g, ''),
      event_name: 'form_submit',
      page_path: '/cadastro',
      referrer_host: cookie?.f?.referrer_host ?? null,
      utm: { ...classificarToque(cookie?.f ?? null), plano },
      device: parseUserAgent(ua),
      tenant_id: tenantId,
    });
  } catch (erro) {
    console.error(
      JSON.stringify({ level: 'ERROR', where: 'leads.evento_cadastro', message: erro instanceof Error ? erro.message : 'falha' })
    );
  }
}
