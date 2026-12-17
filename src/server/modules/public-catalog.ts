import { z } from 'zod';
import { reservasPorVariante } from '@/server/modules/catalog-orders';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { adminClient } from '@/server/supabase-admin';
import { converterImagens } from '@/server/modules/images';

type Plano = 'essencial' | 'pro' | 'scale';
const ORDEM: Plano[] = ['essencial', 'pro', 'scale'];

async function planoDoCatalogo(admin: ReturnType<typeof adminClient>, tenantId: string): Promise<Plano> {
  if (!admin) return 'essencial';

  const { data } = await admin
    .from('subscriptions')
    .select('plan_id, status, trial_ends_at, current_period_end')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  const assinatura = data as
    | { plan_id: string | null; status: string | null; trial_ends_at: string | null; current_period_end: string | null }
    | null;

  if (!assinatura) return 'essencial';

  const agora = Date.now();
  const plano = (assinatura.plan_id ?? 'essencial') as Plano;
  const valido = ORDEM.includes(plano) ? plano : 'essencial';
  const emDia =
    assinatura.status === 'active' ||
    assinatura.status === 'exempt' ||
    assinatura.status === 'past_due' ||
    (assinatura.status === 'canceled' &&
      Boolean(assinatura.current_period_end) &&
      new Date(assinatura.current_period_end as string).getTime() > agora);

  if (emDia) return valido;

  if (assinatura.status === 'trialing') {
    const fim = assinatura.trial_ends_at ? new Date(assinatura.trial_ends_at).getTime() : 0;

    if (fim > agora) return 'pro';
  }

  return 'essencial';
}

const cor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const texto = (max: number) => z.string().trim().max(max);

export const catalogoSchema = z.object({
  enabled: z.boolean(),
  publicSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,39}$/)
    .nullable(),
  title: texto(80),
  subtitle: texto(200),
  footerText: texto(300),
  layout: z.enum(['grid', 'list']),
  columns: z.number().int().min(2).max(4),
  primaryColor: cor,
  accentColor: cor,
  showLogo: z.boolean(),
  showSearch: z.boolean(),
  showCategoryFilter: z.boolean(),
  showSubcategoryFilter: z.boolean(),
  showImages: z.boolean(),
  showPrices: z.boolean(),
  priceMode: z.enum(['retail', 'wholesale']),
  showVariants: z.boolean(),
  stockDisplay: z.enum(['hidden', 'status', 'quantity']),
  showInactive: z.boolean(),
  showOutOfStock: z.boolean(),
  sortBy: z.enum(['name', 'price_asc', 'price_desc', 'newest']),
  whatsappEnabled: z.boolean(),
  whatsapp: texto(20),
  whatsappMessage: texto(200),
  paused: z.boolean(),
  pausedMessage: texto(200),
  howToBuy: texto(600),
  ordersEnabled: z.boolean(),
  reservationHours: z.number().int().min(0).max(720),
  logoMode: z.enum(['none', 'store', 'custom']),
  logoUrl: z.string().max(3_000_000),
  whatsappIncludePrice: z.boolean(),
  whatsappIncludeOptions: z.boolean(),
  whatsappIncludeImage: z.boolean(),
  whatsappIncludeLink: z.boolean(),
});

export type CatalogoSettings = z.infer<typeof catalogoSchema>;

type Linha = {
  enabled: boolean;
  public_slug: string | null;
  title: string;
  subtitle: string;
  footer_text: string;
  layout: 'grid' | 'list';
  columns: number;
  primary_color: string;
  accent_color: string;
  show_logo: boolean;
  show_search: boolean;
  show_category_filter: boolean;
  show_subcategory_filter: boolean;
  show_images: boolean;
  show_prices: boolean;
  price_mode: 'retail' | 'wholesale';
  show_variants: boolean;
  stock_display: 'hidden' | 'status' | 'quantity';
  show_inactive: boolean;
  show_out_of_stock: boolean;
  sort_by: 'name' | 'price_asc' | 'price_desc' | 'newest';
  whatsapp_enabled: boolean;
  whatsapp: string;
  whatsapp_message: string;
  paused: boolean;
  paused_message: string;
  how_to_buy: string;
  orders_enabled: boolean;
  reservation_hours: number;
  logo_mode: 'none' | 'store' | 'custom';
  logo_url: string;
  whatsapp_include_price: boolean;
  whatsapp_include_options: boolean;
  whatsapp_include_image: boolean;
  whatsapp_include_link: boolean;
};

