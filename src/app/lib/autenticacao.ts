import { createClient } from "../(app)/lib/supabase/client";

export type MemberRole = "owner" | "manager" | "cashier";

export type Sessao = {
  email: string;
  nome: string;
  tenantId: string;
  role?: MemberRole;
  lojaNome?: string;
  plataforma?: boolean;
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
  | { ok: false; erro: string; requer2fa?: boolean };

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

const CHAVE_CONFIG = "beleza-config-v6";

let lojaInativa = false;

export function identificarTenant(): string {
  if (typeof window === "undefined") return "demo";

  const host = window.location.hostname;

  if (/^\d+(\.\d+){3}$/.test(host)) return "demo";

  const partes = host.split(".");

  return partes.length > 2 ? partes[0] : "demo";
}

async function buscarContextoAutenticado(email: string, nomePadrao: string): Promise<Sessao | null> {
  try {
    const resposta = await fetch("/api/v1/auth/me", { cache: "no-store" });

    if (!resposta.ok) {
      const corpoErro = await resposta.clone().json().catch(() => null);

      if (corpoErro?.code === "TENANT_INACTIVE") {
        lojaInativa = true;
        return null;
      }

      const plataforma = await fetch("/api/v1/auth/plataforma", { cache: "no-store" });

      if (!plataforma.ok) return null;

      return {
        email,
        nome: nomePadrao || email,
        tenantId: "",
        plataforma: true,
        criadaEm: Date.now(),
      };
    }

    const dados = (await resposta.json()) as {
      userId: string;
      role: MemberRole;
      tenant?: { id: string; name?: string } | null;
    };

    return {
      email,
      nome: nomePadrao || email,
      tenantId: dados.tenant?.id ?? "",
      role: dados.role,
      lojaNome: dados.tenant?.name,
      criadaEm: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function autenticar(
  email: string,
  senha: string,
  codigo?: string
): Promise<ResultadoLogin> {
  const supabase = createClient();
  const emailNormalizado = email.trim().toLowerCase();

  lojaInativa = false;

  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailNormalizado,
    password: senha,
  });

  if (error || !data.user) {
    return { ok: false, erro: "E-mail ou senha incorretos." };
  }

  const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (nivel?.nextLevel === "aal2" && nivel.currentLevel !== "aal2") {
    const digitos = (codigo ?? "").replace(/\D/g, "");

    if (digitos.length !== 6) {
      return {
        ok: false,
        erro: "Informe o código de 6 dígitos do aplicativo autenticador.",
        requer2fa: true,
      };
    }

    const { data: fatores } = await supabase.auth.mfa.listFactors();
    const fator = fatores?.totp?.[0];

    if (!fator) {
      await supabase.auth.signOut();
      return { ok: false, erro: "Não foi possível validar o segundo fator." };
    }

    const { data: desafio, error: erroDesafio } = await supabase.auth.mfa.challenge({
      factorId: fator.id,
    });

    if (erroDesafio || !desafio) {
      await supabase.auth.signOut();
      return { ok: false, erro: "Não foi possível iniciar a verificação." };
    }

    const { error: erroCodigo } = await supabase.auth.mfa.verify({
      factorId: fator.id,
      challengeId: desafio.id,
      code: digitos,
    });

    if (erroCodigo) {
      return { ok: false, erro: "Código inválido ou expirado.", requer2fa: true };
    }
  }

  const nome =
    (data.user.user_metadata?.name as string | undefined) ||
    data.user.email ||
    emailNormalizado;

  const sessao = await buscarContextoAutenticado(
    data.user.email || emailNormalizado,
    nome
  );

  if (!sessao || (!sessao.tenantId && !sessao.plataforma)) {
    await supabase.auth.signOut();
    return {
      ok: false,
      erro: lojaInativa
        ? "Esta conta está desativada. Fale com o suporte."
        : "Usuário sem loja vinculada.",
    };
  }

  return { ok: true, sessao };
}

export function salvarSessao(_sessao: Sessao, _manterConectado: boolean) {
  // Sessão gerenciada por cookies HttpOnly do Supabase Auth (@supabase/ssr)
}

export async function carregarSessaoAsync(): Promise<Sessao | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (nivel?.nextLevel === "aal2" && nivel.currentLevel !== "aal2") return null;

  const nome =
    (user.user_metadata?.name as string | undefined) || user.email || "Usuário";

  return buscarContextoAutenticado(user.email || "", nome);
}

export function carregarSessao(): Sessao | null {
  return null;
}

export async function encerrarSessao() {
  const supabase = createClient();
  await supabase.auth.signOut();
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
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) return false;

  const { error } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: senha,
  });

  return !error;
}
