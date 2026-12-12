"use client";

export type ConfigImpressora = {
  conexao: "usb" | "serial";
  vendorId: string;
  productId: string;
  baudRate: number;
  largura: 58 | 80;
  pinoGaveta: 0 | 1;
};

const CHAVE = "beleza-impressora-v1";

export const impressoraPadrao: ConfigImpressora = {
  conexao: "usb",
  vendorId: "0x0416",
  productId: "0x5011",
  baudRate: 9600,
  largura: 80,
  pinoGaveta: 0,
};

export function carregarImpressora(): ConfigImpressora {
  if (typeof window === "undefined") return impressoraPadrao;

  try {
    const bruto = localStorage.getItem(CHAVE);

    return bruto ? { ...impressoraPadrao, ...JSON.parse(bruto) } : impressoraPadrao;
  } catch {
    return impressoraPadrao;
  }
}

export function salvarImpressora(config: ConfigImpressora) {
  localStorage.setItem(CHAVE, JSON.stringify(config));
  window.dispatchEvent(new Event("impressora-salva"));
}

function numero(valor: string) {
  const limpo = valor.trim().toLowerCase().replace(/^0x/, "");
  const convertido = Number.parseInt(limpo, 16);

  return Number.isFinite(convertido) ? convertido : 0;
}

function paraBytes(texto: string) {
  return new TextEncoder().encode(texto);
}

let usbAberta: { dispositivo: any; interfaceNum: number } | null = null;

export async function conectarUsb(config: ConfigImpressora) {
  const usb = (navigator as any).usb;

  if (!usb) throw new Error("Este navegador não suporta WebUSB. Use Chrome ou Edge no desktop.");

  const vendorId = numero(config.vendorId);
  const productId = numero(config.productId);
  const filtros = vendorId && productId ? [{ vendorId, productId }] : [];

  const dispositivo = await usb.requestDevice({ filters: filtros });

  await dispositivo.open();

  if (!dispositivo.configuration) await dispositivo.selectConfiguration(1);

  const interfaceNum = dispositivo.configuration.interfaces[0].interfaceNumber;

  await dispositivo.claimInterface(interfaceNum);

  usbAberta = { dispositivo, interfaceNum };

  return `Conectado: ${dispositivo.productName ?? "impressora USB"}`;
}

async function enviarUsb(dados: Uint8Array) {
  if (!usbAberta) throw new Error("Conecte a impressora USB primeiro.");

  const { dispositivo, interfaceNum } = usbAberta;
  const alternates = dispositivo.configuration.interfaces.find(
    (item: any) => item.interfaceNumber === interfaceNum,
  );

  const endpoint = alternates.alternate.endpoints.find((item: any) => item.direction === "out");

  if (!endpoint) throw new Error("A impressora não expõe uma saída USB utilizável.");

  await dispositivo.transferOut(endpoint.endpointNumber, dados);
}

let portaSerial: any = null;

export async function conectarSerial(config: ConfigImpressora) {
  const serial = (navigator as any).serial;

  if (!serial) throw new Error("Este navegador não suporta WebSerial. Use Chrome ou Edge no desktop.");

  portaSerial = await serial.requestPort();
  await portaSerial.open({ baudRate: config.baudRate });

  return "Porta serial conectada";
}

async function enviarSerial(dados: Uint8Array, config: ConfigImpressora) {
  const serial = (navigator as any).serial;

  if (!serial) throw new Error("WebSerial indisponível neste navegador.");

  let porta = portaSerial;

  if (!porta) {
    porta = await serial.requestPort();
    await porta.open({ baudRate: config.baudRate });
    portaSerial = porta;
  }

  const escritor = porta.writable.getWriter();

  await escritor.write(dados);
  escritor.releaseLock();
}

async function enviar(dados: Uint8Array, config: ConfigImpressora) {
  if (config.conexao === "usb") return enviarUsb(dados);

  return enviarSerial(dados, config);
}

export function comandoGaveta(pino: 0 | 1) {
  return new Uint8Array([0x1b, 0x40, 0x1b, 0x70, pino, 0x19, 0xfa]);
}

export async function abrirGaveta(config: ConfigImpressora) {
  await enviar(comandoGaveta(config.pinoGaveta), config);
}

export async function imprimirTeste(config: ConfigImpressora) {
  const largura = config.largura === 58 ? 32 : 48;
  const linha = "-".repeat(largura);
  const texto = [
    "TESTE DE IMPRESSAO",
    linha,
    "Se esta linha apareceu,",
    "a conexao esta correta.",
    linha,
    `Largura: ${config.largura} mm`,
    `Conexao: ${config.conexao.toUpperCase()}`,
    linha,
    "",
    "",
    "",
  ].join("\n");

  const corte = new Uint8Array([0x1b, 0x40, ...paraBytes(texto), 0x1d, 0x56, 0x42, 0x00]);

  await enviar(corte, config);
}

export function suportaImpressaoDireta() {
  if (typeof navigator === "undefined") return false;

  return Boolean((navigator as any).usb || (navigator as any).serial);
}
