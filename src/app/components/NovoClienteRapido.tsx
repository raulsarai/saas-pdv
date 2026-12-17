"use client";

import { useEffect, useRef, useState } from "react";
import { Campo } from "./ui";
import EtiquetaPlano from "./EtiquetaPlano";
import { usePlano } from "../lib/usePlano";
import { buscarCep } from "../lib/cep";
import { registrarConsentimento } from "../lib/crm";
import {
  classeInput,
  formatarCep,
  formatarDocumento,
  formatarTelefone,
} from "../lib/dominio";

type NovoCliente = { id: string; nome: string; telefone: string };

type Props = {
  nomesExistentes: string[];
  completo?: boolean;
  aoCriar: (cliente: NovoCliente) => void;
  aoFechar: () => void;
};

const vazio = {
  nome: "",
  telefone: "",
  documento: "",
  email: "",
  nascimento: "",
  cep: "",
  rua: "",
  numero: "",
  bairro: "",
  cidade: "",
  uf: "",
  observacoes: "",
};

export default function NovoClienteRapido({
  nomesExistentes,
  completo = true,
  aoCriar,
  aoFechar,
}: Props) {
  const { permite } = usePlano();
  const podeNascimento = permite("cli.nascimento");
  const podeMarketing = permite("cli.marketing");
  const [dados, setDados] = useState(vazio);
  const [maisDados, setMaisDados] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const cepPreenchido = useRef({ rua: "", bairro: "", cidade: "", uf: "" });

  function alterar(chave: keyof typeof vazio, valor: string) {
    setDados((atual) => ({ ...atual, [chave]: valor }));
    setErro("");
  }

  async function consultarCep(valor: string) {
    const digitos = valor.replace(/\D/g, "");

    if (digitos.length !== 8) return;

    setBuscandoCep(true);

    try {
      const endereco = await buscarCep(digitos);

      if (!endereco) return;

      const anterior = cepPreenchido.current;
      const aplicado = { rua: "", bairro: "", cidade: "", uf: "" };

      setDados((atual) => {
        aplicado.rua =
          !atual.rua.trim() || atual.rua === anterior.rua ? endereco.rua : atual.rua;
        aplicado.bairro =
          !atual.bairro.trim() || atual.bairro === anterior.bairro
            ? endereco.bairro
            : atual.bairro;
        aplicado.cidade =
          !atual.cidade.trim() || atual.cidade === anterior.cidade
            ? endereco.cidade
            : atual.cidade;
        aplicado.uf =
          !atual.uf.trim() || atual.uf === anterior.uf ? endereco.uf : atual.uf;

        return { ...atual, cep: endereco.cep, ...aplicado };
      });

      cepPreenchido.current = aplicado;
    } finally {
      setBuscandoCep(false);
    }
  }

  async function enviar() {
    if (salvando) return;

    const nome = dados.nome.trim();
    const celular = dados.telefone.replace(/\D/g, "");

    if (!nome) {
      setErro("Informe o nome do cliente.");
      return;
    }

    if (celular.length !== 11 || celular[2] !== "9") {
      setErro("Informe um celular válido com DDD, por exemplo (11) 99999-9999.");
      return;
    }

    if (
      nomesExistentes.some(
        (item) => item.trim().toLowerCase() === nome.toLowerCase(),
      )
    ) {
      setErro(
        "Já existe um cliente com este nome. Selecione-o na lista ou use um nome diferente.",
      );
      return;
    }

    setErro("");
    setSalvando(true);

    try {
      const resposta = await fetch("/api/v1/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...dados, nome }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível cadastrar o cliente.");
        return;
      }

      if (corpo?.id) {
        await registrarConsentimento(corpo.id, marketing).catch(() => null);
      }

      aoCriar({ id: corpo?.id ?? "", nome, telefone: dados.telefone });
    } catch {
      setErro("Não foi possível salvar. Verifique a conexão e tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape" && !salvando) aoFechar();
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salvando]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget && !salvando) aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cliente-rapido-titulo"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="cliente-rapido-titulo" className="text-lg font-bold text-slate-900">
          Novo cliente
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Informe nome e celular agora. O cliente já entra nesta venda, e você pode
          completar o cadastro depois.
        </p>

        <form
          className="mt-5 grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            enviar();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome *">
              <input
                autoFocus
                value={dados.nome}
                onChange={(evento) => alterar("nome", evento.target.value)}
                className={classeInput}
                placeholder="Nome completo"
              />
            </Campo>
            <Campo rotulo="Celular / WhatsApp *">
              <input
                inputMode="tel"
                maxLength={15}
                value={dados.telefone}
                onChange={(evento) =>
                  alterar("telefone", formatarTelefone(evento.target.value))
                }
                className={classeInput}
                placeholder="(11) 99999-9999"
              />
            </Campo>
          </div>

          {completo ? (
            <button
            type="button"
            onClick={() => setMaisDados((atual) => !atual)}
            className="text-left text-sm font-semibold text-purple-700 hover:text-purple-800"
          >
            {maisDados
              ? "− Ocultar cadastro completo"
              : "+ Preencher cadastro completo (opcional)"}
          </button>
          ) : (
            <p className="text-xs text-slate-500">
              Cadastro completo (documento, endereço e nascimento) disponível no plano Pro.
            </p>
          )}

          {completo && maisDados ? (
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="CPF ou CNPJ">
                  <input
                    inputMode="numeric"
                    value={dados.documento}
                    onChange={(evento) =>
                      alterar("documento", formatarDocumento(evento.target.value))
                    }
                    className={classeInput}
                    placeholder="000.000.000-00"
                  />
                </Campo>
                <Campo rotulo="E-mail">
                  <input
                    type="email"
                    value={dados.email}
                    onChange={(evento) => alterar("email", evento.target.value)}
                    className={classeInput}
                    placeholder="cliente@email.com"
                  />
                </Campo>
              </div>

              <Campo rotulo="Nascimento">
                <input
                  type="date"
                disabled={!podeNascimento}
                  value={dados.nascimento}
                  onChange={(evento) => alterar("nascimento", evento.target.value)}
                  className={classeInput + " disabled:cursor-not-allowed disabled:opacity-50"}
                />
              <EtiquetaPlano recurso="cli.nascimento" className="mt-1" />
              </Campo>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
                <Campo rotulo="CEP">
                  <input
                    inputMode="numeric"
                    value={dados.cep}
                    onChange={(evento) => {
                      const formatado = formatarCep(evento.target.value);

                      alterar("cep", formatado);
                      consultarCep(formatado);
                    }}
                    className={classeInput}
                    placeholder="00000-000"
                  />
                  {buscandoCep ? (
                    <p className="text-xs text-slate-500">Buscando endereço...</p>
                  ) : null}
                </Campo>
                <Campo rotulo="Rua">
                  <input
                    value={dados.rua}
                    onChange={(evento) => alterar("rua", evento.target.value)}
                    className={classeInput}
                  />
                </Campo>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]">
                <Campo rotulo="Número">
                  <input
                    value={dados.numero}
                    onChange={(evento) => alterar("numero", evento.target.value)}
                    className={classeInput}
                  />
                </Campo>
                <Campo rotulo="Bairro">
                  <input
                    value={dados.bairro}
                    onChange={(evento) => alterar("bairro", evento.target.value)}
                    className={classeInput}
                  />
                </Campo>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,100px)]">
                <Campo rotulo="Cidade">
                  <input
                    value={dados.cidade}
                    onChange={(evento) => alterar("cidade", evento.target.value)}
                    className={classeInput}
                  />
                </Campo>
                <Campo rotulo="UF">
                  <input
                    maxLength={2}
                    value={dados.uf}
                    onChange={(evento) =>
                      alterar("uf", evento.target.value.toUpperCase())
                    }
                    className={classeInput}
                    placeholder="SP"
                  />
                </Campo>
              </div>

              <Campo rotulo="Observações">
                <textarea
                  value={dados.observacoes}
                  onChange={(evento) => alterar("observacoes", evento.target.value)}
                  className={classeInput + " min-h-[72px] resize-y"}
                  placeholder="Preferências, restrições, lembretes"
                />
              </Campo>
            </div>
          ) : null}

          <label className={"flex items-start gap-3 rounded-2xl bg-slate-50 p-3" + (podeMarketing ? "" : " cursor-not-allowed opacity-60")}>
            <input
              type="checkbox"
              checked={marketing && podeMarketing}
              disabled={!podeMarketing}
              onChange={(evento) => setMarketing(evento.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span className="text-sm text-slate-600">
              <strong className="block font-semibold text-slate-800">
                Aceita receber promoções e novidades
                <EtiquetaPlano recurso="cli.marketing" className="ml-1.5 align-middle" />
              </strong>
              Consentimento registrado com data e hora.
            </span>
          </label>

          {erro ? (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700"
            >
              {erro}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={salvando}
              onClick={aoFechar}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {salvando ? "Salvando..." : "Cadastrar e usar na venda"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