export function padraoDoCatalogo(): CatalogoSettings {
  return {
    enabled: false,
    publicSlug: null,
    title: '',
    subtitle: '',
    footerText: '',
    layout: 'grid',
    columns: 3,
    primaryColor: '#9333ea',
    accentColor: '#c026d3',
    showLogo: true,
    showSearch: true,
    showCategoryFilter: true,
    showSubcategoryFilter: true,
    showImages: true,
    showPrices: true,
    priceMode: 'retail',
    showVariants: true,
    stockDisplay: 'status',
    showInactive: false,
    showOutOfStock: false,
    sortBy: 'name',
    whatsappEnabled: false,
    whatsapp: '',
    whatsappMessage: 'Olá! Tenho interesse neste produto:',
    paused: false,
    pausedMessage: 'Estamos com o catálogo em pausa no momento. Volte em breve!',
    howToBuy: '',
    ordersEnabled: true,
    reservationHours: 24,
    logoMode: 'store',
    logoUrl: '',
    whatsappIncludePrice: true,
    whatsappIncludeOptions: true,
    whatsappIncludeImage: false,
    whatsappIncludeLink: true,
  };
}

function deLinha(linha: Linha): CatalogoSettings {
  return {
    enabled: linha.enabled,
    publicSlug: linha.public_slug,
    title: linha.title,
    subtitle: linha.subtitle,
    footerText: linha.footer_text,
    layout: linha.layout,
    columns: linha.columns,
    primaryColor: linha.primary_color,
    accentColor: linha.accent_color,
    showLogo: linha.show_logo,
    showSearch: linha.show_search,
    showCategoryFilter: linha.show_category_filter,
    showSubcategoryFilter: linha.show_subcategory_filter ?? true,
    showImages: linha.show_images,
    showPrices: linha.show_prices,
    priceMode: linha.price_mode,
    showVariants: linha.show_variants,
    stockDisplay: linha.stock_display,
    showInactive: linha.show_inactive,
    showOutOfStock: linha.show_out_of_stock,
    sortBy: linha.sort_by,
    whatsappEnabled: linha.whatsapp_enabled,
    whatsapp: linha.whatsapp,
    whatsappMessage: linha.whatsapp_message,
    paused: linha.paused ?? false,
    pausedMessage: linha.paused_message ?? '',
    howToBuy: linha.how_to_buy ?? '',
    ordersEnabled: linha.orders_enabled ?? true,
    reservationHours: linha.reservation_hours ?? 24,
    logoMode: linha.logo_mode ?? 'store',
    logoUrl: linha.logo_url ?? '',
    whatsappIncludePrice: linha.whatsapp_include_price ?? true,
    whatsappIncludeOptions: linha.whatsapp_include_options ?? true,
    whatsappIncludeImage: linha.whatsapp_include_image ?? false,
    whatsappIncludeLink: linha.whatsapp_include_link ?? true,
  };
}

const apenasDigitos = (valor: string) => valor.replace(/\D/g, '');

async function logoDaLoja(ctx: AuthContext) {
  const { data } = await ctx.supabase.from('store_settings').select('app_config').eq('tenant_id', ctx.tenantId).maybeSingle();
  const logo = (data as { app_config?: { empresa?: { logo?: unknown } } } | null)?.app_config?.empresa?.logo;

  return typeof logo === 'string' && logo.startsWith('http') ? logo : '';
}

