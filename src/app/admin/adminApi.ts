export async function api<T>(url: string, corpo?: unknown): Promise<T> {
  const resposta = await fetch(
    url,
    corpo === undefined
      ? { cache: "no-store" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) },
  );

  const json = await resposta.json().catch(() => null);

  if (!resposta.ok) throw new Error(json?.message ?? "Não foi possível concluir.");

  return json as T;
}

export const brl = (valor: number | null | undefined) =>
  Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataBr = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

export const dataHoraBr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
