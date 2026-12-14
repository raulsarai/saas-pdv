import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

export const instant = false;
import AgendamentoPublico from '../../components/publico/AgendamentoPublico';
import { dadosPublicos } from '@/server/modules/public-agenda';


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const dados = await dadosPublicos(slug).catch((erro) => { console.error("agenda-publica:", erro); return null; });

  if (!dados) return { title: 'Agendamento online' };

  return {
    title: `Agendar - ${dados.loja.nome}`,
    description: dados.loja.boasVindas || `Agende seu horário em ${dados.loja.nome}.`,
  };
}

export default async function PaginaPublica({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dados = await dadosPublicos(slug).catch((erro) => { console.error("agenda-publica:", erro); return null; });

  if (!dados) notFound();

  return (
    <AgendamentoPublico
      slug={slug}
      loja={{
        nome: dados.loja.nome,
        logo: dados.loja.logo,
        endereco: dados.loja.endereco,
        telefone: dados.loja.telefone,
        boasVindas: dados.loja.boasVindas,
      }}
      categorias={dados.categorias}
      servicos={dados.servicos}
      profissionais={dados.profissionais}
    />
  );
}
