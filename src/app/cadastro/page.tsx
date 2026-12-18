"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { autenticar, salvarSessao } from "../lib/autenticacao";
import { storageKeys } from "../lib/dominio";

type Tipo = "comercio" | "servico" | "ambos";

const RAMOS_COMERCIO = [
  { v: "moda", l: "Moda e acessórios" },
  { v: "cosmeticos", l: "Cosméticos e perfumaria" },
  { v: "alimentos", l: "Alimentos e bebidas" },
  { v: "papelaria_presentes", l: "Papelaria e presentes" },
  { v: "casa_decoracao", l: "Casa e decoração" },
  { v: "mercado", l: "Mercado e conveniência" },
  { v: "pet", l: "Pet shop" },
  { v: "saude_suplementos", l: "Saúde e suplementos" },
  { v: "outro_comercio", l: "Outro tipo de comércio" },
];

const RAMOS_SERVICO = [
  { v: "salao", l: "Salão de beleza" },
  { v: "barbearia", l: "Barbearia" },
  { v: "estetica", l: "Estética e spa" },
  { v: "unhas", l: "Manicure e nail designer" },
  { v: "clinica", l: "Clínica de estética" },
  { v: "tatuagem", l: "Tatuagem e piercing" },
  { v: "pet_banho", l: "Banho e tosa" },
  { v: "outro_servico", l: "Outro tipo de serviço" },
];

const ORIGENS = [
  { v: "instagram", l: "Instagram" },
  { v: "facebook", l: "Facebook" },
  { v: "google", l: "Pesquisa no Google" },
  { v: "youtube", l: "YouTube" },
  { v: "tiktok", l: "TikTok" },
  { v: "whatsapp", l: "WhatsApp" },
  { v: "indicacao", l: "Indicação de alguém" },
  { v: "evento", l: "Evento ou feira" },
  { v: "outro", l: "Outro" },
];

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE",
  "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const TITULOS = ["Sua loja", "Seus dados", "Acesso", "Celular", "Quase lá"];

const classeCampo =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-800 outline-none placeholder:text-slate-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 disabled:bg-slate-100";

const classeBotaoPrimario =
  "rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60";

const classeBotaoSecundario =
  "rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";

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

