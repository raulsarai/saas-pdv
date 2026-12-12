import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../lib/supabase/server";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("branding_publico");

  const cabecalhos = { "Cache-Control": "no-store, max-age=0" };

  if (error || !data) {
    return NextResponse.json({ empresa: {}, aparencia: {}, login: {} }, { headers: cabecalhos });
  }

  return NextResponse.json(data, { headers: cabecalhos });
}
