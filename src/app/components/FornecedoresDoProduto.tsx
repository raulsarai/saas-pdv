"use client";

import { useEffect as useEffectPlano } from "react";
import { usePlano } from "../lib/usePlano";
import { rotuloBloqueio } from "../lib/planos";

import { useState } from "react";
import { Campo, Miniatura } from "./ui";
import SelectBusca from "./SelectBusca";
import CampoNumero from "./CampoNumero";
import NovoFornecedorRapido from "./NovoFornecedorRapido";
import { useDados } from "../dados/DadosProvider";
import { classeInput, vinculosDoProduto } from "../lib/dominio";
import type { VinculoFornecedor } from "../lib/dominio";

function FornecedoresDoProdutoInterno() {
  const { produto, setProduto, fornecedores, ativo } = useDados();
  const [modal, setModal] = useState<{ editarId: string | null } | null>(null);

  const desabilitado = !ativo("fornecedor");
  const vinculos = vinculosDoProduto(produto);
  const usados = new Set(vinculos.map((vinculo) => vinculo.fornecedorId));
  const disponiveis = fornecedores.filter((item) => !usados.has(item.id));

  function aplicar(lista: VinculoFornecedor[]) {
    let final = lista;

    if (final.length > 0 && !final.some((vinculo) => vinculo.principal)) {
      final = final.map((vinculo, indice) => ({
        ...vinculo,
        principal: indice === 0,
      }));
    }

    setProduto((atual) => ({
      ...atual,
      fornecedores: final,
      fornecedorId: final.find((vinculo) => vinculo.principal)?.fornecedorId ?? "",
    }));
  }

  function adicionar(fornecedorId: string) {
    aplicar([
      ...vinculos,
      {
        fornecedorId,
        principal: vinculos.length === 0,
        codigoFornecedor: "",
        ultimoCusto: null,
        prazoDias: null,
        ativo: true,
      },
    ]);
  }

  function remover(fornecedorId: string) {
    aplicar(vinculos.filter((vinculo) => vinculo.fornecedorId !== fornecedorId));
  }

  function tornarPrincipal(fornecedorId: string) {
    aplicar(
      vinculos.map((vinculo) => ({
        ...vinculo,
        principal: vinculo.fornecedorId === fornecedorId,
      })),
    );
  }

  function alterar(fornecedorId: string, alteracao: Partial<VinculoFornecedor>) {
    aplicar(
      vinculos.map((vinculo) =>
        vinculo.fornecedorId === fornecedorId ? { ...vinculo, ...alteracao } : vinculo,
      ),
    );
  }

  return (
    <div className="grid gap-3">
      <div>
        <p className="text-sm font-medium text-slate-700">Fornecedores do produto</p>
        <p className="mt-1 text-xs text-slate-500">
          Adicione todos os fornecedores que vendem este item e marque o principal.
        </p>
      </div>

      {vinculos.map((vinculo) => {
        const fornecedor = fornecedores.find((item) => item.id === vinculo.fornecedorId);

        return (
          <div
            key={vinculo.fornecedorId}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-3"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Miniatura
                src={fornecedor?.imagem ?? ""}
                nome={fornecedor?.nome ?? "?"}
                className="h-10 w-10"
              />
              <div className="min-w-0 flex-1 text-xs text-slate-600">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {fornecedor?.nome ?? "Fornecedor removido"}
                </p>
                <p>
                  SKU {fornecedor?.codigo || "—"}
                  {fornecedor?.telefone ? ` • ${fornecedor.telefone}` : ""}
                </p>
              </div>

              <label className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600">
                <input
                  type="radio"
                  name="fornecedor-principal"
                  checked={vinculo.principal}
                  disabled={desabilitado}
                  onChange={() => tornarPrincipal(vinculo.fornecedorId)}
                  className="h-4 w-4 accent-purple-600"
                />
                Principal
              </label>

              {fornecedor ? (
                <button
                  type="button"
                  disabled={desabilitado}
                  onClick={() => setModal({ editarId: fornecedor.id })}
                  className="rounded-lg bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Completar cadastro
                </button>
              ) : null}

              <button
                type="button"
                disabled={desabilitado}
                onClick={() => remover(vinculo.fornecedorId)}
                className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Remover
              </button>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Código no fornecedor">
                <input
                  value={vinculo.codigoFornecedor}
                  disabled={desabilitado}
                  onChange={(evento) =>
                    alterar(vinculo.fornecedorId, {
                      codigoFornecedor: evento.target.value,
                    })
                  }
                  className={classeInput}
                  placeholder="Ref. do fornecedor"
                />
              </Campo>

              <Campo rotulo="Último custo (R$)">
                <CampoNumero
                  valor={vinculo.ultimoCusto ?? 0}
                  aoAlterar={(valor) =>
                    alterar(vinculo.fornecedorId, {
                      ultimoCusto: valor > 0 ? valor : null,
                    })
                  }
                  className={classeInput}
                />
              </Campo>

              <Campo rotulo="Prazo de entrega (dias)">
                <CampoNumero
                  valor={vinculo.prazoDias ?? 0}
                  aoAlterar={(valor) =>
                    alterar(vinculo.fornecedorId, {
                      prazoDias: valor > 0 ? Math.round(valor) : null,
                    })
                  }
                  decimais={0}
                  className={classeInput}
                />
              </Campo>
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={vinculo.ativo}
                disabled={desabilitado}
                onChange={(evento) =>
                  alterar(vinculo.fornecedorId, { ativo: evento.target.checked })
                }
                className="h-4 w-4 accent-purple-600"
              />
              Fornecedor ativo para este produto
            </label>
          </div>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <SelectBusca
          acao
          valor=""
          className="w-full min-w-0 flex-1"
          desabilitado={desabilitado || disponiveis.length === 0}
          aoAlterar={(valor) => adicionar(valor)}
          placeholder={
            fornecedores.length === 0
              ? "Nenhum fornecedor cadastrado"
              : disponiveis.length === 0
                ? "Todos os fornecedores já foram adicionados"
                : "+ Adicionar fornecedor"
          }
          opcoes={disponiveis.map((item) => ({
            valor: item.id,
            rotulo: item.nome + (item.codigo ? " • " + item.codigo : ""),
          }))}
        />

        <button
          type="button"
          disabled={desabilitado}
          onClick={() => setModal({ editarId: null })}
          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          + Novo fornecedor
        </button>
      </div>

      {modal ? (
        <NovoFornecedorRapido
          editarId={modal.editarId}
          aoFechar={() => setModal(null)}
        />
      ) : null}
    </div>
  );
}


export default function FornecedoresDoProduto() {
  const { permite, carregando } = usePlano();

  if (carregando) return null;

  if (permite("prod.fornecedores")) return <FornecedoresDoProdutoInterno />;

  return (
    <div className="relative">
      <span className="absolute right-3 top-3 z-10 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow">
        {rotuloBloqueio("prod.fornecedores")}
      </span>
      <div
        inert
        aria-disabled="true"
        className="pointer-events-none select-none opacity-50 grayscale"
      >
        <FornecedoresDoProdutoInterno />
      </div>
    </div>
  );
}
