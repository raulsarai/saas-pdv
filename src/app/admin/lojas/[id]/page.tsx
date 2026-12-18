import type { Metadata } from 'next';
import RaioX from './RaioX';

export const instant = false;

export const metadata: Metadata = {
  title: 'Raio-X da loja',
  robots: { index: false, follow: false },
};

export default async function PaginaRaioX({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return <RaioX tenantId={id} />;
}
