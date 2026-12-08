import { carregarConfigLogin } from "./configLogin";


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
  telefone: string;
  email: string;
  site: string;
  instagram: string;
  cores: Record<string, string>;
  corTextoCampos: string;
  corFundo: string;
  cabecalhoGradiente: boolean;
  cantos: "reto" | "padrao" | "arredondado";
};

export type ResultadoLogin =
  | { ok: true; sessao: Sessao }
  | { ok: false; erro: string };

type ConfigTema = {
  empresa: {
    nome: string;
    slogan: string;
    logo: string;
    telefone: string;
    email: string;
    site: string;
    instagram: string;
  };
  aparencia: {
    cores: Record<string, string>;
    corTextoCampos: string;
    corFundo: string;
    cabecalhoGradiente: boolean;
    cantos: "reto" | "padrao" | "arredondado";
  };
};

const CHAVE_SESSAO = "beleza-sessao-v1";
const CHAVE_CONFIG = "beleza-config-v6";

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
  const duracao = carregarConfigLogin().duracaoSessaoHoras * 60 * 60 * 1000;

  for (const armazenamento of [sessionStorage, localStorage]) {
    const bruto = armazenamento.getItem(CHAVE_SESSAO);

    if (!bruto) continue;

    try {
      const sessao = JSON.parse(bruto) as Sessao;

      if (Date.now() - sessao.criadaEm < duracao) return sessao;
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

export function temaDeConfig(config: Partial<ConfigTema> | null): TemaLogin {
  return {
    nome: config?.empresa?.nome || "Minha Loja de Beleza",
    slogan:
      config?.empresa?.slogan ?? "Precificação, estoque e vendas em um só lugar",
    logo: config?.empresa?.logo ?? "",
    telefone: config?.empresa?.telefone ?? "",
    email: config?.empresa?.email ?? "",
    site: config?.empresa?.site ?? "",
    instagram: config?.empresa?.instagram ?? "",
    cores: config?.aparencia?.cores ?? {},
    corTextoCampos: config?.aparencia?.corTextoCampos || "#5e6278",
    corFundo: config?.aparencia?.corFundo ?? "",
    cabecalhoGradiente: config?.aparencia?.cabecalhoGradiente ?? true,
    cantos: config?.aparencia?.cantos ?? "padrao",
  };
}

export function carregarTemaLogin(): TemaLogin {
  try {
    const bruto = localStorage.getItem(CHAVE_CONFIG);

    return temaDeConfig(bruto ? JSON.parse(bruto) : null);
  } catch {
    return temaDeConfig(null);
  }
}

export async function confirmarSenhaSessao(senha: string): Promise<boolean> {
  await new Promise((resolver) => setTimeout(resolver, 300));

  const sessao = carregarSessao();

  if (!sessao) return false;

  const usuario = usuariosTeste.find((item) => item.email === sessao.email);

  return usuario?.senha === senha;
}