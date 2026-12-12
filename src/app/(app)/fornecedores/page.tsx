"use client";

import { useEffect, useRef, useState } from "react";

import {
  brl,
  classeInput,
  estoqueTotal,
  formatarDocumento,
  criarFornecedorVazio,
  formatarTelefone,
  formatarCep,
  resumoEndereco,
} from "../../lib/dominio";
import { Campo, Miniatura, ImagemUpload } from "../../components/ui";
import { useDados } from "../../dados/DadosProvider";
import { buscarCnpj } from "../../lib/cnpj";

export default function PaginaFornecedores() {
  const {
    produtos,
    fornecedores,
    fornecedorForm,
    setFornecedorForm,
    erroFornecedor,
    setErroFornecedor,
    buscaFornecedor,
    setBuscaFornecedor,
    salvarFornecedor,
    editarFornecedor,
    excluirFornecedor,
    campoFornecedor
  } = useDados();

  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [avisoCnpj, setAvisoCnpj] = useState("");
  const cnpjConsultado = useRef("");

  useEffect(() => {
    const digitos = (fornecedorForm.documento ?? "").replace(/\D/g, "");

    if (digitos.length !== 14 || digitos === cnpjConsultado.current) {
      if (digitos.length !== 14) setAvisoCnpj("");
      return;
    }

    cnpjConsultado.current = digitos;
    setBuscandoCnpj(true);
    setAvisoCnpj("");

    buscarCnpj(digitos).then((dados) => {
      setBuscandoCnpj(false);

      if (!dados) {
        setAvisoCnpj("CNPJ não encontrado na base pública. Preencha manualmente.");
        return;
      }

      setFornecedorForm((atual) => ({
        ...atual,
        nome: atual.nome.trim() ? atual.nome : dados.nome || dados.fantasia,
        email: atual.email.trim() ? atual.email : dados.email,
        telefone: atual.telefone.trim() ? atual.telefone : dados.telefone,
        cep: atual.cep.trim() ? atual.cep : dados.cep,
        rua: atual.rua.trim() ? atual.rua : dados.rua,
        numero: atual.numero.trim() ? atual.numero : dados.numero,
        bairro: atual.bairro.trim() ? atual.bairro : dados.bairro,
        cidade: atual.cidade.trim() ? atual.cidade : dados.cidade,
        uf: atual.uf.trim() ? atual.uf : dados.uf,
      }));
    });
  }, [fornecedorForm.documento, setFornecedorForm]);

  return (
      <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            {fornecedorForm.id
              ? "Editar fornecedor"
              : "Cadastrar fornecedor"}
          </h2>

          {buscandoCnpj ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600">
              Buscando dados do CNPJ...
            </p>
          ) : null}

          {avisoCnpj ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
              {avisoCnpj}
            </p>
          ) : null}

          <div className="mt-5 grid gap-4">
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">
                Logo ou foto do fornecedor
              </p>
              <ImagemUpload
                valor={fornecedorForm.imagem}
                aoAlterar={(imagem) =>
                  setFornecedorForm({ ...fornecedorForm, imagem })
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,170px)]">
              {campoFornecedor("nome", "Nome do fornecedor", {
                placeholder: "Ex.: Atacado Bella",
              })}
              {campoFornecedor("codigo", "SKU do fornecedor", {
                placeholder: "Automático",
                maiusculo: true,
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {campoFornecedor("documento", "CNPJ ou CPF", {
                placeholder: "00.000.000/0000-00",
                inputMode: "numeric",
                formatar: formatarDocumento,
              })}
              {campoFornecedor("telefone", "Telefone / WhatsApp", {
                placeholder: "(11) 99999-9999",
                inputMode: "tel",
                formatar: formatarTelefone,
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {campoFornecedor("email", "E-mail", {
                placeholder: "contato@fornecedor.com",
                inputMode: "email",
              })}
              {campoFornecedor("contato", "Responsável / contato", {
                placeholder: "Nome da pessoa de contato",
              })}
            </div>

            <p className="text-sm font-semibold text-slate-700">Endereço</p>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
              {campoFornecedor("cep", "CEP", {
                placeholder: "00000-000",
                inputMode: "numeric",
                formatar: formatarCep,
              })}
              {campoFornecedor("rua", "Rua")}
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]">
              {campoFornecedor("numero", "Número")}
              {campoFornecedor("bairro", "Bairro")}
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,100px)]">
              {campoFornecedor("cidade", "Cidade")}
              {campoFornecedor("uf", "UF", {
                placeholder: "SP",
                maxLength: 2,
                maiusculo: true,
              })}
            </div>

            <Campo rotulo="Observações">
              <textarea
                value={fornecedorForm.observacoes}
                onChange={(evento) =>
                  setFornecedorForm({
                    ...fornecedorForm,
                    observacoes: evento.target.value,
                  })
                }
                className={`${classeInput} min-h-[72px] resize-y`}
                placeholder="Prazo de entrega, pedido mínimo, condições de pagamento..."
              />
            </Campo>

            {erroFornecedor ? (
              <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                {erroFornecedor}
              </p>
            ) : null}

            <button
              onClick={salvarFornecedor}
              className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
            >
              {fornecedorForm.id
                ? "Salvar alterações"
                : "Cadastrar fornecedor"}
            </button>

            {fornecedorForm.id ? (
              <button
                onClick={() => {
                  setErroFornecedor("");
                  setFornecedorForm(criarFornecedorVazio());
                }}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Cancelar edição
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">
              Fornecedores cadastrados
            </h2>
            <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-800">
              {fornecedores.length}
            </span>
          </div>

          <input
            value={buscaFornecedor}
            onChange={(evento) => setBuscaFornecedor(evento.target.value)}
            className={`${classeInput} mt-4 w-full`}
            placeholder="Buscar por nome, SKU, CNPJ/CPF, telefone ou cidade"
          />

          {fornecedores.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Nenhum fornecedor cadastrado ainda.
            </p>
          ) : (
            <div className="mt-4 grid gap-3">
              {fornecedores
                .filter((item) => {
                  const termo = buscaFornecedor.trim().toLowerCase();

                  if (!termo) return true;

                  return [
                    item.nome,
                    item.codigo,
                    item.documento ?? "",
                    item.telefone,
                    item.cidade,
                  ]
                    .join(" ")
                    .toLowerCase()
                    .includes(termo);
                })
                .map((item) => {
                  const vinculados = produtos.filter(
                    (produtoItem) => produtoItem.fornecedorId === item.id,
                  );
                  const investido = vinculados.reduce(
                    (soma, produtoItem) =>
                      soma +
                      produtoItem.valorTotalCompra +
                      produtoItem.freteTotal +
                      produtoItem.embalagemTotal,
                    0,
                  );
                  const unidades = vinculados.reduce(
                    (soma, produtoItem) => soma + estoqueTotal(produtoItem),
                    0,
                  );

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Miniatura
                            src={item.imagem}
                            nome={item.nome}
                            className="h-14 w-14"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {item.nome}
                            </p>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              SKU {item.codigo}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 gap-2">
                          <button
                            onClick={() => editarFornecedor(item)}
                            className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => excluirFornecedor(item.id)}
                            className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1 break-words text-xs text-slate-600">
                        {item.documento ? <p>🪪 {item.documento}</p> : null}
                        {item.telefone ? <p>📞 {item.telefone}</p> : null}
                        {item.email ? <p>✉️ {item.email}</p> : null}
                        {item.contato ? <p>👤 {item.contato}</p> : null}
                        {resumoEndereco(item) ? (
                          <p>📍 {resumoEndereco(item)}</p>
                        ) : null}
                        {item.observacoes ? (
                          <p className="text-slate-500">
                            {item.observacoes}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                        <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                          <p className="text-[11px] text-slate-500">
                            Produtos
                          </p>
                          <p className="text-sm font-bold text-slate-800">
                            {vinculados.length}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                          <p className="text-[11px] text-slate-500">
                            Em estoque
                          </p>
                          <p className="text-sm font-bold text-slate-800">
                            {unidades} un.
                          </p>
                        </div>
                        <div className="min-w-0 rounded-xl bg-slate-50 p-2">
                          <p className="text-[11px] text-slate-500">
                            Investido
                          </p>
                          <p className="break-words text-sm font-bold text-slate-800">
                            {brl.format(investido)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </section>
  );
}