function mascararWhatsapp(valor: string) {
  const d = valor.replace(/\D/g, "").slice(0, 11);

  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;

  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function mascararCep(valor: string) {
  const d = valor.replace(/\D/g, "").slice(0, 8);

  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

export default function CadastroPage() {
  const [etapa, setEtapa] = useState(1);

  const [nomeLoja, setNomeLoja] = useState("");
  const [tipo, setTipo] = useState<Tipo | "">("");
  const [ramo, setRamo] = useState("");

  const [nome, setNome] = useState("");
  const [cep, setCep] = useState("");
  const [rua, setRua] = useState("");
  const [numero, setNumero] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const [whatsapp, setWhatsapp] = useState("");

  const [origemLead, setOrigemLead] = useState("");
  const [origemDetalhe, setOrigemDetalhe] = useState("");
  const [aceite, setAceite] = useState(false);

  const [website, setWebsite] = useState("");
  const [plano, setPlano] = useState("essencial");
  const [origem, setOrigem] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [dica, setDica] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [emailStatus, setEmailStatus] = useState<"idle" | "checando" | "livre" | "existe">("idle");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const escolhido = params.get("plano");

    if (escolhido && ["essencial", "pro", "scale"].includes(escolhido)) setPlano(escolhido);

    const coletado: Record<string, string> = {};

    for (const chave of ["utm_source", "utm_medium", "utm_campaign"]) {
      const valor = params.get(chave);
      if (valor) coletado[chave] = valor.slice(0, 80);
    }

    if (document.referrer) coletado.referrer = document.referrer.slice(0, 200);

    setOrigem(coletado);
  }, []);

  useEffect(() => {
    const valor = email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(valor)) {
      setEmailStatus("idle");
      return;
    }

    setEmailStatus("checando");

    const controle = new AbortController();

    const temporizador = setTimeout(async () => {
      try {
        const resposta = await fetch("/api/public/cadastro/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: valor }),
          signal: controle.signal,
        });

        if (!resposta.ok) {
          setEmailStatus("idle");
          return;
        }

        const dados = (await resposta.json()) as { disponivel: boolean };

        setEmailStatus(dados.disponivel ? "livre" : "existe");
      } catch {
        if (!controle.signal.aborted) setEmailStatus("idle");
      }
    }, 500);

    return () => {
      clearTimeout(temporizador);
      controle.abort();
    };
  }, [email]);

  const ramos =
    tipo === "comercio"
      ? RAMOS_COMERCIO
      : tipo === "servico"
        ? RAMOS_SERVICO
        : tipo === "ambos"
          ? [...RAMOS_COMERCIO, ...RAMOS_SERVICO]
          : [];

  function escolherTipo(novo: Tipo) {
    setTipo(novo);
    setRamo("");
  }

  async function buscarCep(valor: string) {
    const digitos = valor.replace(/\D/g, "");

    if (digitos.length !== 8) return;

    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
      const dados = (await resposta.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };

      if (dados.erro) return;

      if (dados.logradouro) setRua(dados.logradouro);
      if (dados.bairro) setBairro(dados.bairro);
      if (dados.localidade) setCidade(dados.localidade);
      if (dados.uf) setUf(dados.uf);
    } catch {
      // o endereço pode ser preenchido à mão
    }
  }

  function validarEtapa(): string {
    if (etapa === 1) {
      if (nomeLoja.trim().length < 2) return "Informe o nome da loja.";
      if (!tipo) return "Escolha se você trabalha com comércio, serviço ou os dois.";
      if (!ramo) return "Escolha o seu ramo.";
    }

    if (etapa === 2) {
      if (nome.trim().length < 3) return "Informe seu nome completo.";
      if (cep.replace(/\D/g, "").length !== 8) return "Informe o CEP completo.";
      if (rua.trim().length < 2) return "Informe a rua.";
      if (!numero.trim()) return "Informe o número.";
      if (cidade.trim().length < 2) return "Informe a cidade.";
      if (!uf) return "Escolha o estado.";
    }

    if (etapa === 3) {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Informe um e-mail válido.";
      if (emailStatus === "existe") return "Já existe uma loja com este e-mail. Entre na sua conta ou recupere a senha.";
      if (emailStatus === "checando") return "Aguarde a verificação do e-mail.";
      if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
      if (senha !== confirmarSenha) return "As senhas não coincidem. Digite a mesma senha nos dois campos.";
    }

    if (etapa === 4) {
      const digitos = whatsapp.replace(/\D/g, "");

      if (digitos.length !== 11 || digitos[2] !== "9") {
        return "Informe um celular válido, com DDD. Exemplo: (11) 90000-0000.";
      }
    }

    return "";
  }

  function avancar() {
    const problema = validarEtapa();

    if (problema) {
      setErro("");
      setDica(problema);
      return;
    }

    setErro("");
    setDica("");
    setEtapa((atual) => atual + 1);
  }

  function voltar() {
    setErro("");
    setDica("");
    setEtapa((atual) => Math.max(1, atual - 1));
  }

  async function concluir(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (ocupado) return;

    setErro("");

    if (!origemLead) {
      setDica("Escolha uma das opções para continuar.");
      return;
    }

    if (!aceite) {
      setDica("Marque o aceite dos Termos de Uso e da Política de Privacidade para continuar.");
      return;
    }

    setOcupado(true);

    const resposta = await fetch("/api/public/cadastro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nomeLoja,
        tipoNegocio: tipo,
        ramo,
        nome,
        cep,
        rua,
        numero,
        bairro,
        cidade,
        uf,
        email,
        senha,
        whatsapp,
        origemLead,
        origemDetalhe,
        plano,
        aceiteTermos: aceite,
        website,
        origem,
      }),
    }).catch(() => null);

    if (!resposta) {
      setOcupado(false);
      setErro("Sem conexão. Verifique a internet e tente de novo.");
      return;
    }

    if (!resposta.ok) {
      const corpo = await resposta.json().catch(() => null);

      setOcupado(false);
      setErro(corpo?.message ?? "Não foi possível concluir o cadastro.");
      return;
    }

    document.cookie = "active_tenant_id=; Max-Age=0; Path=/; SameSite=Lax";

    const login = await autenticar(email, senha);

    if (!login.ok) {
      setOcupado(false);
      setErro("Sua conta foi criada, mas não conseguimos entrar automaticamente. Use a tela de login.");
      return;
    }

    limparCacheLocal();
    salvarSessao(login.sessao, true);
    window.location.assign("/escolher-plano?plano=" + plano);
  }

  const total = TITULOS.length;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <form onSubmit={concluir} className="w-full max-w-md space-y-5 rounded-3xl bg-white p-8 shadow-lg">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">
            Etapa {etapa} de {total} · {TITULOS[etapa - 1]}
          </p>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            {TITULOS.map((titulo, indice) => (
              <span
                key={titulo}
                className={`h-1.5 flex-1 rounded-full ${indice < etapa ? "bg-purple-600" : "bg-slate-200"}`}
              />
            ))}
          </div>
          {etapa === 1 ? (
            <p className="mt-3 text-sm text-slate-500">14 dias grátis para testar tudo. Sem cartão de crédito.</p>
          ) : null}
        </div>

        {etapa === 1 ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Conte sobre a sua loja</h1>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Nome da loja
              <input
                value={nomeLoja}
                onChange={(e) => setNomeLoja(e.target.value)}
                placeholder="Studio Maria Beleza"
                className={classeCampo}
              />
            </label>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium text-slate-700">O que você faz?</legend>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["comercio", "Comércio"],
                    ["servico", "Serviço"],
                    ["ambos", "Os dois"],
                  ] as [Tipo, string][]
                ).map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => escolherTipo(valor)}
                    className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                      tipo === valor
                        ? "border-purple-600 bg-purple-50 text-purple-700"
                        : "border-slate-300 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            </fieldset>

            {tipo ? (
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Ramo
                <select value={ramo} onChange={(e) => setRamo(e.target.value)} className={classeCampo}>
                  <option value="">Escolha seu ramo</option>
                  {ramos.map((item) => (
                    <option key={item.v} value={item.v}>
                      {item.l}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}

        {etapa === 2 ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Seus dados</h1>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Seu nome completo
              <input
                autoComplete="name"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Maria da Silva"
                className={classeCampo}
              />
            </label>

            <p className="text-sm font-medium text-slate-700">Endereço da loja</p>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              CEP
              <input
                inputMode="numeric"
                autoComplete="postal-code"
                value={cep}
                onChange={(e) => {
                  const novo = mascararCep(e.target.value);
                  setCep(novo);
                  void buscarCep(novo);
                }}
                placeholder="00000-000"
                className={classeCampo}
              />
            </label>

            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Rua
                <input value={rua} onChange={(e) => setRua(e.target.value)} className={classeCampo} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Número
                <input value={numero} onChange={(e) => setNumero(e.target.value)} className={classeCampo} />
              </label>
            </div>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Bairro
              <input value={bairro} onChange={(e) => setBairro(e.target.value)} className={classeCampo} />
            </label>

            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                Cidade
                <input value={cidade} onChange={(e) => setCidade(e.target.value)} className={classeCampo} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                UF
                <select value={uf} onChange={(e) => setUf(e.target.value)} className={classeCampo}>
                  <option value="">--</option>
                  {UFS.map((sigla) => (
                    <option key={sigla} value={sigla}>
                      {sigla}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : null}

        {etapa === 3 ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Crie seu acesso</h1>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              E-mail
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                className={classeCampo}
              />
            </label>

            {emailStatus === "checando" ? (
              <p className="-mt-2 text-xs text-slate-500">Verificando e-mail...</p>
            ) : null}
            {emailStatus === "livre" ? (
              <p className="-mt-2 text-xs font-medium text-emerald-600">E-mail disponível.</p>
            ) : null}
            {emailStatus === "existe" ? (
              <p role="alert" className="-mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                Já existe uma loja com este e-mail.{" "}
                <Link href="/login" className="underline">
                  Entrar
                </Link>
                {" · "}
                <Link href="/recuperar-senha" className="underline">
                  Recuperar senha
                </Link>
              </p>
            ) : null}

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Senha
              <span className="relative block">
                <input
                  minLength={8}
                  type={mostrarSenha ? "text" : "password"}
                  autoComplete="new-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                  className={`${classeCampo} pr-24`}
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((atual) => !atual)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                >
                  {mostrarSenha ? "Ocultar" : "Mostrar"}
                </button>
              </span>
            </label>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Confirme a senha
              <input
                minLength={8}
                type={mostrarSenha ? "text" : "password"}
                autoComplete="off"
                value={confirmarSenha}
                onChange={(e) => setConfirmarSenha(e.target.value)}
                onPaste={(e) => e.preventDefault()}
                onCopy={(e) => e.preventDefault()}
                onCut={(e) => e.preventDefault()}
                onDrop={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                placeholder="Digite a senha novamente"
                aria-invalid={confirmarSenha.length > 0 && confirmarSenha !== senha}
                className={classeCampo}
              />
              {confirmarSenha.length > 0 && confirmarSenha !== senha ? (
                <span className="text-xs font-normal text-rose-600">As senhas não coincidem.</span>
              ) : null}
            </label>
          </div>
        ) : null}

        {etapa === 4 ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Qual é o seu celular?</h1>
            <p className="text-sm text-slate-500">
              Vamos usar o número para avisos sobre o seu teste e para o nosso suporte falar com você.
            </p>

            <label className="grid gap-1 text-sm font-medium text-slate-700">
              Celular com DDD
              <input
                inputMode="tel"
                autoComplete="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(mascararWhatsapp(e.target.value))}
                placeholder="(11) 90000-0000"
                className={classeCampo}
              />
            </label>
          </div>
        ) : null}

        {etapa === 5 ? (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Como você conheceu o LumosPDV?</h1>

            <div className="grid grid-cols-2 gap-2">
              {ORIGENS.map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => {
                    setOrigemLead(item.v);
                    setDica("");
                  }}
                  className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                    origemLead === item.v
                      ? "border-purple-600 bg-purple-50 text-purple-700"
                      : "border-slate-300 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {item.l}
                </button>
              ))}
            </div>

            {!origemLead ? <p className="text-xs text-slate-500">Escolha uma opção para criar sua conta.</p> : null}

            {origemLead === "indicacao" || origemLead === "outro" ? (
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                {origemLead === "indicacao" ? "Quem indicou? (opcional)" : "Conte qual foi (opcional)"}
                <input
                  maxLength={120}
                  value={origemDetalhe}
                  onChange={(e) => setOrigemDetalhe(e.target.value)}
                  className={classeCampo}
                />
              </label>
            ) : null}

            <input
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              name="website"
            />

            <label className="flex items-start gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => {
                  setAceite(e.target.checked);
                  setDica("");
                }}
                className="mt-1 h-4 w-4 accent-purple-600"
              />
              <span>
                Li e aceito os{" "}
                <Link href="/termos" target="_blank" className="font-semibold text-purple-700 underline">
                  Termos de Uso
                </Link>{" "}
                e a{" "}
                <Link href="/privacidade" target="_blank" className="font-semibold text-purple-700 underline">
                  Política de Privacidade
                </Link>
                .
              </span>
            </label>
          </div>
        ) : null}

        {erro ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        {dica && !erro ? (
          <p role="status" className="rounded-xl bg-purple-50 px-4 py-2 text-sm font-medium text-purple-800">
            {dica}
          </p>
        ) : null}

        <div className="flex gap-3">
          {etapa > 1 ? (
            <button type="button" disabled={ocupado} onClick={voltar} className={classeBotaoSecundario}>
              Voltar
            </button>
          ) : null}

          {etapa < total ? (
            <button type="button" disabled={ocupado} onClick={avancar} className={`${classeBotaoPrimario} flex-1`}>
              Continuar
            </button>
          ) : (
            <button
              type="submit"
              disabled={ocupado || !origemLead || !aceite}
              className={`${classeBotaoPrimario} flex-1`}
            >
              {ocupado ? "Criando sua loja..." : "Criar minha conta"}
            </button>
          )}
        </div>

        <p className="text-center text-sm text-slate-500">
          Já tem conta?{" "}
          <Link href="/login" className="font-semibold text-purple-700">
            Entrar
          </Link>
        </p>
      </form>
    </main>
  );
}
