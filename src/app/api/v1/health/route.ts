import { createServerSupabaseClient } from '@/app/(app)/lib/supabase/server';

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from('tenants').select('id').limit(1);

  if (error) {
    return Response.json(
      { status: 'degraded', db: 'unreachable', timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }

  return Response.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
}
