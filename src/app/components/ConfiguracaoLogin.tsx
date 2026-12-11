"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { TelaLogin } from "./GuardaLogin";
import { temaDeConfig, encerrarSessao } from "../lib/autenticacao";
import { ConfigLogin, configLoginPadrao, carregarConfigLogin, salvarConfigLogin } from "../lib/configLogin";
import { confirmar as confirmarDialogo } from "../lib/dialogo";

type ConfigTema = Parameters<typeof temaDeConfig>[0];

const classeInput =
  "min-w-0 w-full rounded-xl border border-slate-300 px-3 py-2 text-[color:var(--cor-campo,#5e6278)] outline-none placeholder:text-slate-400 focus:border-purple-500";

function lerImagem(
  arquivo: File,
  maxLado: number,
  formato: "image/png" | "image/jpeg"
): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();

    leitor.onerror = () => rejeitar(new Error("Falha ao ler o arquivo."));
    leitor.onload = () => {
      const imagem = new Image();

      imagem.onerror = () => rejeitar(new Error("Arquivo de imagem inválido."));
      imagem.onload = () => {
        const escala = Math.min(1, maxLado / Math.max(imagem.width, imagem.height));
        const canvas = document.createElement("canvas");

        canvas.width = Math.round(imagem.width * escala);
        canvas.height = Math.round(imagem.height * escala);

        const contexto = canvas.getContext("2d");

        if (!contexto) {
          rejeitar(new Error("Não foi possível processar a imagem."));
          return;
        }

        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        resolver(canvas.toDataURL(formato, 0.85));
      };
      imagem.src = String(leitor.result);
    };

    leitor.readAsDataURL(arquivo);
  });
}

function Secao({
  titulo,
  descricao,
  aberta = false,
  children,
}: {
  titulo: string;
  descricao?: string;
  aberta?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={aberta} className="rounded-3xl bg-white p-6 shadow-sm">
      <summary className="cursor-pointer text-lg font-bold text-slate-900">
        {titulo}
      </summary>
      {descricao ? (
        <p className="mt-1 text-xs text-slate-500">{descricao}</p>
      ) : null}
      <div className="mt-5 grid gap-4">{children}</div>
    </details>
  );
}

function Linha({
  rotulo,
  dica,
  children,
}: {
  rotulo: string;
  dica?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <p className="text-sm font-medium text-slate-700">{rotulo}</p>
      {children}
      {dica ? <p className="text-xs text-slate-500">{dica}</p> : null}
    </div>
  );
}

function Interruptor({
  rotulo,
  marcado,
  aoAlterar,
}: {
  rotulo: string;
  marcado: boolean;
  aoAlterar: (valor: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(evento) => aoAlterar(evento.target.checked)}
        className="h-4 w-4 accent-purple-600"
      />
      {rotulo}
    </label>
  );
}

function Texto({
  valor,
  aoAlterar,
  placeholder,
  linhas,
}: {
  valor: string;
  aoAlterar: (valor: string) => void;
  placeholder?: string;
  linhas?: number;
}) {
  if (linhas) {
    return (
      <textarea
        rows={linhas}
        value={valor}
        placeholder={placeholder}
        onChange={(evento) => aoAlterar(evento.target.value)}
        className={`${classeInput} resize-y`}
      />
    );
  }

  return (
    <input
      value={valor}
      placeholder={placeholder}
      onChange={(evento) => aoAlterar(evento.target.value)}
      className={classeInput}
    />
  );
}