export async function getCatalogoSettings(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('catalog_settings')
    .select('*')
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (error) {
    console.error(JSON.stringify({ level: 'ERROR', where: 'getCatalogoSettings', message: error.message }));
    throw new ApiError(500, 'CATALOG_FAILED', 'Não foi possível ler as configurações do catálogo.');
  }

  if (!data) {
    const { data: loja } = await ctx.supabase.from('tenants').select('slug, name').eq('id', ctx.tenantId).maybeSingle();
    const dadosLoja = loja as { slug?: string; name?: string } | null;

    return {
      configurado: false,
      lojaLogo: await logoDaLoja(ctx),
      settings: padraoDoCatalogo(),
      sugestao: { slug: dadosLoja?.slug ?? null, nome: dadosLoja?.name ?? '' },
    };
  }

  return { configurado: true, lojaLogo: await logoDaLoja(ctx), settings: deLinha(data as unknown as Linha) };
}

export async function saveCatalogoSettings(ctx: AuthContext, input: CatalogoSettings) {
  if (input.enabled && !input.publicSlug) {
    throw new ApiError(422, 'SLUG_REQUIRED', 'Defina o endereço do catálogo antes de ativá-lo.');
  }

  const telefone = apenasDigitos(input.whatsapp);

  if (input.whatsappEnabled && (telefone.length < 10 || telefone.length > 13)) {
    throw new ApiError(422, 'WHATSAPP_INVALID', 'Informe o WhatsApp com DDD, por exemplo 11 99999-9999.');
  }

  let logoUrl = '';

  if (input.logoMode === 'custom') {
    logoUrl = await converterImagens(ctx, input.logoUrl, 'catalogo');

    if (!logoUrl) {
      throw new ApiError(422, 'LOGO_INVALID', 'Envie uma imagem de logo válida, com até 2 MB.');
    }
  }

  const { error } = await ctx.supabase.from('catalog_settings').upsert(
    {
      tenant_id: ctx.tenantId,
      enabled: input.enabled,
      public_slug: input.publicSlug,
      title: input.title,
      subtitle: input.subtitle,
      footer_text: input.footerText,
      layout: input.layout,
      columns: input.columns,
      primary_color: input.primaryColor,
      accent_color: input.accentColor,
      show_logo: input.logoMode !== 'none',
      logo_mode: input.logoMode,
      logo_url: logoUrl,
      whatsapp_include_price: input.whatsappIncludePrice,
      whatsapp_include_options: input.whatsappIncludeOptions,
      whatsapp_include_image: input.whatsappIncludeImage,
      whatsapp_include_link: input.whatsappIncludeLink,
      show_search: input.showSearch,
      show_category_filter: input.showCategoryFilter,
      show_subcategory_filter: input.showSubcategoryFilter,
      show_images: input.showImages,
      show_prices: input.showPrices,
      price_mode: input.priceMode,
      show_variants: input.showVariants,
      stock_display: input.stockDisplay,
      show_inactive: input.showInactive,
      show_out_of_stock: input.showOutOfStock,
      sort_by: input.sortBy,
      whatsapp_enabled: input.whatsappEnabled,
      whatsapp: telefone,
      whatsapp_message: input.whatsappMessage,
      paused: input.paused,
      paused_message: input.pausedMessage,
      how_to_buy: input.howToBuy,
      orders_enabled: input.ordersEnabled,
      reservation_hours: input.reservationHours,
    },
    { onConflict: 'tenant_id' },
  );

  if (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'SLUG_TAKEN', 'Este endereço já está em uso por outra loja.');
    }

    console.error(JSON.stringify({ level: 'ERROR', where: 'saveCatalogoSettings', message: error.message }));
    throw new ApiError(500, 'CATALOG_FAILED', 'Não foi possível salvar as configurações do catálogo.');
  }
}

// ---------- Leitura pública ----------

export type SituacaoItem = 'disponivel' | 'ultimas' | 'esgotado' | 'inativo';

