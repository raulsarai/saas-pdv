import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/server/http/with-auth';
import { importarPlanilha, importarPlanilhaSchema } from '@/server/modules/import-products';

export const POST = withAuth(['owner', 'manager'], async (req: NextRequest, ctx) => {
  const corpo = await req.json().catch(() => null);
  const entrada = importarPlanilhaSchema.safeParse(corpo);

  if (!entrada.success) {
    return NextResponse.json(
      { message: 'Planilha inválida. Confira SKU e valores.' },
      { status: 422 },
    );
  }

  return NextResponse.json(await importarPlanilha(ctx, entrada.data));
});
