import { asaasBase } from '@/server/asaas';
import { adminClient } from '@/server/supabase-admin';

export type EstadoServico = {
  estado: 'ok' | 'falha' | 'nao_configurado';
  ms: number | null;
  detalhe?: string;
};

export async function verificarBanco(): Promise<EstadoServico> {
  const admin = adminClient();

  if (!admin) return { estado: 'nao_configurado', ms: null, detalhe: 'Chave de serviço ausente' };

  const inicio = Date.now();
  const { error } = await admin.from('plans').select('id', { head: true, count: 'exact' }).limit(1);

  if (error) return { estado: 'falha', ms: Date.now() - inicio, detalhe: error.message };

  return { estado: 'ok', ms: Date.now() - inicio };
}

export async function verificarAsaas(): Promise<EstadoServico> {
  const chave = process.env.ASAAS_API_KEY?.trim();

  if (!chave) return { estado: 'nao_configurado', ms: null, detalhe: 'ASAAS_API_KEY ausente' };

  const inicio = Date.now();
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 6000);

  try {
    const resposta = await fetch(asaasBase + '/customers?limit=1', {
      headers: { access_token: chave },
      cache: 'no-store',
      signal: controle.signal,
    });

    const ms = Date.now() - inicio;

    if (!resposta.ok) return { estado: 'falha', ms, detalhe: 'HTTP ' + resposta.status };

    return { estado: 'ok', ms };
  } catch (erro) {
    return {
      estado: 'falha',
      ms: Date.now() - inicio,
      detalhe: erro instanceof Error && erro.name === 'AbortError' ? 'Sem resposta em 6 segundos' : 'Sem conexão',
    };
  } finally {
    clearTimeout(limite);
  }
}
