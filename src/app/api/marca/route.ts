import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../lib/supabase/server";

const SLUG = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

export async function GET(req: Request) {
  const supabase = await createServerSupabaseClient();
  const cabecalhos = { "Cache-Control": "no-store, max-age=0" };
  const loja = new URL(req.url).searchParams.get("loja");

  if (loja) {
    if (!SLUG.test(loja)) return NextResponse.json({}, { status: 404, headers: cabecalhos });

    const { data, error } = await supabase.rpc("branding_publico_loja", { p_slug: loja });

    if (error || !data) return NextResponse.json({}, { status: 404, headers: cabecalhos });

    return NextResponse.json(data, { headers: cabecalhos });
  }

  const { data, error } = await supabase.rpc("branding_publico");

  if (error || !data) {
    return NextResponse.json({ empresa: {}, aparencia: {}, login: {} }, { headers: cabecalhos });
  }

  return NextResponse.json(data, { headers: cabecalhos });
}
