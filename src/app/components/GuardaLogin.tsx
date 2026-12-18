"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import {
  autenticar,
  carregarSessaoAsync,
  carregarTemaLogin,
  encerrarSessao,
  identificarTenant,
  salvarSessao,
} from "../lib/autenticacao";
import { createClient } from "../(app)/lib/supabase/client";
import type { Sessao, TemaLogin } from "../lib/autenticacao";
import { carregarConfigLogin, linkContato } from "../lib/configLogin";
import { buscarMarcaPublica, carregarMarcaCache } from "../lib/marcaPublica";
import { mesclarConfiguracoes, storageKeys } from "../lib/dominio";
import type { ConfigLogin } from "../lib/configLogin";

// Os dados do PDV ficam em cache no navegador. Ao entrar com outra conta, o cache da conta anterior precisa sumir.
// Grava no cache local as configurações da loja logada antes de o sistema abrir.
// Sem isso, o PDV mostraria por 1 ou 2 segundos os textos e as cores padrão.
async function preaquecerConfig(nomeDaLoja?: string) {
  try {
    const resposta = await fetch("/api/v1/settings", { cache: "no-store" });

    if (!resposta.ok) return;

    const dados = (await resposta.json()) as {
      vazio: boolean;
      config: Record<string, unknown>;
      login: Record<string, unknown>;
    };

    const config = dados.vazio
      ? mesclarConfiguracoes((nomeDaLoja ? { empresa: { nome: nomeDaLoja } } : {}) as never)
      : mesclarConfiguracoes(dados.config as never);

    localStorage.setItem(storageKeys.config, JSON.stringify(config));

    if (!dados.vazio) localStorage.setItem("beleza-login-v1", JSON.stringify(dados.login));
  } catch {
    // sem as configurações prévias, o sistema carrega normalmente
  }
}

function limparCookieLoja() {
  document.cookie = "active_tenant_id=; Max-Age=0; Path=/; SameSite=Lax";
}

function limparCacheLocal() {
  try {
    Object.values(storageKeys as Record<string, unknown>).forEach((chave) => {
      if (typeof chave === "string") localStorage.removeItem(chave);
    });
    localStorage.removeItem("beleza-login-v1");
    sessionStorage.removeItem("pedido-catalogo-ativo");
  } catch {
    // armazenamento indisponível
  }
}

function estiloDoTema(tema: TemaLogin) {
  const estilo: Record<string, string> = {};

  Object.entries(tema.cores).forEach(([token, valor]) => {
    estilo[`--color-${token}`] = valor;
  });

  if (tema.cantos === "reto") {
    estilo["--radius-lg"] = "0.125rem";
    estilo["--radius-xl"] = "0.25rem";
    estilo["--radius-2xl"] = "0.375rem";
    estilo["--radius-3xl"] = "0.5rem";
  }

  if (tema.cantos === "arredondado") {
    estilo["--radius-lg"] = "0.75rem";
    estilo["--radius-xl"] = "1.125rem";
    estilo["--radius-2xl"] = "1.5rem";
    estilo["--radius-3xl"] = "2.25rem";
  }

  if (tema.corTextoCampos) estilo["--cor-campo"] = tema.corTextoCampos;

  return estilo as unknown as CSSProperties;
}

function estiloDoPainel(login: ConfigLogin): CSSProperties {
  const estilo: CSSProperties = { color: login.corTextoPainel };

  if (login.fundoPainel === "cor") {
    estilo.background = login.corPainel;
  } else if (login.fundoPainel === "primaria") {
    estilo.background = "var(--color-purple-600, #9333ea)";
  } else if (login.fundoPainel === "imagem" && login.imagemFundo) {
    estilo.backgroundColor = login.corPainel;
  } else {
    estilo.background = `linear-gradient(${login.anguloDegrade}deg, var(--color-fuchsia-600, #c026d3), var(--color-purple-600, #9333ea))`;
  }

  return estilo;
}

const classeCampo =
  "w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[color:var(--cor-campo,#5e6278)] outline-none placeholder:text-slate-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:bg-slate-100";

