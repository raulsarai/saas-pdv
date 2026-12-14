import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/server/supabase-admin";

// /<loja>/catalogo leva ao endereço público do catálogo da loja (redirecionamento HTTP, sem passar pela tela).
export async function GET(req: NextRequest, contexto: { params: Promise<{ loja: string }> }) {
  const { loja } = await contexto.params;
  const admin = adminClient();

  if (!admin || !/^[a-z0-9-]{1,40}$/.test(loja)) {
    return new NextResponse("Catálogo não encontrado.", { status: 404 });
  }

  const { data } = await admin
    .from("catalog_settings")
    .select("public_slug, tenant:tenants!inner(slug)")
    .eq("tenant.slug", loja)
    .eq("enabled", true)
    .maybeSingle();

  const endereco = (data as { public_slug: string | null } | null)?.public_slug;

  if (!endereco) return new NextResponse("Catálogo não encontrado.", { status: 404 });

  const destino = new URL(`/catalogo/${endereco}`, req.url);

  destino.search = req.nextUrl.search;

  return NextResponse.redirect(destino, 307);
}
