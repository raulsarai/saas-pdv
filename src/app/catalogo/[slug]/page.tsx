import { Suspense, cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import CatalogoPublico from '../../components/publico/CatalogoPublico';
import { dadosCatalogoPublico } from '@/server/modules/public-catalog';

export const instant = false;

type Parametros = { params: Promise<{ slug: string }> };
type Props = Parametros & { searchParams: Promise<{ produto?: string }> };

const buscar = cache(async (slug: string) => {
  return dadosCatalogoPublico(slug).catch((erro) => {
    console.error('catalogo-publico:', erro);

    return null;
  });
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { produto } = await searchParams;
  const dados = await buscar(slug);

  if (!dados) return { title: 'Catálogo' };

  const item = produto ? dados.itens.find((candidato) => candidato.id === produto) : undefined;

  if (item) {
    const preco =
      dados.config.mostrarPrecos && item.preco > 0
        ? ` · ${item.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`
        : '';
    const titulo = `${item.nome} - ${dados.loja.nome}`;
    const descricao = `${item.nome}${preco}. Veja no catálogo de ${dados.loja.nome}.`;
    const imagem = item.imagens[0];

    return {
      title: titulo,
      description: descricao,
      openGraph: { title: titulo, description: descricao, images: imagem ? [{ url: imagem }] : undefined },
    };
  }

  return {
    title: dados.config.titulo || `Catálogo - ${dados.loja.nome}`,
    description: dados.config.subtitulo || `Veja os produtos de ${dados.loja.nome}.`,
  };
}

async function Conteudo({ params }: Parametros) {
  const { slug } = await params;
  const dados = await buscar(slug);

  if (!dados) notFound();

  return (
    <CatalogoPublico
      slug={slug}
      loja={dados.loja}
      config={dados.config}
      categorias={dados.categorias}
      subcategorias={dados.subcategorias}
      itens={dados.itens}
    />
  );
}

export default function PaginaCatalogo({ params, searchParams }: Props) {
  void searchParams;

  return (
    <Suspense fallback={<p className="p-8 text-center text-sm text-slate-500">Carregando catálogo…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}
