"use client";

import { useState } from "react";
import { Campo } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import { useDados } from "../../dados/DadosProvider";
import { useInsumos } from "../../dados/InsumosProvider";
import { classeInput, custoUnitarioInsumo, gerarId } from "../../lib/dominio";
import type { Insumo } from "../../lib/dominio";

const unidades = ["un", "par", "m", "cm", "g", "kg", "ml", "L", "folha", "rolo", "pacote"];

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function insumoVazio(): Insumo {
  return {
    id: "",
    nome: "",
    unidade: "un",
    precoEmbalagem: 0,
    qtdEmbalagem: 1,
    ativo: true,
    observacoes: "",
  };
}

export default function PaginaInsumos() {
  const { produtos } = useDados();
  const { insumos, setInsumos, permitido, carregado } = useInsumos();
  const [form, setForm] = useState<Insumo>(insumoVazio);
  const [erro, setErro] = useState("");

  function usos(id: string) {
    return produtos.filter((item) => item.insumos?.some((consumo) => consumo.insumoId === id))
      .length;
  }

  function salvar() {
    setErro("");

    const nome = form.nome.trim();

    if (!nome) {
      setErro("Informe o nome do insumo.");
      return;
    }

    if (form.qtdEmbalagem <= 0) {
      setErro("A quantidade da embalagem precisa ser maior que zero.");
      return;
    }

    const repetido = insumos.some(
      (item) => item.id !== form.id && item.nome.trim().toLowerCase() === nome.toLowerCase(),
    );

    if (repetido) {
      setErro("Já existe um insumo com este nome.");
      return;
    }

    const registro: Insumo = { ...form, nome };

    if (form.id) {
      setInsumos((atual) => atual.map((item) => (item.id === registro.id ? registro : item)));
    } else {
      setInsumos((atual) => [...atual, { ...registro, id: gerarId() }]);
    }

    setForm(insumoVazio());
  }

  function excluir(id: string) {
    const quantidade = usos(id);

    if (quantidade > 0) {
      setErro(
        `Este insumo é usado em ${quantidade} produto(s). Remova-o dos produtos antes de excluir.`,
      );
      return;
    }

    setErro("");
    setInsumos((atual) => atual.filter((item) => item.id !== id));

    if (form.id === id) setForm(insumoVazio());
  }

  if (!carregado) {
    return <p className="text-sm text-slate-500">Carregando insumos...</p>;
  }

  if (!permitido) {
    return (
      <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm">
        Você não tem permissão para ver os insumos.
      </p>
    );
  }

  return (
    <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {form.id ? "Editar insumo" : "Cadastrar insumo"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Informe o preço e a quantidade da embalagem comprada. O custo por unidade é calculado
          automaticamente. Use o botão Salvar alterações do rodapé para enviar ao servidor.
        </p>

        <div className="mt-5 grid gap-4">
          <Campo rotulo="Nome do insumo">
            <input
              value={form.nome}
              onChange={(evento) => setForm({ ...form, nome: evento.target.value })}
              className={classeInput}
              placeholder="Ex.: Sacola kraft pequena, caixinha de presente"
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-3">
            <Campo rotulo="Unidade">
              <select
                value={form.unidade}
                onChange={(evento) => setForm({ ...form, unidade: evento.target.value })}
                className={classeInput}
              >
                {unidades.map((unidade) => (
                  <option key={unidade} value={unidade}>
                    {unidade}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo rotulo="Preço da embalagem (R$)">
              <CampoNumero
                valor={form.precoEmbalagem}
                aoAlterar={(valor) => setForm({ ...form, precoEmbalagem: valor })}
                className={classeInput}
              />
            </Campo>

            <Campo rotulo="Quantidade na embalagem">
              <CampoNumero
                valor={form.qtdEmbalagem}
                aoAlterar={(valor) => setForm({ ...form, qtdEmbalagem: valor })}
                className={classeInput}
              />
            </Campo>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
            <p className="text-sm font-medium text-sky-700">Custo por unidade</p>
            <p className="mt-1 text-2xl font-bold text-sky-800">
              {moeda(custoUnitarioInsumo(form))}
            </p>
          </div>

          <Campo rotulo="Observações">
            <textarea
              value={form.observacoes}
              onChange={(evento) => setForm({ ...form, observacoes: evento.target.value })}
              className={`${classeInput} min-h-16 resize-y`}
              placeholder="Fornecedor, medidas, cor..."
            />
          </Campo>

          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.ativo}
              onChange={(evento) => setForm({ ...form, ativo: evento.target.checked })}
              className="h-4 w-4 accent-purple-600"
            />
            Insumo ativo (aparece na lista de insumos do produto)
          </label>

          {erro ? (
            <p className="rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
              {erro}
            </p>
          ) : null}

          <div className="grid gap-3">
            <button
              type="button"
              onClick={salvar}
              className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
            >
              {form.id ? "Atualizar insumo" : "Cadastrar insumo"}
            </button>

            {form.id ? (
              <button
                type="button"
                onClick={() => {
                  setErro("");
                  setForm(insumoVazio());
                }}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Cancelar edição
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Insumos cadastrados</h2>

        {insumos.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum insumo cadastrado ainda.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Insumo</th>
                  <th className="py-3">Embalagem</th>
                  <th className="py-3">Custo unit.</th>
                  <th className="py-3">Produtos</th>
                  <th className="py-3">Ações</th>
                </tr>
              </thead>
              <tbody>
                {insumos.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 text-slate-700">
                    <td className="py-3">
                      <p className="font-medium">{item.nome}</p>
                      {!item.ativo ? <p className="text-xs text-slate-400">Inativo</p> : null}
                    </td>
                    <td className="py-3">
                      {moeda(item.precoEmbalagem)} / {item.qtdEmbalagem} {item.unidade}
                    </td>
                    <td className="py-3 font-semibold">{moeda(custoUnitarioInsumo(item))}</td>
                    <td className="py-3">{usos(item.id)}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setErro("");
                            setForm(item);
                          }}
                          className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => excluir(item.id)}
                          className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
