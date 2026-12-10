import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';

const imagem = z.string().max(900_000).default('');

const subcategoriaSchema = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1).max(120),
  imagem,
});

const categoriaSchema = z.object({
  id: z.string().uuid(),
  nome: z.string().trim().min(1).max(120),
  imagem,
  subcategorias: z.array(subcategoriaSchema).max(200),
});

const atributoSchema = z.object({
  id: z.string().min(1).max(64),
  nome: z.string().trim().min(1).max(60),
  opcoes: z.array(z.string().trim().min(1).max(60)).max(500),
  padrao: z.boolean().optional().default(false),
});

export const catalogSchema = z.object({
  categorias: z.array(categoriaSchema).max(200),
  atributos: z.array(atributoSchema).max(100),
});

export type CatalogInput = z.infer<typeof catalogSchema>;

type SubcategoriaRow = {
  id: string;
  name: string;
  image_url: string | null;
  sort_order: number;
};

type CategoriaRow = {
  id: string;
  name: string;
  image_url: string | null;
  sort_order: number;
  subcategories: SubcategoriaRow[] | null;
};

type AtributoRow = {
  id: string;
  name: string;
  sort_order: number;
  attribute_options: { value: string; sort_order: number }[] | null;
};

export async function getCatalog(ctx: AuthContext) {
  const [categoriasRes, atributosRes] = await Promise.all([
    ctx.supabase
      .from('categories')
      .select('id, name, image_url, sort_order, subcategories(id, name, image_url, sort_order)')
      .eq('tenant_id', ctx.tenantId)
      .order('sort_order', { ascending: true }),
    ctx.supabase
      .from('attributes')
      .select('id, name, sort_order, attribute_options(value, sort_order)')
      .eq('tenant_id', ctx.tenantId)
      .order('sort_order', { ascending: true }),
  ]);

  if (categoriasRes.error || atributosRes.error) {
    console.error(
      JSON.stringify({
        level: 'ERROR',
        requestId: ctx.requestId,
        where: 'getCatalog',
        categorias: categoriasRes.error?.message,
        atributos: atributosRes.error?.message,
      })
    );
    throw new ApiError(500, 'CATALOG_READ_FAILED', 'Não foi possível ler o catálogo.');
  }

  const categorias = ((categoriasRes.data ?? []) as CategoriaRow[]).map((categoria) => ({
    id: categoria.id,
    nome: categoria.name,
    imagem: categoria.image_url ?? '',
    subcategorias: [...(categoria.subcategories ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((sub) => ({
        id: sub.id,
        nome: sub.name,
        imagem: sub.image_url ?? '',
      })),
  }));

  const atributos = ((atributosRes.data ?? []) as AtributoRow[]).map((atributo) => ({
    id: atributo.id,
    nome: atributo.name,
    opcoes: [...(atributo.attribute_options ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((opcao) => opcao.value),
  }));

  return {
    vazio: categorias.length === 0 && atributos.length === 0,
    categorias,
    atributos,
  };
}

export async function saveCatalog(ctx: AuthContext, input: CatalogInput) {
  const { error } = await ctx.supabase.rpc('replace_catalog', {
    p_tenant_id: ctx.tenantId,
    p_categories: input.categorias,
    p_attributes: input.atributos,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Sem permissão para alterar o catálogo.');
    }

    console.error(
      JSON.stringify({
        level: 'ERROR',
        requestId: ctx.requestId,
        where: 'saveCatalog',
        message: error.message,
      })
    );
    throw new ApiError(400, 'CATALOG_SAVE_FAILED', error.message);
  }
}