export type ItemCatalogo = {
  id: string;
  categoriaId: string | null;
  subcategoriaId: string | null;
  nome: string;
  imagem: string;
  imagens: string[];
  preco: number;
  situacao: SituacaoItem;
  estoque: number | null;
  variacoes: { id: string; rotulo: string; disponivel: boolean; estoque: number | null }[];
};

type ProdutoLinha = {
  id: string;
  category_id: string | null;
  subcategory_id: string | null;
  name: string;
  image_url: string | null;
  gallery: string[] | null;
  retail_price: number;
  wholesale_price: number;
  active: boolean;
  created_at: string;
  sort_order: number | null;
  product_variants:
    | { id: string; attributes: Record<string, unknown> | null; stock_quantity: number; sort_order: number | null }[]
    | null;
};

export async function dadosCatalogoPublico(slug: string) {
  const admin = adminClient();

  if (!admin) throw new Error('Servidor sem chave de serviço configurada.');

  const { data: cfg, error: erroCfg } = await admin
    .from('catalog_settings')
    .select('*, tenant:tenants(name, logo_url)')
    .eq('public_slug', slug.toLowerCase())
    .eq('enabled', true)
    .maybeSingle();

  if (erroCfg) console.error('catalogo-publico: configuração', erroCfg.message);

  if (!cfg) return null;

  const linha = cfg as unknown as Linha & { tenant_id: string; tenant: { name: string; logo_url: string | null } | null };
  const config = deLinha(linha);
  const tenantId = linha.tenant_id;
  const plano = await planoDoCatalogo(admin, tenantId);
  const podeWhatsapp = plano !== 'essencial';
  const podePedidos = plano !== 'essencial';

  let consulta = admin
    .from('products')
    .select(
      'id, category_id, subcategory_id, name, image_url, gallery, retail_price, wholesale_price, active, created_at, sort_order, product_variants(id, attributes, stock_quantity, sort_order)',
    )
    .eq('tenant_id', tenantId)
    .order('sort_order')
    .limit(2000);

  if (!config.showInactive) consulta = consulta.eq('active', true);

  const [produtos, categorias, subcategorias, loja] = await Promise.all([
    consulta,
    admin.from('categories').select('id, name').eq('tenant_id', tenantId).order('name'),
    admin.from('subcategories').select('id, category_id, name').eq('tenant_id', tenantId).order('name'),
    admin.from('store_settings').select('low_stock_threshold, app_config').eq('tenant_id', tenantId).maybeSingle(),
  ]);

  if (produtos.error) console.error('catalogo-publico: produtos', produtos.error.message);

  const limiteBaixo = Number((loja.data as { low_stock_threshold?: number } | null)?.low_stock_threshold ?? 2);
  const mostrarQuantidade = config.stockDisplay === 'quantity';
  const reservas = await reservasPorVariante(tenantId);

  let itens: (ItemCatalogo & { criadoEm: string })[] = ((produtos.data ?? []) as unknown as ProdutoLinha[]).map((produto) => {
    const variacoes = [...(produto.product_variants ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const estoque = variacoes.reduce((soma, item) => soma + Math.max(0, Number(item.stock_quantity) - (reservas.get(item.id) ?? 0)), 0);
    const preco = Number(config.priceMode === 'wholesale' && plano !== 'essencial' ? produto.wholesale_price : produto.retail_price);

    const situacao: SituacaoItem = !produto.active
      ? 'inativo'
      : estoque <= 0
        ? 'esgotado'
        : estoque <= limiteBaixo
          ? 'ultimas'
          : 'disponivel';

    return {
      id: produto.id,
      categoriaId: produto.category_id,
      subcategoriaId: produto.subcategory_id ?? null,
      nome: produto.name,
      imagem: produto.image_url ?? '',
      imagens: [produto.image_url ?? '', ...(Array.isArray(produto.gallery) ? produto.gallery : [])].filter(
        (url, posicao, lista) => typeof url === 'string' && url !== '' && lista.indexOf(url) === posicao,
      ),
      preco: config.showPrices ? preco : 0,
      situacao,
      estoque: mostrarQuantidade ? estoque : null,
      criadoEm: produto.created_at,
      variacoes: variacoes.map((variacao) => {
        const quantidade = Math.max(0, Number(variacao.stock_quantity) - (reservas.get(variacao.id) ?? 0));
        const rotulo = Object.values(variacao.attributes ?? {})
          .map((valor) => String(valor))
          .filter(Boolean)
          .join(' / ');

        return {
          id: variacao.id,
          rotulo: rotulo || 'Padrão',
          disponivel: quantidade > 0,
          estoque: mostrarQuantidade ? quantidade : null,
        };
      }),
    };
  });

  if (!config.showOutOfStock) itens = itens.filter((item) => item.situacao !== 'esgotado');

  const collator = new Intl.Collator('pt-BR');

  itens.sort((a, b) => {
    if (config.sortBy === 'price_asc') return a.preco - b.preco || collator.compare(a.nome, b.nome);
    if (config.sortBy === 'price_desc') return b.preco - a.preco || collator.compare(a.nome, b.nome);
    if (config.sortBy === 'newest') return b.criadoEm.localeCompare(a.criadoEm);

    return collator.compare(a.nome, b.nome);
  });

  const marca =
    (loja.data as { app_config?: { empresa?: { nome?: unknown; logo?: unknown } } } | null)?.app_config?.empresa ?? {};
  const logoLoja = typeof marca.logo === 'string' && marca.logo.startsWith('http') ? marca.logo : '';
  const nomeLoja = typeof marca.nome === 'string' && marca.nome.trim() ? marca.nome.trim() : (linha.tenant?.name ?? 'Loja');
  const logo =
    config.logoMode === 'custom' ? config.logoUrl : config.logoMode === 'store' ? logoLoja || (linha.tenant?.logo_url ?? '') : '';

  const usadas = new Set(itens.map((item) => item.categoriaId).filter(Boolean));
  const usadasSub = new Set(itens.map((item) => item.subcategoriaId).filter(Boolean));

  return {
    loja: { nome: nomeLoja, logo },
    config: {
      titulo: config.title,
      subtitulo: config.subtitle,
      rodape: config.footerText,
      layout: config.layout,
      colunas: config.columns,
      corPrimaria: config.primaryColor,
      corDestaque: config.accentColor,
      mostrarLogo: Boolean(logo),
      mostrarBusca: config.showSearch,
      mostrarFiltroCategoria: config.showCategoryFilter,
      mostrarFiltroSubcategoria: config.showSubcategoryFilter,
      mostrarImagens: config.showImages,
      mostrarPrecos: config.showPrices,
      mostrarEstoque: config.stockDisplay !== 'hidden',
      whatsapp: podeWhatsapp && config.whatsappEnabled ? apenasDigitos(config.whatsapp) : '',
      mensagemWhatsapp: config.whatsappMessage,
      pausado: config.paused,
      mensagemPausa: config.pausedMessage,
      comoComprar: config.howToBuy,
      pedidosAtivos: podePedidos && config.ordersEnabled && !config.paused,
      mostrarVariacoes: config.showVariants,
      zapPreco: config.whatsappIncludePrice,
      zapOpcoes: config.whatsappIncludeOptions,
      zapImagem: config.whatsappIncludeImage,
      zapLink: config.whatsappIncludeLink,
    },
    categorias: ((categorias.data ?? []) as { id: string; name: string }[]).filter((item) => usadas.has(item.id)),
    subcategorias: ((subcategorias.data ?? []) as { id: string; category_id: string; name: string }[])
      .filter((item) => usadasSub.has(item.id))
      .map((item) => ({ id: item.id, categoriaId: item.category_id, name: item.name })),
    itens: itens.map((item) => {
      const { criadoEm, ...publico } = item;

      void criadoEm;

      return publico;
    }),
  };
}
