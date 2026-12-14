import { NextResponse, type NextRequest } from "next/server";

// /<loja>/catalogo/<endereço> leva ao endereço público do catálogo.
export async function GET(req: NextRequest, contexto: { params: Promise<{ loja: string; endereco: string }> }) {
  const { endereco } = await contexto.params;

  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(endereco)) {
    return new NextResponse("Catálogo não encontrado.", { status: 404 });
  }

  const destino = new URL(`/catalogo/${endereco}`, req.url);

  destino.search = req.nextUrl.search;

  return NextResponse.redirect(destino, 307);
}