function Intervalo({
  valor,
  minimo,
  maximo,
  passo = 1,
  sufixo = "",
  aoAlterar,
}: {
  valor: number;
  minimo: number;
  maximo: number;
  passo?: number;
  sufixo?: string;
  aoAlterar: (valor: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={minimo}
        max={maximo}
        step={passo}
        value={valor}
        onChange={(evento) => aoAlterar(Number(evento.target.value))}
        className="w-full accent-purple-600"
      />
      <span className="w-16 shrink-0 text-right text-sm font-semibold text-slate-700">
        {valor}
        {sufixo}
      </span>
    </div>
  );
}

function Opcoes<T extends string>({
  valor,
  opcoes,
  aoAlterar,
}: {
  valor: T;
  opcoes: [T, string][];
  aoAlterar: (valor: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opcoes.map(([chave, rotulo]) => (
        <button
          key={chave}
          type="button"
          onClick={() => aoAlterar(chave)}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            valor === chave
              ? "bg-purple-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {rotulo}
        </button>
      ))}
    </div>
  );
}

function CampoCor({
  valor,
  padrao,
  aoAlterar,
}: {
  valor: string;
  padrao: string;
  aoAlterar: (valor: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={valor || padrao || "#ffffff"}
        onChange={(evento) => aoAlterar(evento.target.value)}
        className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
      />
      <span className="font-mono text-xs text-slate-500">
        {valor || "padrão do tema"}
      </span>
      {valor !== padrao ? (
        <button
          type="button"
          onClick={() => aoAlterar(padrao)}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          Padrão
        </button>
      ) : null}
    </div>
  );
}

function CampoImagem({
  valor,
  maxLado,
  formato,
  aoAlterar,
  aoErro,
}: {
  valor: string;
  maxLado: number;
  formato: "image/png" | "image/jpeg";
  aoAlterar: (valor: string) => void;
  aoErro: (mensagem: string) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
        {valor ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={valor} alt="" className="h-full w-full object-contain" />
        ) : (
          <span className="text-xs text-slate-400">Sem imagem</span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="cursor-pointer rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200">
          Enviar imagem
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (evento) => {
              const arquivo = evento.target.files?.[0];
              evento.target.value = "";

              if (!arquivo) return;

              try {
                aoAlterar(await lerImagem(arquivo, maxLado, formato));
              } catch (erro) {
                aoErro(erro instanceof Error ? erro.message : "Imagem inválida.");
              }
            }}
          />
        </label>

        {valor ? (
          <button
            type="button"
            onClick={() => aoAlterar("")}
            className="rounded-lg bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-200"
          >
            Remover
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function ConfiguracaoLogin({
  config,
  aoSalvar,
}: {
  config: ConfigTema;
  aoSalvar?: () => void;
}) {
  const aoSalvarRef = useRef(aoSalvar);
  const primeiraGravacao = useRef(true);

  const [login, setLogin] = useState<ConfigLogin>(configLoginPadrao);
  const [pronto, setPronto] = useState(false);
  const [aviso, setAviso] = useState("");
  const [dispositivo, setDispositivo] = useState<"desktop" | "celular">(
    "desktop"
  );
  const [escala, setEscala] = useState(0.4);
  const moldura = useRef<HTMLDivElement>(null);

  const tema = useMemo(() => temaDeConfig(config), [config]);

  const largura = dispositivo === "desktop" ? 1280 : 390;
  const altura = dispositivo === "desktop" ? 760 : 780;

  useEffect(() => {
    setLogin(carregarConfigLogin());
    setPronto(true);
  }, []);

  useEffect(() => {
    aoSalvarRef.current = aoSalvar;
  });

  useEffect(() => {
    if (!pronto) return;

    if (primeiraGravacao.current) {
      primeiraGravacao.current = false;
      return;
    }

    try {
      salvarConfigLogin(login);
      aoSalvarRef.current?.();
    } catch {
      setAviso(
        "Não foi possível salvar: o armazenamento do navegador está cheio. Use imagens menores."
      );
    }
  }, [login, pronto]);

  useEffect(() => {
    const elemento = moldura.current;

    if (!elemento) return;

    const medir = () =>
      setEscala(Math.min(1, elemento.clientWidth / largura));

    medir();

    const observador = new ResizeObserver(medir);
    observador.observe(elemento);

    return () => observador.disconnect();
  }, [largura]);

  function definir<K extends keyof ConfigLogin>(chave: K, valor: ConfigLogin[K]) {
    setAviso("");
    setLogin((atual) => ({ ...atual, [chave]: valor }));
  }

  const dividido = login.layout === "dividido";

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-600">
            As alterações são salvas automaticamente e valem na próxima vez que
            a tela de login abrir.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                if ((await confirmarDialogo("Restaurar todas as opções da tela de login?"))) {
                  setLogin(configLoginPadrao);
                }
              }}
              className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
            >
              Restaurar padrão
            </button>
            <button
              type="button"
              onClick={async () => {
                if ((await confirmarDialogo("Sair agora para ver a tela de login real?"))) {
                  encerrarSessao();
                  window.location.reload();
                }
              }}
              className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
            >
              Ver tela real
            </button>
          </div>
        </div>

        {aviso ? (
          <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {aviso}
          </p>
        ) : null}

        <Secao
          aberta
          titulo="Layout"
          descricao="Posição do formulário e proporções da tela."
        >
          <Linha rotulo="Modelo da tela">
            <Opcoes
              valor={login.layout}
              opcoes={[
                ["dividido", "Dividido (painel + formulário)"],
                ["centralizado", "Centralizado (cartão sobre o fundo)"],
              ]}
              aoAlterar={(valor) => definir("layout", valor)}
            />
          </Linha>

          <Linha
            rotulo="Posição do formulário"
            dica={
              dividido
                ? "No modelo dividido, o formulário fica à esquerda ou à direita do painel."
                : "No modelo centralizado, define onde o cartão aparece na tela."
            }
          >
            <Opcoes
              valor={login.posicaoFormulario}
              opcoes={
                dividido
                  ? [
                      ["esquerda", "Esquerda"],
                      ["direita", "Direita"],
                    ]
                  : [
                      ["esquerda", "Esquerda"],
                      ["centro", "Centro"],
                      ["direita", "Direita"],
                    ]
              }
              aoAlterar={(valor) => definir("posicaoFormulario", valor)}
            />
          </Linha>

          {dividido ? (
            <Linha rotulo="Largura do painel da marca">
              <Intervalo
                valor={login.larguraPainel}
                minimo={30}
                maximo={70}
                sufixo="%"
                aoAlterar={(valor) => definir("larguraPainel", valor)}
              />
            </Linha>
          ) : null}

          <Linha rotulo="Largura máxima do cartão de login">
            <Intervalo
              valor={login.larguraCartao}
              minimo={320}
              maximo={600}
              passo={10}
              sufixo="px"
              aoAlterar={(valor) => definir("larguraCartao", valor)}
            />
          </Linha>

          <Linha rotulo="Estilo do cartão">
            <Opcoes
              valor={login.estiloCartao}
              opcoes={[
                ["solido", "Sólido"],
                ["vidro", "Vidro translúcido"],
              ]}
              aoAlterar={(valor) => definir("estiloCartao", valor)}
            />
          </Linha>

          {dividido ? (
            <Interruptor
              rotulo="Ocultar o painel da marca em telas pequenas (celular)"
              marcado={login.ocultarPainelNoCelular}
              aoAlterar={(valor) => definir("ocultarPainelNoCelular", valor)}
            />
          ) : null}
        </Secao>

        <Secao
          titulo="Marca: logo, nome e slogan"
          descricao="O nome, o slogan e a logo vêm da aba Empresa. Aqui você pode substituir só na tela de login."
        >
          <Interruptor
            rotulo="Mostrar logo"
            marcado={login.mostrarLogo}
            aoAlterar={(valor) => definir("mostrarLogo", valor)}
          />

          {login.mostrarLogo ? (
            <>
              <Interruptor
                rotulo="Usar a logo cadastrada em Empresa"
                marcado={login.usarLogoEmpresa}
                aoAlterar={(valor) => definir("usarLogoEmpresa", valor)}
              />

              {!login.usarLogoEmpresa ? (
                <Linha rotulo="Logo exclusiva da tela de login">
                  <CampoImagem
                    valor={login.logoPersonalizada}
                    maxLado={600}
                    formato="image/png"
                    aoAlterar={(valor) => definir("logoPersonalizada", valor)}
                    aoErro={setAviso}
                  />
                </Linha>
              ) : null}

              <Linha rotulo="Tamanho da logo">
                <Intervalo
                  valor={login.tamanhoLogo}
                  minimo={32}
                  maximo={280}
                  passo={4}
                  sufixo="px"
                  aoAlterar={(valor) => definir("tamanhoLogo", valor)}
                />
              </Linha>

              <Linha rotulo="Formato da logo">
                <Opcoes
                  valor={login.formaLogo}
                  opcoes={[
                    ["livre", "Livre"],
                    ["quadrada", "Quadrada"],
                    ["arredondada", "Arredondada"],
                    ["circular", "Circular"],
                  ]}
                  aoAlterar={(valor) => definir("formaLogo", valor)}
                />
              </Linha>

              <Interruptor
                rotulo="Fundo branco atrás da logo"
                marcado={login.fundoBrancoLogo}
                aoAlterar={(valor) => definir("fundoBrancoLogo", valor)}
              />
            </>
          ) : null}

          <Linha rotulo="Alinhamento da marca">
            <Opcoes
              valor={login.alinhamentoMarca}
              opcoes={[
                ["esquerda", "Esquerda"],
                ["centro", "Centro"],
                ["direita", "Direita"],
              ]}
              aoAlterar={(valor) => definir("alinhamentoMarca", valor)}
            />
          </Linha>

          <Interruptor
            rotulo="Mostrar nome da empresa"
            marcado={login.mostrarNome}
            aoAlterar={(valor) => definir("mostrarNome", valor)}
          />

          {login.mostrarNome ? (
            <>
              <Linha
                rotulo="Nome exibido no login"
                dica="Deixe vazio para usar o nome da empresa."
              >
                <Texto
                  valor={login.nomePersonalizado}
                  placeholder={tema.nome}
                  aoAlterar={(valor) => definir("nomePersonalizado", valor)}
                />
              </Linha>

              <Linha rotulo="Tamanho do nome">
                <Opcoes
                  valor={login.tamanhoNome}
                  opcoes={[
                    ["pequeno", "Pequeno"],
                    ["medio", "Médio"],
                    ["grande", "Grande"],
                    ["gigante", "Gigante"],
                  ]}
                  aoAlterar={(valor) => definir("tamanhoNome", valor)}
                />
              </Linha>
            </>
          ) : null}

          <Interruptor
            rotulo="Mostrar slogan"
            marcado={login.mostrarSlogan}
            aoAlterar={(valor) => definir("mostrarSlogan", valor)}
          />

          {login.mostrarSlogan ? (
            <>
              <Linha
                rotulo="Slogan exibido no login"
                dica="Deixe vazio para usar o slogan da empresa."
              >
                <Texto
                  valor={login.sloganPersonalizado}
                  placeholder={tema.slogan}
                  aoAlterar={(valor) => definir("sloganPersonalizado", valor)}
                />
              </Linha>

              <Linha
                rotulo="Posição do slogan"
                dica="Topo e rodapé ficam no painel (ou acima e abaixo do cartão no modelo centralizado)."
              >
                <Opcoes
                  valor={login.posicaoSlogan}
                  opcoes={[
                    ["acima-nome", "Acima do nome"],
                    ["abaixo-nome", "Abaixo do nome"],
                    ["topo-painel", "Topo do painel"],
                    ["rodape-painel", "Rodapé do painel"],
                  ]}
                  aoAlterar={(valor) => definir("posicaoSlogan", valor)}
                />
              </Linha>

              <Linha rotulo="Alinhamento do slogan">
                <Opcoes
                  valor={login.alinhamentoSlogan}
                  opcoes={[
                    ["herdar", "Igual à marca"],
                    ["esquerda", "Esquerda"],
                    ["centro", "Centro"],
                    ["direita", "Direita"],
                  ]}
                  aoAlterar={(valor) => definir("alinhamentoSlogan", valor)}
                />
              </Linha>

              <Linha rotulo="Tamanho do slogan">
                <Opcoes
                  valor={login.tamanhoSlogan}
                  opcoes={[
                    ["pequeno", "Pequeno"],
                    ["medio", "Médio"],
                    ["grande", "Grande"],
                    ["gigante", "Gigante"],
                  ]}
                  aoAlterar={(valor) => definir("tamanhoSlogan", valor)}
                />
              </Linha>
            </>
          ) : null}

          <Interruptor
            rotulo="Mostrar lista de destaques (benefícios)"
            marcado={login.mostrarDestaques}
            aoAlterar={(valor) => definir("mostrarDestaques", valor)}
          />

          {login.mostrarDestaques ? (
            <Linha rotulo="Destaques" dica="Um item por linha.">
              <Texto
                linhas={4}
                valor={login.destaques}
                aoAlterar={(valor) => definir("destaques", valor)}
              />
            </Linha>
          ) : null}

          <Interruptor
            rotulo="Mostrar contatos da empresa (telefone, e-mail, Instagram, site)"
            marcado={login.mostrarContatos}
            aoAlterar={(valor) => definir("mostrarContatos", valor)}
          />
        </Secao>

        <Secao
          titulo="Fundo e cores do painel"
          descricao="As cores principais do tema são editadas na aba Aparência e valem aqui também."
        >
          <Linha rotulo="Tipo de fundo do painel">
            <Opcoes
              valor={login.fundoPainel}
              opcoes={[
                ["degrade", "Degradê do tema"],
                ["primaria", "Cor primária"],
                ["cor", "Cor personalizada"],
                ["imagem", "Imagem"],
              ]}
              aoAlterar={(valor) => definir("fundoPainel", valor)}
            />
          </Linha>

          {login.fundoPainel === "degrade" ? (
            <Linha rotulo="Ângulo do degradê">
              <Intervalo
                valor={login.anguloDegrade}
                minimo={0}
                maximo={360}
                passo={5}
                sufixo="°"
                aoAlterar={(valor) => definir("anguloDegrade", valor)}
              />
            </Linha>
          ) : null}

          {login.fundoPainel === "cor" ? (
            <Linha rotulo="Cor do painel">
              <CampoCor
                valor={login.corPainel}
                padrao="#9333ea"
                aoAlterar={(valor) => definir("corPainel", valor)}
              />
            </Linha>
          ) : null}

          {login.fundoPainel === "imagem" ? (
            <>
              <Linha
                rotulo="Imagem de fundo"
                dica="Imagens grandes são reduzidas para 1600 px automaticamente."
              >
                <CampoImagem
                  valor={login.imagemFundo}
                  maxLado={1600}
                  formato="image/jpeg"
                  aoAlterar={(valor) => definir("imagemFundo", valor)}
                  aoErro={setAviso}
                />
              </Linha>

              <Linha
                rotulo="Modo de ajuste da imagem"
                dica="Preencher cobre todo o painel (pode cortar). Imagem inteira mostra a imagem completa. Repetir lado a lado forma um mosaico."
              >
                <Opcoes
                  valor={login.ajusteImagemFundo}
                  opcoes={[
                    ["preencher", "Preencher o painel"],
                    ["ajustar", "Imagem inteira"],
                    ["repetir", "Repetir lado a lado"],
                  ]}
                  aoAlterar={(valor) => definir("ajusteImagemFundo", valor)}
                />
              </Linha>

              <Linha
                rotulo="Tamanho da imagem (escala)"
                dica={
                  login.ajusteImagemFundo === "repetir"
                    ? "No mosaico, define a largura de cada imagem em relação ao painel."
                    : "100% é o tamanho do modo escolhido. Abaixo disso a imagem diminui; acima, aumenta."
                }
              >
                <Intervalo
                  valor={login.escalaImagemFundo}
                  minimo={10}
                  maximo={300}
                  passo={5}
                  sufixo="%"
                  aoAlterar={(valor) => definir("escalaImagemFundo", valor)}
                />
              </Linha>

              <Linha rotulo="Posição horizontal da imagem">
                <Intervalo
                  valor={login.posicaoImagemX}
                  minimo={0}
                  maximo={100}
                  sufixo="%"
                  aoAlterar={(valor) => definir("posicaoImagemX", valor)}
                />
              </Linha>

              <Linha rotulo="Posição vertical da imagem">
                <Intervalo
                  valor={login.posicaoImagemY}
                  minimo={0}
                  maximo={100}
                  sufixo="%"
                  aoAlterar={(valor) => definir("posicaoImagemY", valor)}
                />
              </Linha>

              <Linha
                rotulo="Cor atrás da imagem e da camada"
                dica="Aparece nas áreas sem imagem (quando você diminui a escala) e tinge a imagem conforme a camada abaixo."
              >
                <CampoCor
                  valor={login.corPainel}
                  padrao="#9333ea"
                  aoAlterar={(valor) => definir("corPainel", valor)}
                />
              </Linha>

              <Linha rotulo="Intensidade da camada de cor sobre a imagem">
                <Intervalo
                  valor={login.sobreposicaoImagem}
                  minimo={0}
                  maximo={90}
                  sufixo="%"
                  aoAlterar={(valor) => definir("sobreposicaoImagem", valor)}
                />
              </Linha>

              <button
                type="button"
                onClick={() => {
                  setLogin((atual) => ({
                    ...atual,
                    ajusteImagemFundo: "preencher",
                    escalaImagemFundo: 100,
                    posicaoImagemX: 50,
                    posicaoImagemY: 50,
                  }));
                }}
                className="justify-self-start rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Restaurar ajuste da imagem
              </button>
            </>
          ) : null}

          <Linha rotulo="Cor do texto no painel">
            <CampoCor
              valor={login.corTextoPainel}
              padrao="#ffffff"
              aoAlterar={(valor) => definir("corTextoPainel", valor)}
            />
          </Linha>

          <Linha
            rotulo="Cor de fundo ao redor do formulário"
            dica="Vazio usa a cor de fundo definida em Aparência."
          >
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={login.corFundoPagina || "#f1f5f9"}
                onChange={(evento) => definir("corFundoPagina", evento.target.value)}
                className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
              />
              <span className="font-mono text-xs text-slate-500">
                {login.corFundoPagina || "padrão do tema"}
              </span>
              {login.corFundoPagina ? (
                <button
                  type="button"
                  onClick={() => definir("corFundoPagina", "")}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Padrão
                </button>
              ) : null}
            </div>
          </Linha>
        </Secao>

        <Secao
          titulo="Formulário e textos"
          descricao="Títulos, rótulos, botão e opções do formulário."
        >
          <Linha rotulo="Título do formulário">
            <Texto
              valor={login.tituloFormulario}
              aoAlterar={(valor) => definir("tituloFormulario", valor)}
            />
          </Linha>
          <Linha rotulo="Subtítulo (vazio para ocultar)">
            <Texto
              valor={login.subtituloFormulario}
              aoAlterar={(valor) => definir("subtituloFormulario", valor)}
            />
          </Linha>

          <div className="grid gap-4 sm:grid-cols-2">
            <Linha rotulo="Rótulo do e-mail">
              <Texto
                valor={login.rotuloEmail}
                aoAlterar={(valor) => definir("rotuloEmail", valor)}
              />
            </Linha>
            <Linha rotulo="Placeholder do e-mail">
              <Texto
                valor={login.placeholderEmail}
                aoAlterar={(valor) => definir("placeholderEmail", valor)}
              />
            </Linha>
            <Linha rotulo="Rótulo da senha">
              <Texto
                valor={login.rotuloSenha}
                aoAlterar={(valor) => definir("rotuloSenha", valor)}
              />
            </Linha>
            <Linha rotulo="Placeholder da senha">
              <Texto
                valor={login.placeholderSenha}
                aoAlterar={(valor) => definir("placeholderSenha", valor)}
              />
            </Linha>
          </div>

          <Linha rotulo="Texto do botão">
            <Texto
              valor={login.textoBotao}
              aoAlterar={(valor) => definir("textoBotao", valor)}
            />
          </Linha>

          <Interruptor
            rotulo="Mostrar botão Mostrar/Ocultar senha"
            marcado={login.mostrarAlternarSenha}
            aoAlterar={(valor) => definir("mostrarAlternarSenha", valor)}
          />

          <Interruptor
            rotulo="Mostrar opção Manter conectado"
            marcado={login.mostrarManterConectado}
            aoAlterar={(valor) => definir("mostrarManterConectado", valor)}
          />

          {login.mostrarManterConectado ? (
            <>
              <Linha rotulo="Texto da opção Manter conectado">
                <Texto
                  valor={login.textoManterConectado}
                  aoAlterar={(valor) => definir("textoManterConectado", valor)}
                />
              </Linha>
              <Interruptor
                rotulo="Já vir marcada por padrão"
                marcado={login.manterConectadoPadrao}
                aoAlterar={(valor) => definir("manterConectadoPadrao", valor)}
              />
            </>
          ) : null}

          <Interruptor
            rotulo="Mostrar link Esqueci a senha"
            marcado={login.mostrarEsqueciSenha}
            aoAlterar={(valor) => definir("mostrarEsqueciSenha", valor)}
          />

          {login.mostrarEsqueciSenha ? (
            <Linha rotulo="Mensagem exibida ao clicar em Esqueci a senha">
              <Texto
                linhas={2}
                valor={login.mensagemEsqueciSenha}
                aoAlterar={(valor) => definir("mensagemEsqueciSenha", valor)}
              />
            </Linha>
          ) : null}
        </Secao>

        <Secao
          titulo="Suporte, rodapé e acesso de teste"
          descricao="Elementos extras da tela."
        >
          <Interruptor
            rotulo="Mostrar link de suporte"
            marcado={login.mostrarSuporte}
            aoAlterar={(valor) => definir("mostrarSuporte", valor)}
          />

          {login.mostrarSuporte ? (
            <>
              <Linha rotulo="Texto do link">
                <Texto
                  valor={login.textoSuporte}
                  aoAlterar={(valor) => definir("textoSuporte", valor)}
                />
              </Linha>
              <Linha
                rotulo="Contato do suporte"
                dica="Aceita WhatsApp (11 99999-9999), e-mail ou um endereço de site."
              >
                <Texto
                  valor={login.contatoSuporte}
                  placeholder="(11) 99999-9999"
                  aoAlterar={(valor) => definir("contatoSuporte", valor)}
                />
              </Linha>
            </>
          ) : null}

          <Interruptor
            rotulo="Mostrar rodapé"
            marcado={login.mostrarRodape}
            aoAlterar={(valor) => definir("mostrarRodape", valor)}
          />

          {login.mostrarRodape ? (
            <Linha
              rotulo="Texto do rodapé"
              dica="O nome da empresa aparece antes do texto."
            >
              <Texto
                valor={login.textoRodape}
                aoAlterar={(valor) => definir("textoRodape", valor)}
              />
            </Linha>
          ) : null}

          <Interruptor
            rotulo="Mostrar caixa de acesso de teste"
            marcado={login.mostrarAcessoTeste}
            aoAlterar={(valor) => definir("mostrarAcessoTeste", valor)}
          />

          <Linha
            rotulo="Título da aba do navegador"
            dica="Use {empresa} para inserir o nome da empresa."
          >
            <Texto
              valor={login.tituloAba}
              aoAlterar={(valor) => definir("tituloAba", valor)}
            />
          </Linha>
        </Secao>

        <Secao
          titulo="Segurança e sessão"
          descricao="Valem neste navegador. Com o banco de dados, o servidor passa a aplicar essas regras."
        >
          <Linha rotulo="Tentativas erradas antes de bloquear">
            <Intervalo
              valor={login.maxTentativas}
              minimo={3}
              maximo={10}
              aoAlterar={(valor) => definir("maxTentativas", valor)}
            />
          </Linha>
          <Linha rotulo="Tempo de bloqueio">
            <Intervalo
              valor={login.bloqueioSegundos}
              minimo={10}
              maximo={300}
              passo={5}
              sufixo="s"
              aoAlterar={(valor) => definir("bloqueioSegundos", valor)}
            />
          </Linha>
          <Linha rotulo="Duração da sessão">
            <Intervalo
              valor={login.duracaoSessaoHoras}
              minimo={1}
              maximo={72}
              sufixo="h"
              aoAlterar={(valor) => definir("duracaoSessaoHoras", valor)}
            />
          </Linha>
        </Secao>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-4 shadow-sm xl:sticky xl:top-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Pré-visualização</h2>
          <Opcoes
            valor={dispositivo}
            opcoes={[
              ["desktop", "Computador"],
              ["celular", "Celular"],
            ]}
            aoAlterar={setDispositivo}
          />
        </div>

        <div ref={moldura} className="w-full">
          <div
            className="relative mx-auto overflow-hidden rounded-2xl border border-slate-200"
            style={{ width: largura * escala, height: altura * escala }}
          >
            <div
              className="pointer-events-none absolute left-0 top-0 origin-top-left"
              style={{
                width: largura,
                height: altura,
                transform: `scale(${escala})`,
              }}
            >
              <TelaLogin tema={tema} login={login} previa />
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          A prévia usa as cores, o nome e a logo atuais do sistema. Para testar
          o login de verdade, use o botão Ver tela real.
        </p>
      </div>
    </div>
  );
}