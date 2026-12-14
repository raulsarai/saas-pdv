export type WhatsAppConfig = {
  baseUrl: string;
  instance: string;
  apiKey: string;
};

export function normalizarTelefone(bruto: string) {
  const digitos = (bruto ?? '').replace(/\D/g, '');

  if (!digitos) return '';
  if (digitos.length <= 11) return `55${digitos}`;
  return digitos;
}

export async function enviarTexto(config: WhatsAppConfig, numero: string, texto: string) {
  const base = config.baseUrl.replace(/\/+$/, '');
  const destino = normalizarTelefone(numero);

  if (!base || !config.instance || !config.apiKey) {
    throw new Error('Configuração da Evolution incompleta.');
  }

  if (!destino) {
    throw new Error('Telefone inválido.');
  }

  const resposta = await fetch(`${base}/message/sendText/${encodeURIComponent(config.instance)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: config.apiKey,
    },
    body: JSON.stringify({
      number: destino,
      text: texto,
      delay: 1200,
      linkPreview: false,
    }),
  });

  const dados = (await resposta.json().catch(() => ({}))) as {
    key?: { id?: string };
    message?: string;
    error?: string;
  };

  if (!resposta.ok) {
    throw new Error(dados.message ?? dados.error ?? 'Evolution recusou o envio.');
  }

  return { id: dados.key?.id ?? null };
}

export async function testarConexao(config: WhatsAppConfig) {
  const base = config.baseUrl.replace(/\/+$/, '');
  const resposta = await fetch(`${base}/instance/connectionState/${encodeURIComponent(config.instance)}`, {
    headers: { apikey: config.apiKey },
  });

  if (!resposta.ok) {
    return { ok: false, mensagem: `HTTP ${resposta.status}` };
  }

  const dados = (await resposta.json()) as { instance?: { state?: string } };
  return { ok: dados.instance?.state === 'open', mensagem: dados.instance?.state ?? 'desconhecido' };
}
