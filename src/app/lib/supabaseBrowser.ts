import { createClient } from "./supabase/client";

type ClienteSupabase = ReturnType<typeof createClient>;

let instancia: ClienteSupabase | null = null;

function obterCliente(): ClienteSupabase {
  if (!instancia) instancia = createClient();
  return instancia;
}

export const supabaseBrowser = new Proxy({} as ClienteSupabase, {
  get(_alvo, propriedade) {
    const cliente = obterCliente();
    const valor = Reflect.get(cliente, propriedade);

    return typeof valor === "function" ? valor.bind(cliente) : valor;
  },
});
