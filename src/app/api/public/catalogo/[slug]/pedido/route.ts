import { NextResponse } from 'next/server';
import { ipDaRequisicao, limitar } from '@/server/modules/public-rate-limit';
import { criarPedidoPublico, pedidoPublicoSchema, PedidoErro } from '@/server/modules/catalog-orders';
import { recursoLiberadoPorSlug } from '@/server/modules/plan-guard';

export async function POST(req: Request, contexto: { params: Promise<{ slug: string }> }) {
  if (!limitar(`pedido:${ipDaRequisicao(req)}`, 5, 60_000)) {
    return NextResponse.json({ message: 'Muitas tentativas. Aguarde um minuto e tente de novo.' }, { status: 429 });
  }

  const { slug } = await contexto.params;
  const corpo = await req.json().catch(() => null);
  const parsed = pedidoPublicoSchema.safeParse(corpo);

  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
  }

  if (parsed.data.website) {
    return NextResponse.json({ message: 'Não foi possível enviar o pedido. Recarregue a página e tente novamente.' }, { status: 400 });
  }

  if (!(await recursoLiberadoPorSlug(slug, 'catalogo.pedidos'))) {
    return NextResponse.json({ message: 'Este catálogo não está recebendo pedidos no momento.' }, { status: 403 });
  }

  try {
    const pedido = await criarPedidoPublico(slug, parsed.data);

    return NextResponse.json({ numero: pedido.number, token: pedido.token, total: pedido.total }, { status: 201 });
  } catch (erro) {
    if (erro instanceof PedidoErro) {
      return NextResponse.json({ message: erro.message }, { status: erro.status });
    }

    console.error('pedido-publico:', erro);

    return NextResponse.json({ message: 'Não foi possível enviar o pedido.' }, { status: 500 });
  }
}
