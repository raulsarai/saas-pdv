"use client";

export type DadosCnpj = {
  nome: string;
  fantasia: string;
  telefone: string;
  email: string;
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
};

type Parcial = Partial<DadosCnpj>;

async function consultar(url: string) {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 8000);

  try {
    const resposta = await fetch(url, { signal: controle.signal });

    if (!resposta.ok) return null;

    return await resposta.json();
  } catch {
    return null;
  } finally {
    clearTimeout(limite);
  }
}

function telefoneFormatado(ddd: unknown, numero: unknown) {
  const d = String(ddd ?? "").replace(/\D/g, "");
  const n = String(numero ?? "").replace(/\D/g, "");

  if (!n) return "";
  if (!d) return n;

  return `(${d}) ${n}`;
}

async function pelaBrasilApi(digitos: string): Promise<Parcial | null> {
  const dados = await consultar(`https://brasilapi.com.br/api/cnpj/v1/${digitos}`);

  if (!dados || dados.erro) return null;

  return {
    nome: dados.razao_social ?? "",
    fantasia: dados.nome_fantasia ?? "",
    telefone: telefoneFormatado(dados.ddd, dados.telefone),
    email: dados.email ?? "",
    cep: dados.cep ?? "",
    rua: dados.logradouro ?? "",
    numero: dados.numero ?? "",
    bairro: dados.bairro ?? "",
    cidade: dados.municipio ?? "",
    uf: dados.uf ?? "",
  };
}

async function peloCnpjWs(digitos: string): Promise<Parcial | null> {
  const dados = await consultar(`https://publica.cnpj.ws/cnpj/${digitos}`);

  if (!dados || dados.erro) return null;

  const estabelecimento = dados.estabelecimento ?? {};

  return {
    nome: dados.razao_social ?? "",
    fantasia: estabelecimento.nome_fantasia ?? "",
    telefone: telefoneFormatado(estabelecimento.ddd1, estabelecimento.telefone1),
    email: estabelecimento.email ?? "",
    cep: estabelecimento.cep ?? "",
    rua: estabelecimento.logradouro ?? "",
    numero: estabelecimento.numero ?? "",
    bairro: estabelecimento.bairro ?? "",
    cidade: estabelecimento.cidade?.nome ?? "",
    uf: estabelecimento.estado?.sigla ?? "",
  };
}

function juntar(primeiro: Parcial | null, segundo: Parcial | null): DadosCnpj | null {
  if (!primeiro && !segundo) return null;

  const base = primeiro ?? {};
  const extra = segundo ?? {};

  function escolher(chave: keyof DadosCnpj) {
    const valor = String(base[chave] ?? "").trim();

    return valor || String(extra[chave] ?? "").trim();
  }

  return {
    nome: escolher("nome"),
    fantasia: escolher("fantasia"),
    telefone: escolher("telefone"),
    email: escolher("email"),
    cep: escolher("cep"),
    rua: escolher("rua"),
    numero: escolher("numero"),
    bairro: escolher("bairro"),
    cidade: escolher("cidade"),
    uf: escolher("uf"),
  };
}

export async function buscarCnpj(documento: string): Promise<DadosCnpj | null> {
  const digitos = documento.replace(/\D/g, "");

  if (digitos.length !== 14) return null;

  const brasilApi = await pelaBrasilApi(digitos);
  const incompleto =
    !brasilApi ||
    !brasilApi.email ||
    !brasilApi.telefone ||
    !brasilApi.rua ||
    !brasilApi.cidade;

  const cnpjWs = incompleto ? await peloCnpjWs(digitos) : null;

  return juntar(brasilApi, cnpjWs);
}
