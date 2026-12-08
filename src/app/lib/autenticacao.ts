export type Sessao = {
  email: string;
  nome: string;
  tenantId: string;
  criadaEm: number;
};

export type TemaLogin = {
  nome: string;
  slogan: string;
  logo: string;
  cores: Record<string, string>;
  corTextoCampos: string;
  corFundo: string;
  cabecalhoGradiente: boolean;
  cantos: "reto" | "padrao" | "arredondado";
};

export type ResultadoLogin =
  | { ok: true; sessao: Sessao }
  | { ok: false; erro: string };

const CHAVE_SESSAO = "beleza-sessao-v1";
const CHAVE_CONFIG = "beleza-config-v6";
const DURACAO_SESSAO_MS = 1000 * 60 * 60 * 12;

export const MOSTRAR_ACESSO_TESTE = true;

export const ACESSO_TESTE = {
  email: "admin@teste.com",
  senha: "Admin@123",
};

const usuariosTeste = [
  {
    email: ACESSO_TESTE.email,
    senha: ACESSO_TESTE.senha,
    nome: "Administrador",
    tenantId: "demo",
  },
];

export function identificarTenant(): string {
  if (typeof window === "undefined") return "demo";

  const host = window.location.hostname;

  if (/^\d+(\.\d+){3}$/.test(host)) return "demo";

  const partes = host.split(".");

  return partes.length > 2 ? partes[0] : "demo";
}

export async function autenticar(
  email: string,
  senha: string
): Promise<ResultadoLogin> {
  await new Promise((resolver) => setTimeout(resolver, 400));

  const emailNormalizado = email.trim().toLowerCase();

  const usuario = usuariosTeste.find(
    (item) => item.email === emailNormalizado && item.senha === senha
  );

  if (!usuario) {
    return { ok: false, erro: "E-mail ou senha incorretos." };
  }

  return {
    ok: true,
    sessao: {
      email: usuario.email,
      nome: usuario.nome,
      tenantId: usuario.tenantId,
      criadaEm: Date.now(),
    },
  };
}

export function salvarSessao(sessao: Sessao, manterConectado: boolean) {
  const destino = manterConectado ? localStorage : sessionStorage;
  const outro = manterConectado ? sessionStorage : localStorage;

  outro.removeItem(CHAVE_SESSAO);
  destino.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
}

export function carregarSessao(): Sessao | null {
  for (const armazenamento of [sessionStorage, localStorage]) {
    const bruto = armazenamento.getItem(CHAVE_SESSAO);

    if (!bruto) continue;

    try {
      const sessao = JSON.parse(bruto) as Sessao;

      if (Date.now() - sessao.criadaEm < DURACAO_SESSAO_MS) return sessao;
    } catch {
      // sessão corrompida: ignora e segue para o login
    }

    armazenamento.removeItem(CHAVE_SESSAO);
  }

  return null;
}

export function encerrarSessao() {
  sessionStorage.removeItem(CHAVE_SESSAO);
  localStorage.removeItem(CHAVE_SESSAO);
}

export function carregarTemaLogin(): TemaLogin {
  const padrao: TemaLogin = {
    nome: "Minha Loja de Beleza",
    slogan: "Precificação, estoque e vendas em um só lugar",
    logo: "",
    cores: {},
    corTextoCampos: "#5e6278",
    corFundo: "",
    cabecalhoGradiente: true,
    cantos: "padrao",
  };

  try {
    const bruto = localStorage.getItem(CHAVE_CONFIG);

    if (!bruto) return padrao;

    const config = JSON.parse(bruto);

    return {
      nome: config.empresa?.nome || padrao.nome,
      slogan: config.empresa?.slogan ?? padrao.slogan,
      logo: config.empresa?.logo ?? "",
      cores: config.aparencia?.cores ?? {},
      corTextoCampos: config.aparencia?.corTextoCampos || padrao.corTextoCampos,
      corFundo: config.aparencia?.corFundo ?? "",
      cabecalhoGradiente: config.aparencia?.cabecalhoGradiente ?? true,
      cantos: config.aparencia?.cantos ?? "padrao",
    };
  } catch {
    return padrao;
  }
}