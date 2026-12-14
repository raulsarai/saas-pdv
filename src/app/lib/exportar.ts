export type TipoColuna = "texto" | "inteiro" | "moeda" | "percentual";

export type ColunaExportacao = {
  titulo: string;
  tipo?: TipoColuna;
};

export type CelulaExportacao = string | number | null | undefined;

export type DadosExportacao = {
  arquivo: string;
  titulo: string;
  empresa?: string;
  periodo?: string;
  resumo?: { rotulo: string; valor: string }[];
  colunas: ColunaExportacao[];
  linhas: CelulaExportacao[][];
  total?: CelulaExportacao[];
};

const moedaBr = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function numeroCsv(valor: number, casas: number) {
  return valor.toFixed(casas).replace(".", ",");
}

export function celulaCsv(valor: CelulaExportacao, tipo: TipoColuna) {
  if (valor === null || valor === undefined || valor === "") return "";

  let texto: string;

  if (typeof valor === "number") {
    texto = tipo === "inteiro" ? String(Math.round(valor)) : numeroCsv(valor, 2);
  } else {
    texto = valor;
  }

  if (/^[=+\-@\t\r]/.test(texto) && tipo === "texto") texto = "'" + texto;

  return /[;"\n\r]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
}

export function celulaPdf(valor: CelulaExportacao, tipo: TipoColuna) {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor !== "number") return valor;
  if (tipo === "moeda") return moedaBr.format(valor);
  if (tipo === "percentual") return numeroCsv(valor, 1) + "%";
  if (tipo === "inteiro") return String(Math.round(valor));

  return numeroCsv(valor, 2);
}

function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function nomeSeguro(nome: string) {
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function exportarCsv(dados: DadosExportacao) {
  const tipos = dados.colunas.map((coluna) => coluna.tipo ?? "texto");
  const linhaCsv = (celulas: CelulaExportacao[]) =>
    celulas.map((valor, indice) => celulaCsv(valor, tipos[indice] ?? "texto")).join(";");

  const cabecalho = dados.colunas.map((coluna) => celulaCsv(coluna.titulo, "texto")).join(";");
  const corpo = dados.linhas.map(linhaCsv);

  if (dados.total) corpo.push(linhaCsv(dados.total));

  const texto = "\uFEFF" + [cabecalho, ...corpo].join("\r\n") + "\r\n";

  baixarArquivo(new Blob([texto], { type: "text/csv;charset=utf-8" }), nomeSeguro(dados.arquivo) + ".csv");
}

export async function exportarPdf(dados: DadosExportacao) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);

  const paisagem = dados.colunas.length > 6;
  const doc = new jsPDF({ orientation: paisagem ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const largura = doc.internal.pageSize.getWidth();
  const margem = 36;
  const tipos = dados.colunas.map((coluna) => coluna.tipo ?? "texto");

  let y = margem + 8;

  if (dados.empresa) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(dados.empresa, margem, y);
    y += 16;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(30);
  doc.text(dados.titulo, margem, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100);

  if (dados.periodo) {
    doc.text(dados.periodo, margem, y);
    y += 12;
  }

  doc.text("Gerado em " + new Date().toLocaleString("pt-BR"), margem, y);
  y += 14;

  if (dados.resumo && dados.resumo.length > 0) {
    autoTable(doc, {
      startY: y,
      body: dados.resumo.map((item) => [item.rotulo, item.valor]),
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 2 },
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 150 }, 1: { halign: "left" } },
      margin: { left: margem, right: margem },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  }

  const alinhamento = (tipo: TipoColuna) => (tipo === "texto" ? "left" : "right");

  autoTable(doc, {
    startY: y,
    head: [dados.colunas.map((coluna) => coluna.titulo)],
    body: dados.linhas.map((linha) => linha.map((valor, indice) => celulaPdf(valor, tipos[indice] ?? "texto"))),
    foot: dados.total
      ? [dados.total.map((valor, indice) => celulaPdf(valor, tipos[indice] ?? "texto"))]
      : undefined,
    styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
    headStyles: { fillColor: [126, 34, 206], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [241, 245, 249], textColor: 30, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: Object.fromEntries(
      tipos.map((tipo, indice) => [indice, { halign: alinhamento(tipo) as "left" | "right" }]),
    ),
    margin: { left: margem, right: margem, bottom: margem + 10 },
  });

  const paginas = doc.getNumberOfPages();
  const altura = doc.internal.pageSize.getHeight();

  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Página ${pagina} de ${paginas}`, largura - margem, altura - 18, { align: "right" });
  }

  doc.save(nomeSeguro(dados.arquivo) + ".pdf");
}
