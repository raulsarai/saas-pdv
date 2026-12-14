type Registro = { contagem: number; reinicia: number };

const baldes = new Map<string, Registro>();

// Limite simples em memória, por instância. Serve para conter abuso básico;
// não substitui um limite distribuído em produção.
export function limitar(chave: string, maximo: number, janelaMs: number) {
  const agora = Date.now();
  const atual = baldes.get(chave);

  if (!atual || atual.reinicia <= agora) {
    baldes.set(chave, { contagem: 1, reinicia: agora + janelaMs });
    return true;
  }

  atual.contagem += 1;

  return atual.contagem <= maximo;
}

export function ipDaRequisicao(req: Request) {
  const cabecalhos = req.headers;
  const encaminhado = cabecalhos.get('x-forwarded-for')?.split(',')[0]?.trim();

  return encaminhado || cabecalhos.get('x-real-ip') || 'desconhecido';
}
