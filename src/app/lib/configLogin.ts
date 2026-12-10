export type ConfigLogin = {
  layout: "dividido" | "centralizado";
  posicaoFormulario: "esquerda" | "centro" | "direita";
  larguraPainel: number;
  larguraCartao: number;
  estiloCartao: "solido" | "vidro";
  ocultarPainelNoCelular: boolean;

  mostrarLogo: boolean;
  usarLogoEmpresa: boolean;
  logoPersonalizada: string;
  tamanhoLogo: number;
  formaLogo: "livre" | "quadrada" | "arredondada" | "circular";
  fundoBrancoLogo: boolean;
  alinhamentoMarca: "esquerda" | "centro" | "direita";

  mostrarNome: boolean;
  nomePersonalizado: string;
  tamanhoNome: "pequeno" | "medio" | "grande" | "gigante";
  mostrarSlogan: boolean;
  sloganPersonalizado: string;
  posicaoSlogan: "acima-nome" | "abaixo-nome" | "topo-painel" | "rodape-painel";
  alinhamentoSlogan: "herdar" | "esquerda" | "centro" | "direita";
  tamanhoSlogan: "pequeno" | "medio" | "grande" | "gigante";
  mostrarDestaques: boolean;
  destaques: string;
  mostrarContatos: boolean;

  fundoPainel: "degrade" | "primaria" | "cor" | "imagem";
  corPainel: string;
  anguloDegrade: number;
  imagemFundo: string;
  ajusteImagemFundo: "preencher" | "ajustar" | "repetir";
  escalaImagemFundo: number;
  posicaoImagemX: number;
  posicaoImagemY: number;
  sobreposicaoImagem: number;
  corTextoPainel: string;
  corFundoPagina: string;

  tituloFormulario: string;
  subtituloFormulario: string;
  rotuloEmail: string;
  placeholderEmail: string;
  rotuloSenha: string;
  placeholderSenha: string;
  textoBotao: string;
  mostrarAlternarSenha: boolean;
  mostrarManterConectado: boolean;
  textoManterConectado: string;
  manterConectadoPadrao: boolean;
  mostrarEsqueciSenha: boolean;
  mensagemEsqueciSenha: string;

  mostrarSuporte: boolean;
  textoSuporte: string;
  contatoSuporte: string;
  mostrarRodape: boolean;
  textoRodape: string;
  mostrarAcessoTeste: boolean;
  tituloAba: string;

  maxTentativas: number;
  bloqueioSegundos: number;
  duracaoSessaoHoras: number;
};

export const configLoginPadrao: ConfigLogin = {
  layout: "dividido",
  posicaoFormulario: "direita",
  larguraPainel: 55,
  larguraCartao: 440,
  estiloCartao: "solido",
  ocultarPainelNoCelular: false,

  mostrarLogo: true,
  usarLogoEmpresa: true,
  logoPersonalizada: "",
  tamanhoLogo: 80,
  formaLogo: "arredondada",
  fundoBrancoLogo: true,
  alinhamentoMarca: "esquerda",

  mostrarNome: true,
  nomePersonalizado: "",
  tamanhoNome: "grande",
  mostrarSlogan: true,
  sloganPersonalizado: "",
  posicaoSlogan: "abaixo-nome",
  alinhamentoSlogan: "herdar",
  tamanhoSlogan: "medio",
  mostrarDestaques: false,
  destaques: "Controle de estoque em tempo real\nPrecificação com margem e lucro\nPDV rápido com cupom no WhatsApp",
  mostrarContatos: false,

  fundoPainel: "degrade",
  corPainel: "#9333ea",
  anguloDegrade: 135,
  imagemFundo: "",
  ajusteImagemFundo: "preencher",
  escalaImagemFundo: 100,
  posicaoImagemX: 50,
  posicaoImagemY: 50,
  sobreposicaoImagem: 20,
  corTextoPainel: "#ffffff",
  corFundoPagina: "",

  tituloFormulario: "Entrar",
  subtituloFormulario: "Acesse com seu e-mail e senha.",
  rotuloEmail: "E-mail",
  placeholderEmail: "voce@empresa.com",
  rotuloSenha: "Senha",
  placeholderSenha: "Sua senha",
  textoBotao: "Entrar",
  mostrarAlternarSenha: true,
  mostrarManterConectado: true,
  textoManterConectado: "Manter conectado neste dispositivo",
  manterConectadoPadrao: true,
  mostrarEsqueciSenha: true,
  mensagemEsqueciSenha:
    "Para redefinir sua senha, entre em contato com o administrador da sua conta.",

  mostrarSuporte: false,
  textoSuporte: "Precisa de ajuda? Fale com o suporte",
  contatoSuporte: "",
  mostrarRodape: true,
  textoRodape: "Todos os direitos reservados.",
  mostrarAcessoTeste: true,
  tituloAba: "Entrar - {empresa}",

  maxTentativas: 5,
  bloqueioSegundos: 30,
  duracaoSessaoHoras: 12,
};

const CHAVE_LOGIN = "beleza-login-v1";

export function carregarConfigLogin(): ConfigLogin {
  try {
    const bruto = localStorage.getItem(CHAVE_LOGIN);

    if (!bruto) return configLoginPadrao;

    return { ...configLoginPadrao, ...JSON.parse(bruto) };
  } catch {
    return configLoginPadrao;
  }
}

export function salvarConfigLogin(config: ConfigLogin) {
  localStorage.setItem(CHAVE_LOGIN, JSON.stringify(config));

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("config-login-salva"));
  }
}

export function linkContato(contato: string) {
  const limpo = contato.trim();

  if (!limpo) return "";
  if (/^https?:\/\//i.test(limpo)) return limpo;
  if (limpo.includes("@")) return `mailto:${limpo}`;

  const digitos = limpo.replace(/\D/g, "");

  if (digitos.length >= 10 && digitos.length === limpo.replace(/[\s()+-]/g, "").length) {
    return `https://wa.me/${digitos.startsWith("55") ? digitos : `55${digitos}`}`;
  }

  return `https://${limpo}`;
}