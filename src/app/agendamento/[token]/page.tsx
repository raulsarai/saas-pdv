import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

export const instant = false;
import GerenciarAgendamento from '../../components/publico/GerenciarAgendamento';
import { gerenciarPorToken } from '@/server/modules/public-agenda';


export const metadata: Metadata = {
  title: 'Meu agendamento',
  robots: { index: false, follow: false },
};

export default async function GerenciarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dados = await gerenciarPorToken(token).catch(() => null);

  if (!dados) notFound();

  return <GerenciarAgendamento token={token} dados={dados} />;
}
