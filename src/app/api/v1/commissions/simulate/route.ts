import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/server/http/with-auth';
import { simularComissao, simulacaoSchema } from '@/server/modules/commission-simulate';

export const POST = withAuth(['owner', 'manager', 'cashier'], async (req: NextRequest, ctx) => {
  const corpo = await req.json().catch(() => null);
  const entrada = simulacaoSchema.safeParse(corpo);

  if (!entrada.success) {
    return NextResponse.json({ liberado: false, total: 0, linhas: [] });
  }

  return NextResponse.json(await simularComissao(ctx, entrada.data));
});
