"use client";

import { useEffect, useRef, useState } from "react";
import { Campo } from "./ui";
import { useDados } from "../dados/DadosProvider";
import {
  classeInput,
  criarFornecedorVazio,
  formatarCep,
  formatarDocumento,
  formatarTelefone,
  vinculosDoProduto,
} from "../lib/dominio";
import type { Fornecedor } from "../lib/dominio";

type Props = {
  editarId: string | null;
  aoFechar: () => void;
};

export default function NovoFornecedorRapido({ editarId, aoFechar }: Props) {
  const {
    fornecedores,
    fornecedorForm,
    setFornecedorForm,
    erroFornecedor,
    setErroFornecedor,
    salvarFornecedor,
    setProduto,
  } = useDados();

  const [dados, setDados] = useState<Fornecedor>(() => {
    const existente = editarId
      ? fornecedores.find((item) => item.id === editarId)
      : undefined;

    return { ...criarFornecedorVazio(), ...(existente ?? {}) };
  });
  const [maisDados, setMaisDados] = useState(Boolean(editarId));
  const [fase, setFase] = useState<"edicao" | "enviar" | "resultado">("edicao");
  const [erroLocal, setErroLocal] = useState("");
  const idsAntes = useRef<Set<string>>(new Set());
  const formularioAnterior = useRef<Fornecedor>(fornecedorForm);

  function alterar(chave: keyof Fornecedor, valor: string) {
    setDados((atual) => ({ ...atual, [chave]: valor }));
  }

  function restaurarEFechar() {
    setFornecedorForm(formularioAnterior.current);
    setErroFornecedor("");
    aoFechar();
  }

  function enviar() {
    const nome = dados.nome.trim();

    if (!nome) {
      setErroLocal("Informe o nome do fornecedor.");
      return;
    }

    setErroLocal("");
    setErroFornecedor("");
    idsAntes.current = new Set(fornecedores.map((item) => item.id));
    setFornecedorForm({ ...dados, nome });
    setFase("enviar");
  }

  useEffect(() => {
    if (fase !== "enviar") return;
    if (fornecedorForm.id !== dados.id || fornecedorForm.nome !== dados.nome.trim()) return;

    setFase("resultado");
    salvarFornecedor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, fornecedorForm]);

  useEffect(() => {
    if (fase !== "resultado") return;

    if (erroFornecedor) {
      setErroLocal(erroFornecedor);
      setErroFornecedor("");
      setFase("edicao");
      return;
    }

    const novo = fornecedores.find((item) => !idsAntes.current.has(item.id));

    if (novo) {
      setProduto((atual) => {
        const vinculos = vinculosDoProduto(atual);

        if (vinculos.some((vinculo) => vinculo.fornecedorId === novo.id)) return atual;

        const lista = [
          ...vinculos,
          {
            fornecedorId: novo.id,
            principal: vinculos.length === 0,
            codigoFornecedor: "",
            ultimoCusto: null,
            prazoDias: null,
            ativo: true,
          },
        ];

        return {
          ...atual,
          fornecedores: lista,
          fornecedorId:
            lista.find((vinculo) => vinculo.principal)?.fornecedorId ?? "",
        };
      });
    }

    restaurarEFechar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, erroFornecedor, fornecedores]);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape" && fase === "edicao") restaurarEFechar();
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const ocupado = fase !== "edicao";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget && !ocupado) restaurarEFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="forn-rapido-titulo"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <h2 id="forn-rapido-titulo" className="text-lg font-bold text-slate-900">
          {editarId ? "Completar cadastro do fornecedor" : "Novo fornecedor"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {editarId
            ? "Atualize os dados do fornecedor. As mudanças valem para todos os produtos."
            : "Informe o básico agora. Ele já entra neste produto, e você pode completar o resto depois."}
        </p>

        <form
          className="mt-5 grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (!ocupado) enviar();
          }}
        >
          <Campo rotulo="Nome do fornecedor *">
            <input
              autoFocus
              value={dados.nome}
              onChange={(evento) => alterar("nome", evento.target.value)}
              className={classeInput}
              placeholder="Ex.: Atacado Bella"
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Telefone / WhatsApp">
              <input
                inputMode="tel"
                value={dados.telefone}
                onChange={(evento) =>
                  alterar("telefone", formatarTelefone(evento.target.value))
                }
                className={classeInput}
                placeholder="(11) 99999-9999"
              />
            </Campo>
            <Campo rotulo="Responsável / contato">
              <input
                value={dados.contato}
                onChange={(evento) => alterar("contato", evento.target.value)}
                className={classeInput}
                placeholder="Nome da pessoa"
              />
            </Campo>
          </div>

          <button
            type="button"
            onClick={() => setMaisDados((atual) => !atual)}
            className="text-left text-sm font-semibold text-purple-700 hover:text-purple-800"
          >
            {maisDados ? "− Ocultar dados completos" : "+ Preencher dados completos (opcional)"}
          </button>

          {maisDados ? (
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="CNPJ ou CPF">
                  <input
                    inputMode="numeric"
                    value={dados.documento ?? ""}
                    onChange={(evento) =>
                      alterar("documento", formatarDocumento(evento.target.value))
                    }
                    className={classeInput}
                    placeholder="00.000.000/0000-00"
                  />
                </Campo>
                <Campo rotulo="E-mail">
                  <input
                    inputMode="email"
                    value={dados.email}
                    onChange={(evento) => alterar("email", evento.target.value)}
                    className={classeInput}
                    placeholder="contato@fornecedor.com"
                  />
                </Campo>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
                <Campo rotulo="CEP">
                  <input
                    inputMode="numeric"
                    value={dados.cep}
                    onChange={(evento) => alterar("cep", formatarCep(evento.target.value))}
                    className={classeInput}
                    placeholder="00000-000"
                  />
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
                    onChange={(evento) => alterar("uf", evento.target.value.toUpperCase())}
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
                  placeholder="Prazo de entrega, pedido mínimo, condições de pagamento..."
                />
              </Campo>
            </div>
          ) : null}

          {erroLocal ? (
            <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
              {erroLocal}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={ocupado}
              onClick={restaurarEFechar}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={ocupado}
              className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {ocupado
                ? "Salvando..."
                : editarId
                  ? "Salvar fornecedor"
                  : "Cadastrar e adicionar ao produto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
