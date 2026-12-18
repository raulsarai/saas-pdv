import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/server/http/with-auth';
import { relatorioAvancado } from '@/server/modules/advanced-reports';

export const GET = withAuth(['owner', 'manager'], async (req: NextRequest, ctx) => {
  const bruto = Number(new URL(req.url).searchParams.get('dias') ?? 30);
  const dias = [7, 30, 90, 180].includes(bruto) ? bruto : 30;

  return NextResponse.json(await relatorioAvancado(ctx, dias));
});
