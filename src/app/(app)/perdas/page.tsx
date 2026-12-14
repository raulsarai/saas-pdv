"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { brl, calcularCustoUnitario, classeInput, rotuloVariacao } from "../../lib/dominio";
import { Campo } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import { useDados } from "../../dados/DadosProvider";
import { confirmar as confirmarDialogo } from "../../lib/dialogo";

const motivos: { valor: string; rotulo: string }[] = [
  { valor: "quebra", rotulo: "Quebra" },
  { valor: "validade", rotulo: "Vencimento / validade" },
  { valor: "avaria", rotulo: "Avaria" },
  { valor: "extravio", rotulo: "Furto ou extravio" },
  { valor: "defeito", rotulo: "Defeito de fábrica" },
  { valor: "outro", rotulo: "Outro (descreva)" },
];

type Perda = {
  id: string;
  produto: string;
  variacao: string;
  sku: string;
  quantidade: number;
  custoTotal: number;
  motivo: string;
  observacao: string;
  usuario: string;
  criadoEm: string;
};

function rotuloMotivo(valor: string) {
  return motivos.find((item) => item.valor === valor)?.rotulo ?? valor;
}

export default function PaginaPerdas() {
  const { produtos, setProdutos, todosAtributos } = useDados();

  const [busca, setBusca] = useState("");
  const [variacaoId, setVariacaoId] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [motivo, setMotivo] = useState("quebra");
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [perdas, setPerdas] = useState<Perda[]>([]);
  const [erroLista, setErroLista] = useState("");

  const opcoes = useMemo(
    () =>
      produtos.flatMap((produto) =>
        produto.variacoes
          .filter((variacao) => variacao.estoque > 0)
          .map((variacao) => {
            const rotulo = rotuloVariacao(produto, variacao, todosAtributos);

            return {
              id: variacao.id,
              produto,
              variacao,
              rotuloVariacao: rotulo,
              texto: `${produto.nome} — ${rotulo}${variacao.sku ? ` (${variacao.sku})` : ""} · ${variacao.estoque} un.`,
            };
          }),
      ),
    [produtos, todosAtributos],
  );

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return termo ? opcoes.filter((item) => item.texto.toLowerCase().includes(termo)) : opcoes;
  }, [opcoes, busca]);

  const escolhida = opcoes.find((item) => item.id === variacaoId) ?? null;
  const custoEstimado = escolhida ? calcularCustoUnitario(escolhida.produto) * quantidade : 0;

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/v1/stock/losses", { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErroLista(corpo?.message ?? "Não foi possível carregar as perdas.");
        return;
      }

      setErroLista("");
      setPerdas((corpo?.perdas ?? []) as Perda[]);
    } catch {
      setErroLista("Falha de conexão ao carregar as perdas.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function registrar() {
    setErro("");
    setAviso("");

    if (!escolhida) {
      setErro("Escolha o produto.");
      return;
    }

    if (quantidade < 1 || quantidade > escolhida.variacao.estoque) {
      setErro(`Informe uma quantidade entre 1 e ${escolhida.variacao.estoque}.`);
      return;
    }

    if (motivo === "outro" && observacao.trim().length < 3) {
      setErro("Descreva o motivo da perda.");
      return;
    }

    const confirmado = await confirmarDialogo(
      `Dar baixa de ${quantidade} un. de "${escolhida.produto.nome}" como perda? O estoque será reduzido e não dá para desfazer.`,
    );

    if (!confirmado) return;

    setEnviando(true);

    try {
      const resposta = await fetch("/api/v1/stock/losses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: escolhida.id,
          quantity: quantidade,
          reason: motivo,
          notes: observacao.trim() || null,
          label: escolhida.rotuloVariacao,
        }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível registrar a perda.");
        return;
      }

      const baixada = escolhida.id;
      const total = quantidade;

      setProdutos((atual) =>
        atual.map((produto) => ({
          ...produto,
          variacoes: produto.variacoes.map((variacao) =>
            variacao.id === baixada
              ? { ...variacao, estoque: Math.max(0, variacao.estoque - total) }
              : variacao,
          ),
        })),
      );

      setAviso(`Baixa registrada: ${total} un. de ${escolhida.produto.nome}.`);
      setVariacaoId("");
      setQuantidade(1);
      setObservacao("");
      setMotivo("quebra");
      await carregar();
    } catch {
      setErro("Falha de conexão ao registrar a perda.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Baixa de perdas</h2>
        <p className="mt-1 text-xs text-slate-500">
          Retira do estoque produtos quebrados, vencidos, avariados ou extraviados. A baixa
          fica registrada com motivo, usuário e custo, aparece na auditoria e entra no relatório
          de perdas.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Campo rotulo="Buscar produto">
            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              className={classeInput}
              placeholder="Nome, variação ou SKU"
            />
          </Campo>

          <Campo rotulo="Produto *">
            <select
              value={variacaoId}
              onChange={(evento) => setVariacaoId(evento.target.value)}
              className={classeInput}
            >
              <option value="">Selecione</option>
              {filtradas.slice(0, 200).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.texto}
                </option>
              ))}
            </select>
          </Campo>

          <Campo rotulo="Quantidade *">
            <CampoNumero
              valor={quantidade}
              aoAlterar={setQuantidade}
              decimais={0}
              minimo={1}
              className={classeInput}
            />
          </Campo>

          <Campo rotulo="Motivo *">
            <select
              value={motivo}
              onChange={(evento) => setMotivo(evento.target.value)}
              className={classeInput}
            >
              {motivos.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.rotulo}
                </option>
              ))}
            </select>
          </Campo>

          <div className="md:col-span-2">
            <Campo rotulo={motivo === "outro" ? "Descrição *" : "Observação (opcional)"}>
              <textarea
                value={observacao}
                onChange={(evento) => setObservacao(evento.target.value)}
                maxLength={300}
                className={classeInput + " min-h-[72px] resize-y"}
                placeholder="Ex.: caiu da prateleira durante a limpeza"
              />
            </Campo>
          </div>
        </div>

        {escolhida ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-2 text-sm text-slate-700">
            Custo estimado da perda: <strong>{brl.format(custoEstimado)}</strong>. Estoque depois
            da baixa: {Math.max(0, escolhida.variacao.estoque - quantidade)} un.
          </p>
        ) : null}

        {erro ? (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}
        {aviso ? (
          <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800">
            {aviso}
          </p>
        ) : null}

        <button
          type="button"
          onClick={registrar}
          disabled={enviando}
          className="mt-5 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {enviando ? "Registrando..." : "Registrar baixa por perda"}
        </button>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Últimas baixas</h2>
        {erroLista ? <p className="mt-3 text-sm text-rose-700">{erroLista}</p> : null}
        {perdas.length === 0 && !erroLista ? (
          <p className="mt-3 text-sm text-slate-500">Nenhuma perda registrada nos últimos 90 dias.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Data</th>
                  <th className="py-2">Produto</th>
                  <th className="py-2">Qtd.</th>
                  <th className="py-2">Motivo</th>
                  <th className="py-2">Usuário</th>
                  <th className="py-2 text-right">Custo</th>
                </tr>
              </thead>
              <tbody>
                {perdas.slice(0, 20).map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 text-slate-700">
                    <td className="py-2">{new Date(item.criadoEm).toLocaleDateString("pt-BR")}</td>
                    <td className="py-2">
                      {item.produto}
                      {item.variacao ? <span className="text-xs text-slate-500"> · {item.variacao}</span> : null}
                    </td>
                    <td className="py-2">{item.quantidade}</td>
                    <td className="py-2">{rotuloMotivo(item.motivo)}</td>
                    <td className="py-2">{item.usuario}</td>
                    <td className="py-2 text-right font-semibold text-rose-700">{brl.format(item.custoTotal)}</td>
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
