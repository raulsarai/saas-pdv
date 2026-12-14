import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cliente: SupabaseClient | null = null;

// Cliente com a chave de serviço: só pode ser usado no servidor (rotas e páginas públicas).
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  if (!url || !chave) return null;

  if (!cliente) {
    cliente = createClient(url, chave, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return cliente;
}
