import { createHash } from 'node:crypto';
import type { AuthContext } from '@/server/http/with-auth';

const EXTENSOES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const LIMITE_BYTES = 2 * 1024 * 1024;

async function enviarImagem(ctx: AuthContext, dataUrl: string, pasta: string): Promise<string> {
  const encontrado = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);

  if (!encontrado) return '';

  const tipo = encontrado[1].toLowerCase();
  const extensao = EXTENSOES[tipo];

  if (!extensao) return '';

  const bytes = Buffer.from(encontrado[2], 'base64');

  if (bytes.length === 0 || bytes.length > LIMITE_BYTES) return '';

  const hash = createHash('sha256').update(bytes).digest('hex');
  const caminho = `${ctx.tenantId}/${pasta}/${hash}.${extensao}`;

  const { error } = await ctx.supabase.storage
    .from('media')
    .upload(caminho, bytes, { contentType: tipo, upsert: true });

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'enviarImagem', message: error.message })
    );
    throw new Error('Não foi possível enviar a imagem.');
  }

  const { data } = ctx.supabase.storage.from('media').getPublicUrl(caminho);

  return data.publicUrl;
}

export async function converterImagens<T>(ctx: AuthContext, valor: T, pasta: string): Promise<T> {
  if (typeof valor === 'string') {
    if (!valor.startsWith('data:image/')) return valor;

    const url = await enviarImagem(ctx, valor, pasta);

    return (url || '') as unknown as T;
  }

  if (Array.isArray(valor)) {
    return (await Promise.all(valor.map((item) => converterImagens(ctx, item, pasta)))) as unknown as T;
  }

  if (valor && typeof valor === 'object') {
    const entradas = await Promise.all(
      Object.entries(valor as Record<string, unknown>).map(async ([chave, item]) => [
        chave,
        await converterImagens(ctx, item, pasta),
      ])
    );

    return Object.fromEntries(entradas) as T;
  }

  return valor;
}
