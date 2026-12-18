// Gerador mínimo de arquivo ZIP (sem compressão), suficiente para entregar CSVs.

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);

  for (let n = 0; n < 256; n += 1) {
    let c = n;

    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }

    tabela[n] = c >>> 0;
  }

  return tabela;
})();

function crc32(dados: Uint8Array) {
  let c = 0xffffffff;

  for (let i = 0; i < dados.length; i += 1) {
    c = TABELA_CRC[(c ^ dados[i]) & 0xff] ^ (c >>> 8);
  }

  return (c ^ 0xffffffff) >>> 0;
}

export function criarZip(arquivos: { nome: string; conteudo: string }[]): Uint8Array {
  const codificador = new TextEncoder();
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const data = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();

  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let deslocamento = 0;

  for (const arquivo of arquivos) {
    const nome = codificador.encode(arquivo.nome);
    const dados = codificador.encode(arquivo.conteudo);
    const crc = crc32(dados);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, hora, true);
    local.setUint16(12, data, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    local.setUint16(28, 0, true);

    partes.push(new Uint8Array(local.buffer), nome, dados);

    const entrada = new DataView(new ArrayBuffer(46));
    entrada.setUint32(0, 0x02014b50, true);
    entrada.setUint16(4, 20, true);
    entrada.setUint16(6, 20, true);
    entrada.setUint16(8, 0x0800, true);
    entrada.setUint16(10, 0, true);
    entrada.setUint16(12, hora, true);
    entrada.setUint16(14, data, true);
    entrada.setUint32(16, crc, true);
    entrada.setUint32(20, dados.length, true);
    entrada.setUint32(24, dados.length, true);
    entrada.setUint16(28, nome.length, true);
    entrada.setUint16(30, 0, true);
    entrada.setUint16(32, 0, true);
    entrada.setUint16(34, 0, true);
    entrada.setUint16(36, 0, true);
    entrada.setUint32(38, 0, true);
    entrada.setUint32(42, deslocamento, true);

    central.push(new Uint8Array(entrada.buffer), nome);

    deslocamento += 30 + nome.length + dados.length;
  }

  const tamanhoCentral = central.reduce((soma, parte) => soma + parte.length, 0);

  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(4, 0, true);
  fim.setUint16(6, 0, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true);
  fim.setUint32(16, deslocamento, true);
  fim.setUint16(20, 0, true);

  const todos = [...partes, ...central, new Uint8Array(fim.buffer)];
  const total = todos.reduce((soma, parte) => soma + parte.length, 0);
  const resultado = new Uint8Array(total);
  let posicao = 0;

  for (const parte of todos) {
    resultado.set(parte, posicao);
    posicao += parte.length;
  }

  return resultado;
}

function celula(valor: unknown) {
  if (valor === null || valor === undefined) return '';

  const texto = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);

  return /[",\r\n;]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
}

// CSV com BOM e separador ";" para abrir direto no Excel em português.
export function paraCsv(linhas: Record<string, unknown>[]) {
  if (linhas.length === 0) return '\ufeff';

  const colunas: string[] = [];

  for (const linha of linhas) {
    for (const chave of Object.keys(linha)) {
      if (!colunas.includes(chave)) colunas.push(chave);
    }
  }

  const cabecalho = colunas.join(';');
  const corpo = linhas.map((linha) => colunas.map((coluna) => celula(linha[coluna])).join(';'));

  return '\ufeff' + [cabecalho, ...corpo].join('\r\n') + '\r\n';
}