export function TelaLogin({
  tema,
  login,
  previa = false,
  slugLoja,
  aoEntrar,
}: {
  tema: TemaLogin;
  login: ConfigLogin;
  previa?: boolean;
  slugLoja?: string;
  aoEntrar?: (sessao: Sessao) => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [compacto, setCompacto] = useState(false);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo2fa, setCodigo2fa] = useState("");
  const [pedirCodigo, setPedirCodigo] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [manterConectado, setManterConectado] = useState(
    login.manterConectadoPadrao,
  );
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [tentativas, setTentativas] = useState(0);
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [avisoSenha, setAvisoSenha] = useState(false);

  const estilo = useMemo(() => estiloDoTema(tema), [tema]);
  const estiloPainel = useMemo(() => estiloDoPainel(login), [login]);
  const bloqueado = segundosRestantes > 0;

  const nomeFinal = login.nomePersonalizado.trim() || tema.nome;
  const sloganFinal = login.sloganPersonalizado.trim() || tema.slogan;
  const logoFinal = login.usarLogoEmpresa ? tema.logo : login.logoPersonalizada;
  const destaques = login.destaques
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean);
  const contatos = [
    tema.telefone,
    tema.email,
    tema.instagram,
    tema.site,
  ].filter(Boolean);
  const linkSuporte = linkContato(login.contatoSuporte);

  useEffect(() => {
    setManterConectado(login.manterConectadoPadrao);
  }, [login.manterConectadoPadrao]);

  useEffect(() => {
    const elemento = raiz.current;

    if (!elemento) return;

    const medir = () => setCompacto(elemento.clientWidth < 900);

    medir();

    const observador = new ResizeObserver(medir);
    observador.observe(elemento);

    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!bloqueado) return;

    const intervalo = setInterval(() => {
      setSegundosRestantes((atual) => Math.max(0, atual - 1));
    }, 1000);

    return () => clearInterval(intervalo);
  }, [bloqueado]);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (previa || bloqueado || carregando) return;

    setErro("");

    if (!email.trim() || !senha) {
      setErro("Informe o e-mail e a senha.");
      return;
    }

    setCarregando(true);
    limparCookieLoja();

    const resultado = await autenticar(
      email,
      senha,
      pedirCodigo ? codigo2fa : undefined,
    );

    if (!resultado.ok && resultado.requer2fa) {
      setCarregando(false);
      setPedirCodigo(true);
      setErro(resultado.erro);
      return;
    }

    setCarregando(false);

    if (resultado.ok && slugLoja) {
      const selecao = await fetch("/api/v1/auth/select-tenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: slugLoja }),
      });

      if (!selecao.ok) {
        const corpo = await selecao.json().catch(() => null);

        await encerrarSessao();
        setErro(corpo?.message ?? "Este usuário não tem acesso a esta loja.");
        setSenha("");
        return;
      }

      try {
        localStorage.setItem("ultima-loja-login", slugLoja);
      } catch {
        // o atalho de volta ao login da loja é opcional
      }
    }

    if (resultado.ok) {
      limparCacheLocal();
      salvarSessao(resultado.sessao, manterConectado);
      aoEntrar?.(resultado.sessao);
      return;
    }

    const proximas = tentativas + 1;

    if (proximas >= login.maxTentativas) {
      setTentativas(0);
      setSegundosRestantes(login.bloqueioSegundos);
      setErro("Muitas tentativas. Aguarde para tentar novamente.");
    } else {
      setTentativas(proximas);
      setErro(resultado.erro);
    }

    setSenha("");
  }

  function renderSlogan(
    posicao: ConfigLogin["posicaoSlogan"],
    dentroDoCartao: boolean,
    limitar = false,
  ) {
    if (
      !login.mostrarSlogan ||
      !sloganFinal ||
      login.posicaoSlogan !== posicao
    ) {
      return null;
    }

    const alinhamento =
      login.alinhamentoSlogan === "herdar"
        ? login.alinhamentoMarca
        : login.alinhamentoSlogan;

    const alinhar = {
      esquerda: "text-left",
      centro: "mx-auto text-center",
      direita: "ml-auto text-right",
    }[alinhamento];

    const tamanho = {
      pequeno: "text-sm",
      medio: "text-base",
      grande: "text-xl",
      gigante: "text-2xl",
    }[login.tamanhoSlogan];

    const espaco =
      posicao === "acima-nome"
        ? "mb-2"
        : posicao === "abaixo-nome"
          ? "mt-2"
          : "";

    return (
      <p
        style={limitar ? { maxWidth: login.larguraCartao } : undefined}
        className={`w-full ${limitar ? "" : "max-w-md"} ${tamanho} ${alinhar} ${espaco} ${
          dentroDoCartao ? "text-slate-500" : "opacity-85"
        }`}
      >
        {sloganFinal}
      </p>
    );
  }

  function renderMarca(dentroDoCartao: boolean) {
    const alinhar = {
      esquerda: "items-start text-left",
      centro: "items-center text-center",
      direita: "items-end text-right",
    }[login.alinhamentoMarca];

    const tamanhoNome = {
      pequeno: "text-xl",
      medio: "text-3xl",
      grande: "text-4xl",
      gigante: "text-5xl",
    }[login.tamanhoNome];

    const forma = {
      livre: "",
      quadrada: "rounded-none",
      arredondada: "rounded-2xl",
      circular: "rounded-full",
    }[login.formaLogo];

    const circular = login.formaLogo === "circular";
    const moldura = login.fundoBrancoLogo ? "bg-white p-2 shadow-lg" : "";
    const sloganNaMarca =
      login.mostrarSlogan &&
      Boolean(sloganFinal) &&
      (login.posicaoSlogan === "acima-nome" ||
        login.posicaoSlogan === "abaixo-nome");
    const temTexto = login.mostrarNome || sloganNaMarca;

    if (!login.mostrarLogo && !temTexto) return null;

    return (
      <div className={`flex w-full flex-col gap-4 ${alinhar}`}>
        {login.mostrarLogo ? (
          logoFinal ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoFinal}
              alt={nomeFinal}
              style={{
                height: login.tamanhoLogo,
                width: circular ? login.tamanhoLogo : "auto",
              }}
              className={`max-w-full ${
                circular ? "object-cover" : "object-contain"
              } ${forma} ${moldura}`}
            />
          ) : (
            <span
              style={{
                height: login.tamanhoLogo,
                width: login.tamanhoLogo,
                fontSize: login.tamanhoLogo * 0.45,
              }}
              className={`flex items-center justify-center font-bold ${
                forma || "rounded-2xl"
              } ${
                dentroDoCartao ? "bg-slate-100 text-slate-600" : "bg-white/20"
              }`}
            >
              {nomeFinal.trim().charAt(0).toUpperCase() || "L"}
            </span>
          )
        ) : null}

        {temTexto ? (
          <div className="w-full">
            {renderSlogan("acima-nome", dentroDoCartao)}
            {login.mostrarNome ? (
              <h1
                className={`font-bold ${tamanhoNome} ${
                  dentroDoCartao ? "text-slate-900" : ""
                }`}
              >
                {nomeFinal}
              </h1>
            ) : null}
            {renderSlogan("abaixo-nome", dentroDoCartao)}
          </div>
        ) : null}
      </div>
    );
  }

  function renderExtras() {
    const alinhar = {
      esquerda: "items-start text-left",
      centro: "items-center text-center",
      direita: "items-end text-right",
    }[login.alinhamentoMarca];

    const mostrarLista = login.mostrarDestaques && destaques.length > 0;
    const mostrarContatos = login.mostrarContatos && contatos.length > 0;

    if (!mostrarLista && !mostrarContatos) return null;

    return (
      <div className={`flex w-full flex-col gap-4 ${alinhar}`}>
        {mostrarLista ? (
          <ul className="space-y-2 text-sm">
            {destaques.map((linha) => (
              <li key={linha}>✓ {linha}</li>
            ))}
          </ul>
        ) : null}

        {mostrarContatos ? (
          <div className="space-y-1 text-xs opacity-85">
            {contatos.map((contato) => (
              <p key={contato}>{contato}</p>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  function renderFormulario() {
    const cartaoClasse =
      login.estiloCartao === "vidro"
        ? "bg-white/80 shadow-xl backdrop-blur"
        : "bg-white shadow-lg";

    return (
      <form
        onSubmit={enviar}
        style={{ maxWidth: login.larguraCartao }}
        className={`w-full rounded-3xl p-8 ${cartaoClasse}`}
      >
        {login.layout === "centralizado" ? (
          <div className="mb-6">{renderMarca(true)}</div>
        ) : null}

        <h2 className="text-2xl font-bold text-slate-900">
          {login.tituloFormulario}
        </h2>
        {login.subtituloFormulario ? (
          <p className="mt-1 text-sm text-slate-500">
            {login.subtituloFormulario}
          </p>
        ) : null}

        <div className="mt-6 grid gap-4">
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            {login.rotuloEmail}
            <input
              type="email"
              autoComplete="username"
              value={email}
              disabled={carregando}
              onChange={(evento) => setEmail(evento.target.value)}
              placeholder={login.placeholderEmail}
              className={classeCampo}
            />
          </label>

          <label className="grid gap-1 text-sm font-medium text-slate-700">
            {login.rotuloSenha}
            <span className="relative block">
              <input
                type={mostrarSenha ? "text" : "password"}
                autoComplete="current-password"
                value={senha}
                disabled={carregando}
                onChange={(evento) => setSenha(evento.target.value)}
                placeholder={login.placeholderSenha}
                className={`${classeCampo} ${
                  login.mostrarAlternarSenha ? "pr-24" : ""
                }`}
              />
              {login.mostrarAlternarSenha ? (
                <button
                  type="button"
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {mostrarSenha ? "Ocultar" : "Mostrar"}
                </button>
              ) : null}
            </span>
          </label>

          {login.mostrarManterConectado || login.mostrarEsqueciSenha ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {login.mostrarManterConectado ? (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input
                    type="checkbox"
                    checked={manterConectado}
                    onChange={(evento) =>
                      setManterConectado(evento.target.checked)
                    }
                    className="h-4 w-4 accent-purple-600"
                  />
                  {login.textoManterConectado}
                </label>
              ) : (
                <span />
              )}

              {login.mostrarEsqueciSenha ? (
                <button
                  type="button"
                  onClick={() => window.location.assign("/recuperar-senha")}
                  className="text-sm font-semibold text-purple-700 hover:text-purple-800"
                >
                  Esqueci a senha
                </button>
              ) : null}
            </div>
          ) : null}

          {avisoSenha && login.mostrarEsqueciSenha ? (
            <p className="rounded-xl bg-sky-50 px-4 py-2 text-sm text-sky-800">
              {login.mensagemEsqueciSenha}
            </p>
          ) : null}

          {pedirCodigo ? (
            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Código de verificação
              <input
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={codigo2fa}
                onChange={(evento) => setCodigo2fa(evento.target.value)}
                placeholder="000000"
                className={classeCampo}
              />
            </label>
          ) : null}
          {erro ? (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700"
            >
              {erro}
              {bloqueado ? ` (${segundosRestantes}s)` : ""}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={carregando || bloqueado}
            className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {carregando ? "Entrando..." : login.textoBotao}
          </button>

          {login.mostrarSuporte && login.textoSuporte ? (
            linkSuporte ? (
              <a
                href={linkSuporte}
                target="_blank"
                rel="noreferrer"
                className="text-center text-sm font-semibold text-purple-700 hover:text-purple-800"
              >
                {login.textoSuporte}
              </a>
            ) : (
              <p className="text-center text-sm text-slate-500">
                {login.textoSuporte}
              </p>
            )
          ) : null}
        </div>

      </form>
    );
  }

  const rodape =
    login.mostrarRodape && login.textoRodape ? (
      <p className="text-center text-xs opacity-80">
        {tema.nome} • {login.textoRodape}
      </p>
    ) : null;

  const alturaClasse = previa ? "h-full" : "min-h-screen";
  const fundoPagina: CSSProperties = login.corFundoPagina
    ? { backgroundColor: login.corFundoPagina }
    : tema.corFundo
      ? { backgroundColor: tema.corFundo }
      : {};

  const comImagem =
    login.fundoPainel === "imagem" && Boolean(login.imagemFundo);
  const origemImagem = `${login.posicaoImagemX}% ${login.posicaoImagemY}%`;

  const camadasFundo = comImagem ? (
    <>
      {login.ajusteImagemFundo === "repetir" ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${login.imagemFundo})`,
            backgroundRepeat: "repeat",
            backgroundSize: `${login.escalaImagemFundo}% auto`,
            backgroundPosition: origemImagem,
          }}
        />
      ) : (
        <div className="absolute inset-0 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={login.imagemFundo}
            alt=""
            className={`h-full w-full ${
              login.ajusteImagemFundo === "ajustar"
                ? "object-contain"
                : "object-cover"
            }`}
            style={{
              objectPosition: origemImagem,
              transform: `scale(${login.escalaImagemFundo / 100})`,
              transformOrigin: origemImagem,
            }}
          />
        </div>
      )}
      <div
        className="absolute inset-0"
        style={{
          background: login.corPainel,
          opacity: login.sobreposicaoImagem / 100,
        }}
      />
    </>
  ) : null;

  if (login.layout === "centralizado") {
    const justificar = {
      esquerda: "items-start",
      centro: "items-center",
      direita: "items-end",
    }[login.posicaoFormulario];

    return (
      <div
        ref={raiz}
        style={{ ...estilo, ...estiloPainel }}
        className={`relative w-full overflow-hidden ${alturaClasse}`}
      >
        {camadasFundo}
        <div
          className={`relative flex flex-col justify-center gap-6 p-6 ${alturaClasse} ${
            compacto ? "items-center" : `${justificar} px-6 md:px-20`
          }`}
        >
          {renderSlogan("topo-painel", false, true)}
          {renderFormulario()}
          {renderSlogan("rodape-painel", false, true)}
          <div className="w-full max-w-md">{renderExtras()}</div>
          {rodape}
        </div>
      </div>
    );
  }

  const formularioEsquerda = login.posicaoFormulario === "esquerda";
  const colunaFormulario = (
    <div
      key="formulario"
      style={fundoPagina}
      className="flex flex-col items-center justify-center gap-6 bg-slate-100 p-6 text-slate-500"
    >
      {renderFormulario()}
      {rodape}
    </div>
  );

  const painel = (
    <div
      key="painel"
      style={estiloPainel}
      className={`relative flex flex-col gap-8 overflow-hidden ${
        compacto ? "p-8" : "p-16"
      }`}
    >
      {camadasFundo}
      <div className="relative flex flex-1 flex-col gap-8">
        {renderSlogan("topo-painel", false)}
        <div className="my-auto flex flex-col gap-8">
          {renderMarca(false)}
          {renderExtras()}
        </div>
        {renderSlogan("rodape-painel", false)}
      </div>
    </div>
  );

  const ocultarPainel = compacto && login.ocultarPainelNoCelular;
  const colunas = formularioEsquerda
    ? `minmax(0,${100 - login.larguraPainel}fr) minmax(0,${login.larguraPainel}fr)`
    : `minmax(0,${login.larguraPainel}fr) minmax(0,${100 - login.larguraPainel}fr)`;

  return (
    <div
      ref={raiz}
      style={{ ...estilo, ...fundoPagina }}
      className={`w-full overflow-hidden bg-slate-100 ${alturaClasse}`}
    >
      {compacto && comImagem ? (
        <div
          style={estiloPainel}
          className={"relative flex flex-col overflow-hidden " + alturaClasse}
        >
          {camadasFundo}
          <div className="relative flex flex-1 flex-col items-center justify-center gap-6 p-6">
            {ocultarPainel ? null : renderMarca(false)}
            {renderFormulario()}
            {rodape}
          </div>
        </div>
      ) : compacto ? (
        <div className={`flex flex-col ${alturaClasse}`}>
          {ocultarPainel ? null : painel}
          <div className="flex-1">{colunaFormulario}</div>
        </div>
      ) : (
        <div
          className={`grid ${alturaClasse}`}
          style={{ gridTemplateColumns: colunas }}
        >
          {formularioEsquerda ? colunaFormulario : painel}
          {formularioEsquerda ? painel : colunaFormulario}
        </div>
      )}
    </div>
  );
}

export default function GuardaLogin({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<"carregando" | "login" | "autenticado">(
    "carregando",
  );
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [tema, setTema] = useState<TemaLogin | null>(null);
  const [login, setLogin] = useState<ConfigLogin | null>(null);
  const caminhoAtual = usePathname();
  const rotaPublica =
    ["/recuperar-senha", "/redefinir-senha", "/cadastro", "/termos", "/privacidade", "/verificar-email"].includes(caminhoAtual) ||
    ["/catalogo", "/agendar", "/agendamento"].some(
      (base) => caminhoAtual === base || caminhoAtual.startsWith(`${base}/`),
    );
  const roteadorLogin = useRouter();
  const slugLoja = caminhoAtual.match(/^\/([a-z0-9-]+)\/login$/)?.[1];
  const [lojaInvalida, setLojaInvalida] = useState(false);

  useEffect(() => {
    if (estado !== "login") return;
    if (caminhoAtual === "/login" || rotaPublica || slugLoja) return;

    const destino =
      caminhoAtual === "/"
        ? "/login"
        : "/login?next=" + encodeURIComponent(caminhoAtual);

    roteadorLogin.replace(destino);
  }, [estado, caminhoAtual, rotaPublica, roteadorLogin, slugLoja]);

  useEffect(() => {
    let ativo = true;

    const marcaEmCache = slugLoja ? null : carregarMarcaCache();
    if (!slugLoja) {
      setTema(marcaEmCache?.tema ?? carregarTemaLogin());
      setLogin(marcaEmCache?.login ?? carregarConfigLogin());
    }

    buscarMarcaPublica(slugLoja).then((marca) => {
      if (!ativo) return;

      if (!marca) {
        if (slugLoja) setLojaInvalida(true);
        return;
      }

      setTema(marca.tema);
      setLogin(marca.login);
    });

    carregarSessaoAsync().then(async (atual) => {
      if (atual && !atual.plataforma) {
        try {
          if (!localStorage.getItem(storageKeys.config)) await preaquecerConfig(atual.lojaNome);
        } catch {
          // segue sem o cache
        }
      }

      if (!ativo) return;
      setSessao(atual);
      setEstado(atual ? "autenticado" : "login");
    });

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento) => {
      if (!ativo) return;
      if (evento === "SIGNED_OUT") {
        setSessao(null);
        setEstado("login");
      }
    });

    return () => {
      ativo = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (estado === "login" && tema && login) {
      document.title = login.tituloAba.replace("{empresa}", tema.nome);
    }
  }, [estado, tema, login]);

  async function sair() {
    await encerrarSessao();
    limparCacheLocal();
    limparCookieLoja();

    try {
      const ultima = localStorage.getItem("ultima-loja-login");

      if (ultima) {
        setEstado("carregando");
        window.location.assign(`/${ultima}/login`);
        return;
      }
    } catch {
      // volta para o login padrão
    }
    setTema(carregarTemaLogin());
    setLogin(carregarConfigLogin());
    setSessao(null);
    setEstado("login");
  }

  if (rotaPublica) return <>{children}</>;

  if (slugLoja && lojaInvalida) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 text-center text-slate-600">
        Loja não encontrada. Confira o endereço de acesso.
      </div>
    );
  }

  if (estado === "carregando" || !tema || !login) {
    return <div className="min-h-screen bg-slate-100" />;
  }

  if (estado === "login" && slugLoja && lojaInvalida) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 text-center text-slate-600">
        Loja não encontrada. Confira o endereço de acesso.
      </div>
    );
  }

  if (estado === "login") {
    return (
      <TelaLogin
        tema={tema}
        login={login}
        slugLoja={slugLoja}
        aoEntrar={async (nova) => {
          if (nova.plataforma) {
            window.location.assign("/admin");
            return;
          }

          // deixa as configurações da loja prontas e recarrega, sem mostrar o tema padrão
          await preaquecerConfig(nova.lojaNome);
          window.location.reload();
        }}
      />
    );
  }

  return (
    <>
      {children}

      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-full bg-white/95 py-1.5 pl-4 pr-1.5 text-xs shadow-lg ring-1 ring-slate-200 backdrop-blur">
        <span className="max-w-[170px] truncate font-medium text-slate-600">
          {sessao?.email} • {sessao?.plataforma ? "Plataforma" : identificarTenant()}
        </span>
        <button
          onClick={sair}
          className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-200"
        >
          Sair
        </button>
      </div>
    </>
  );
}
