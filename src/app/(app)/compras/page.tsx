"use client";

import { useMemo, useState } from "react";
import { useDados } from "../../dados/DadosProvider";
import { brl, classeInput } from "../../lib/dominio";
import { registrarCompra } from "../../lib/compras";
import type { ItemCompra } from "../../lib/compras";
import { Campo } from "../../components/ui";
import SeletorBusca from "../../components/SeletorBusca";

type Linha = ItemCompra & { produtoId: string; uid: string };

function novaLinha(): Linha {
  return {
    uid: crypto.randomUUID(),
    produtoId: "",
    variant_id: "",
    quantidade: 1,
    custo_unitario: 0,
  };
}

export default function ComprasPage() {
  const { produtos, fornecedores } = useDados();
  const [fornecedorId, setFornecedorId] = useState("");
  const [documento, setDocumento] = useState("");
  const [serie, setSerie] = useState("");
  const [numero, setNumero] = useState("");
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));
  const [frete, setFrete] = useState(0);
  const [desconto, setDesconto] = useState(0);
  const [observacoes, setObservacoes] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>(() => [novaLinha()]);
  const [chave, setChave] = useState(() => crypto.randomUUID());
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  const totalItens = useMemo(
    () => linhas.reduce((soma, linha) => soma + linha.quantidade * linha.custo_unitario, 0),
    [linhas],
  );

  const totalCompra = totalItens + frete - desconto;

  function atualizarLinha(indice: number, parcial: Partial<Linha>) {
    setLinhas((atual) =>
      atual.map((linha, posicao) => (posicao === indice ? { ...linha, ...parcial } : linha)),
    );
  }

  function escolherProduto(indice: number, produtoId: string) {
    setLinhas((atual) =>
      atual.map((linha, posicao) =>
        posicao === indice ? { ...linha, produtoId, variant_id: "" } : linha,
      ),
    );
  }

  function removerLinha(uid: string) {
    setLinhas((atual) =>
      atual.length <= 1 ? atual : atual.filter((linha) => linha.uid !== uid),
    );
  }

  async function salvar() {
    setErro("");
    setMensagem("");

    const itens = linhas.filter((linha) => linha.variant_id && linha.quantidade > 0);

    if (!itens.length) {
      setErro("Selecione ao menos um produto e variação.");
      return;
    }

    setSalvando(true);

    try {
      await registrarCompra({
        tenantId: "",
        supplierId: fornecedorId || null,
        documento,
        serie,
        numero,
        data,
        frete,
        desconto,
        observacoes,
        itens,
        chave,
      });

      setMensagem("Compra registrada e estoque atualizado.");
      setLinhas([novaLinha()]);
      setDocumento("");
      setNumero("");
      setSerie("");
      setFrete(0);
      setDesconto(0);
      setObservacoes("");
      setChave(crypto.randomUUID());
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao registrar a compra.");
      setChave(crypto.randomUUID());
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Entrada de mercadoria</h1>
        <p className="mt-1 text-sm text-slate-500">
          Registre a nota do fornecedor. O estoque entra e o custo é recalculado pela média ponderada.
        </p>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Fornecedor">
            <SeletorBusca
              valor={fornecedorId}
              opcoes={[
                { valor: "", rotulo: "Sem fornecedor" },
                ...fornecedores.map((fornecedor) => ({
                  valor: fornecedor.id,
                  rotulo: fornecedor.nome,
                })),
              ]}
              aoAlterar={setFornecedorId}
              placeholder="Sem fornecedor"
            />
          </Campo>

          <Campo rotulo="Data da compra">
            <input
              type="date"
              value={data}
              onChange={(evento) => setData(evento.target.value)}
              className={classeInput}
            />
          </Campo>

          <Campo rotulo="Chave da nota (opcional)">
            <input
              value={documento}
              onChange={(evento) => setDocumento(evento.target.value)}
              className={classeInput}
              placeholder="44 dígitos"
            />
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Série">
              <input
                value={serie}
                onChange={(evento) => setSerie(evento.target.value)}
                className={classeInput}
              />
            </Campo>
            <Campo rotulo="Número">
              <input
                value={numero}
                onChange={(evento) => setNumero(evento.target.value)}
                className={classeInput}
              />
            </Campo>
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Itens</h2>

        <div className="mt-4 space-y-3">
          {linhas.map((linha, indice) => {
            const produto = produtos.find((item) => item.id === linha.produtoId);

            return (
              <div key={linha.uid} className="grid gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex items-center justify-between sm:col-span-2 xl:col-span-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Item {indice + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removerLinha(linha.uid)}
                    disabled={salvando || linhas.length <= 1}
                    aria-label={`Remover item ${indice + 1}`}
                    className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Remover
                  </button>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Produto</label>
                  <SeletorBusca
                    valor={linha.produtoId}
                    opcoes={produtos.map((item) => ({ valor: item.id, rotulo: item.nome }))}
                    aoAlterar={(valor) => escolherProduto(indice, valor)}
                    placeholder="Escolha o produto"
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Variação</label>
                  <SeletorBusca
                    valor={linha.variant_id}
                    opcoes={(produto?.variacoes ?? []).map((variacao) => ({
                      valor: variacao.id,
                      rotulo:
                        Object.values(variacao.valores).join(" / ") || variacao.sku || "Padrão",
                    }))}
                    aoAlterar={(valor) => atualizarLinha(indice, { variant_id: valor })}
                    placeholder={produto ? "Escolha a variação" : "Escolha o produto antes"}
                    desabilitado={!produto}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Quantidade
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={linha.quantidade}
                    onChange={(evento) =>
                      atualizarLinha(indice, { quantidade: Number(evento.target.value) || 0 })
                    }
                    className={`${classeInput} h-11`}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Custo unitário
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={linha.custo_unitario}
                    onChange={(evento) =>
                      atualizarLinha(indice, { custo_unitario: Number(evento.target.value) || 0 })
                    }
                    className={`${classeInput} h-11`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setLinhas((atual) => [...atual, novaLinha()])}
          className="mt-4 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Adicionar item
        </button>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Frete">
            <input
              type="number"
              min={0}
              step="0.01"
              value={frete}
              onChange={(evento) => setFrete(Number(evento.target.value) || 0)}
              className={classeInput}
            />
          </Campo>
          <Campo rotulo="Desconto">
            <input
              type="number"
              min={0}
              step="0.01"
              value={desconto}
              onChange={(evento) => setDesconto(Number(evento.target.value) || 0)}
              className={classeInput}
            />
          </Campo>
        </div>

        <Campo rotulo="Observações">
          <textarea
            value={observacoes}
            onChange={(evento) => setObservacoes(evento.target.value)}
            className={classeInput}
            rows={2}
          />
        </Campo>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-sm text-slate-500">
            Itens: <span className="font-semibold text-slate-700">{brl.format(totalItens)}</span>
            <span className="mx-2">·</span>
            Total:{" "}
            <span className="text-lg font-bold text-slate-900">{brl.format(totalCompra)}</span>
          </div>

          <button
            type="button"
            onClick={salvar}
            disabled={salvando}
            className="rounded-xl bg-purple-600 px-6 py-3 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
          >
            {salvando ? "Registrando..." : "Registrar compra"}
          </button>
        </div>

        {mensagem ? (
          <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
            {mensagem}
          </p>
        ) : null}

        {erro ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}
      </div>
    </div>
  );
}
