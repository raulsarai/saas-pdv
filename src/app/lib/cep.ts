"use client";

export type EnderecoCep = {
  cep: string;
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
};

async function consultar(url: string) {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 6000);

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

export async function buscarCep(cep: string): Promise<EnderecoCep | null> {
  const digitos = cep.replace(/\D/g, "");

  if (digitos.length !== 8) return null;

  const viaCep = await consultar(`https://viacep.com.br/ws/${digitos}/json/`);

  if (viaCep && !viaCep.erro) {
    return {
      cep: viaCep.cep ?? cep,
      rua: viaCep.logradouro ?? "",
      bairro: viaCep.bairro ?? "",
      cidade: viaCep.localidade ?? "",
      uf: viaCep.uf ?? "",
    };
  }

  const brasilApi = await consultar(`https://brasilapi.com.br/api/cep/v1/${digitos}`);

  if (brasilApi && brasilApi.street) {
    return {
      cep: brasilApi.cep ?? cep,
      rua: brasilApi.street ?? "",
      bairro: brasilApi.neighborhood ?? "",
      cidade: brasilApi.city ?? "",
      uf: brasilApi.state ?? "",
    };
  }

  return null;
}
