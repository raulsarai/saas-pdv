export function canonico(valor: unknown, ignorar: string[] = []): unknown {
  if (Array.isArray(valor)) {
    return valor.map((item) => canonico(item, ignorar));
  }

  if (valor && typeof valor === "object") {
    const origem = valor as Record<string, unknown>;
    const saida: Record<string, unknown> = {};

    Object.keys(origem)
      .sort()
      .forEach((chave) => {
        if (ignorar.includes(chave)) return;

        const interno = canonico(origem[chave], ignorar);

        if (interno === undefined || interno === null || interno === "") return;
        if (Array.isArray(interno) && interno.length === 0) return;

        if (
          typeof interno === "object" &&
          !Array.isArray(interno) &&
          Object.keys(interno as object).length === 0
        ) {
          return;
        }

        saida[chave] = interno;
      });

    return saida;
  }

  return valor;
}

export function assinaturaCanonica(valor: unknown, ignorar: string[] = []) {
  return JSON.stringify(canonico(valor, ignorar));
}

function primeiraDiferenca(a: unknown, b: unknown, caminho = ""): string {
  if (JSON.stringify(a) === JSON.stringify(b)) return "";

  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    Array.isArray(a) === Array.isArray(b)
  ) {
    const chaves = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);

    for (const chave of chaves) {
      const interna = primeiraDiferenca(
        (a as Record<string, unknown>)[chave],
        (b as Record<string, unknown>)[chave],
        caminho ? caminho + "." + chave : chave,
      );

      if (interna) return interna;
    }
  }

  return (
    (caminho || "(raiz)") +
    " -> local: " +
    JSON.stringify(a) +
    " | servidor: " +
    JSON.stringify(b)
  );
}

let ultimoRegistro = "";

export function produtosMudaram(atual: unknown[], enviadoJson: string) {
  if (!enviadoJson) return atual.length > 0;

  let enviado: unknown;

  try {
    enviado = JSON.parse(enviadoJson);
  } catch {
    return true;
  }

  const ignorar = ["estoque"];
  const a = canonico(atual, ignorar);
  const b = canonico(enviado, ignorar);

  if (JSON.stringify(a) === JSON.stringify(b)) return false;

  const diferenca = primeiraDiferenca(a, b);

  if (diferenca !== ultimoRegistro) {
    ultimoRegistro = diferenca;
    console.warn("[pendências] Produtos diferem do servidor em:", diferenca);
  }

  return true;
}
