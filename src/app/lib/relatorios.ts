export const moeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const percentual = (valor: number) => valor.toFixed(1).replace(".", ",") + "%";

export function isoHoje() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function somarDias(iso: string, dias: number) {
  const data = new Date(iso + "T12:00:00Z");

  data.setUTCDate(data.getUTCDate() + dias);

  return data.toISOString().slice(0, 10);
}

export function primeiroDoMes(iso: string) {
  return iso.slice(0, 8) + "01";
}

export function dataLocal(dataHora: string) {
  return new Date(dataHora).toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
}

export function formatarData(iso: string) {
  return iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4);
}

export function baixarCsv(
  nome: string,
  cabecalhos: string[],
  linhas: (string | number)[][],
) {
  const celula = (valor: string | number) => {
    const texto =
      typeof valor === "number" ? String(valor).replace(".", ",") : String(valor);

    return '"' + texto.replace(/"/g, '""') + '"';
  };

  const conteudo = [cabecalhos, ...linhas]
    .map((linha) => linha.map(celula).join(";"))
    .join("\r\n");
  const blob = new Blob(["\ufeff" + conteudo], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = nome + "-" + isoHoje() + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
