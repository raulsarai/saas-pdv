"use client";

import { useCallback, useEffect, useState } from "react";
import { Campo, Card } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import { useDados } from "../../dados/DadosProvider";
import { brl, classeInput, gerarId, hojeLocal } from "../../lib/dominio";
import { confirmar as confirmarDialogo } from "../../lib/dialogo";

type Escopo = "default" | "seller" | "category" | "product";

type Regra = {
  id: string;
  escopo: Escopo;
  escopoId: string | null;
  percentual: number;
  ativo: boolean;
};

type Config = { enabled: boolean; base: "net_sale" | "profit"; excluirDono: boolean };

type Lancamento = {
  id: string;
  vendedorId: string;
  tipo: "sale" | "reversal";
  vendaNumero: number;
  produto: string;
  quantidade: number;
  base: number;
  percentual: number;
  valor: number;
  escopo: string;
  status: "approved" | "paid" | "canceled";
  data: string;
};

type Dados = {
  papel: "owner" | "manager" | "cashier";
  usuarioId: string;
  config: Config;
  regras: Regra[];
  vendedores: { userId: string; email: string }[];
  resumo: { vendedorId: string; aPagar: number; periodo: number; pago: number }[];
  lancamentos: Lancamento[];
  pagamentos: { id: string; vendedorId: string; ate: string; total: number; pagoEm: string }[];
};

const rotuloEscopo: Record<Escopo, string> = {
  default: "Padrão da loja",
  seller: "Vendedor",
  category: "Categoria",
  product: "Produto ou kit",
};

const rotuloStatus: Record<Lancamento["status"], string> = {
  approved: "A pagar",
  paid: "Pago",
  canceled: "Cancelada",
};

async function lerErro(resposta: Response) {
  const corpo = await resposta.json().catch(() => null);

  return corpo?.message ?? `HTTP ${resposta.status}`;
}

export default function PaginaComissoes() {
  const { categorias, produtos } = useDados();
  const hoje = hojeLocal();
  const [de, setDe] = useState(`${hoje.slice(0, 7)}-01`);
  const [ate, setAte] = useState(hoje);
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [config, setConfig] = useState<Config>({ enabled: false, base: "net_sale", excluirDono: true });
  const [regras, setRegras] = useState<Regra[]>([]);
  const [novoEscopo, setNovoEscopo] = useState<Escopo>("seller");
  const [novoAlvo, setNovoAlvo] = useState("");
  const [novoPercentual, setNovoPercentual] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");

    try {
      const resposta = await fetch(`/api/v1/commissions?de=${de}&ate=${ate}`, { cache: "no-store" });

      if (!resposta.ok) throw new Error(await lerErro(resposta));

      const recebido = (await resposta.json()) as Dados;

      setDados(recebido);
      setConfig(recebido.config);
      setRegras(recebido.regras);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível carregar as comissões.");
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const admin = dados?.papel !== "cashier";
  const dono = dados?.papel === "owner";

  function nomeVendedor(id: string) {
    if (id === dados?.usuarioId) return "Você";

    return dados?.vendedores.find((item) => item.userId === id)?.email ?? id.slice(0, 8);
  }

  function nomeAlvo(regra: Regra) {
    if (regra.escopo === "default") return "Todas as vendas";
    if (regra.escopo === "seller") return nomeVendedor(regra.escopoId ?? "");
    if (regra.escopo === "category") {
      return categorias.find((item) => item.id === regra.escopoId)?.nome ?? "Categoria removida";
    }

    return produtos.find((item) => item.id === regra.escopoId)?.nome ?? "Produto removido";
  }

  const alvos: { id: string; nome: string }[] =
    novoEscopo === "seller"
      ? (dados?.vendedores ?? []).map((item) => ({ id: item.userId, nome: item.email }))
      : novoEscopo === "category"
        ? categorias.map((item) => ({ id: item.id, nome: item.nome }))
        : novoEscopo === "product"
          ? produtos.map((item) => ({ id: item.id, nome: item.ehKit ? `${item.nome} (kit)` : item.nome }))
          : [];

  const temPadrao = regras.some((regra) => regra.escopo === "default");

  function adicionarRegra() {
    setAviso("");

    if (novoEscopo === "default" && temPadrao) {
      setErro("Já existe uma regra padrão.");
      return;
    }

    if (novoEscopo !== "default" && !novoAlvo) {
      setErro("Escolha o alvo da regra.");
      return;
    }

    const escopoId = novoEscopo === "default" ? null : novoAlvo;

    if (regras.some((regra) => regra.escopo === novoEscopo && regra.escopoId === escopoId)) {
      setErro("Já existe uma regra para este alvo.");
      return;
    }

    setErro("");
    setRegras((atual) => [
      ...atual,
      { id: gerarId(), escopo: novoEscopo, escopoId, percentual: novoPercentual, ativo: true },
    ]);
    setNovoAlvo("");
    setNovoPercentual(0);
  }

  async function salvarRegras() {
    setOcupado(true);
    setErro("");
    setAviso("");

    try {
      const resposta = await fetch("/api/v1/commissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config, regras }),
      });

      if (!resposta.ok) throw new Error(await lerErro(resposta));

      setAviso("Regras salvas. Elas valem para as próximas vendas; as anteriores não mudam.");
      await carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível salvar as regras.");
    } finally {
      setOcupado(false);
    }
  }

  async function pagar(vendedorId: string) {
    if (!(await confirmarDialogo(`Pagar as comissões de ${nomeVendedor(vendedorId)} até ${ate}?`))) return;

    setOcupado(true);
    setErro("");
    setAviso("");

    try {
      const resposta = await fetch("/api/v1/commissions/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vendedorId, ate }),
      });

      if (!resposta.ok) throw new Error(await lerErro(resposta));

      setAviso("Pagamento registrado.");
      await carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível registrar o pagamento.");
    } finally {
      setOcupado(false);
    }
  }

  const meuResumo = dados?.resumo.find((item) => item.vendedorId === dados.usuarioId);

  return (
    <section className="space-y-6">
      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {admin ? "Comissões da equipe" : "Minhas comissões"}
        </h2>

        <div className="mt-4 grid items-end gap-3 sm:grid-cols-[160px_160px_auto]">
          <Campo rotulo="De">
            <input type="date" value={de} onChange={(evento) => setDe(evento.target.value)} className={classeInput} />
          </Campo>
          <Campo rotulo="Até">
            <input type="date" value={ate} onChange={(evento) => setAte(evento.target.value)} className={classeInput} />
          </Campo>
        </div>

        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">{erro}</p>
        ) : null}
        {aviso ? (
          <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800">{aviso}</p>
        ) : null}

        {!admin ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Card titulo="A receber" valor={brl.format(meuResumo?.aPagar ?? 0)} descricao="Saldo ainda não pago" />
            <Card titulo="No período" valor={brl.format(meuResumo?.periodo ?? 0)} descricao="Vendas menos estornos" />
            <Card titulo="Pago no período" valor={brl.format(meuResumo?.pago ?? 0)} />
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Vendedor</th>
                  <th className="py-3">No período</th>
                  <th className="py-3">Pago no período</th>
                  <th className="py-3">Saldo a pagar</th>
                  <th className="py-3"></th>
                </tr>
              </thead>
              <tbody>
                {(dados?.resumo ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-slate-500">
                      Nenhuma comissão no período.
                    </td>
                  </tr>
                ) : (
                  (dados?.resumo ?? []).map((item) => (
                    <tr key={item.vendedorId} className="border-b border-slate-100 text-slate-700">
                      <td className="py-3 font-medium">{nomeVendedor(item.vendedorId)}</td>
                      <td className="py-3">{brl.format(item.periodo)}</td>
                      <td className="py-3">{brl.format(item.pago)}</td>
                      <td className="py-3 font-semibold">{brl.format(item.aPagar)}</td>
                      <td className="py-3">
                        {dono && item.aPagar > 0 ? (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => pagar(item.vendedorId)}
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Pagar até {ate.split("-").reverse().join("/")}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Extrato do período</h2>

        {(dados?.lancamentos ?? []).length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum lançamento no período.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Data</th>
                  <th className="py-3">Venda</th>
                  {admin ? <th className="py-3">Vendedor</th> : null}
                  <th className="py-3">Produto</th>
                  <th className="py-3">Base</th>
                  <th className="py-3">%</th>
                  <th className="py-3">Comissão</th>
                  <th className="py-3">Situação</th>
                </tr>
              </thead>
              <tbody>
                {(dados?.lancamentos ?? []).map((linha) => (
                  <tr
                    key={linha.id}
                    className={`border-b border-slate-100 text-slate-700 ${
                      linha.status === "canceled" ? "opacity-50" : ""
                    }`}
                  >
                    <td className="py-3">{new Date(linha.data).toLocaleDateString("pt-BR")}</td>
                    <td className="py-3">
                      #{String(linha.vendaNumero).padStart(6, "0")}
                      {linha.tipo === "reversal" ? " (estorno)" : ""}
                    </td>
                    {admin ? <td className="py-3">{nomeVendedor(linha.vendedorId)}</td> : null}
                    <td className="py-3">
                      {linha.produto}
                      {linha.quantidade ? ` × ${linha.quantidade}` : ""}
                    </td>
                    <td className="py-3">{brl.format(linha.base)}</td>
                    <td className="py-3">{linha.percentual}%</td>
                    <td className={`py-3 font-semibold ${linha.valor < 0 ? "text-rose-600" : ""}`}>
                      {brl.format(linha.valor)}
                    </td>
                    <td className="py-3">{rotuloStatus[linha.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {admin ? (
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Regras de comissão</h2>
          <p className="mt-1 text-xs text-slate-500">
            Vale a regra mais específica: produto ou kit, depois categoria, depois vendedor e por fim o
            padrão da loja. A comissão é calculada em cada venda e gravada; mudar a regra não altera
            vendas anteriores. {dono ? "" : "Somente o proprietário altera as regras."}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={config.enabled}
                disabled={!dono}
                onChange={(evento) => setConfig({ ...config, enabled: evento.target.checked })}
                className="h-4 w-4 accent-purple-600"
              />
              Comissões ativas
            </label>

            <Campo rotulo="Base de cálculo">
              <select
                value={config.base}
                disabled={!dono}
                onChange={(evento) => setConfig({ ...config, base: evento.target.value as Config["base"] })}
                className={classeInput}
              >
                <option value="net_sale">Valor líquido da venda (após desconto)</option>
                <option value="profit">Lucro líquido do item</option>
              </select>
            </Campo>

            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={config.excluirDono}
                disabled={!dono}
                onChange={(evento) => setConfig({ ...config, excluirDono: evento.target.checked })}
                className="h-4 w-4 accent-purple-600"
              />
              Não pagar comissão ao proprietário
            </label>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Tipo</th>
                  <th className="py-3">Alvo</th>
                  <th className="py-3">Percentual</th>
                  <th className="py-3">Ativa</th>
                  <th className="py-3"></th>
                </tr>
              </thead>
              <tbody>
                {regras.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-slate-500">
                      Nenhuma regra. Sem regra, nenhuma comissão é gerada.
                    </td>
                  </tr>
                ) : (
                  regras.map((regra) => (
                    <tr key={regra.id} className="border-b border-slate-100 text-slate-700">
                      <td className="py-3">{rotuloEscopo[regra.escopo]}</td>
                      <td className="py-3">{nomeAlvo(regra)}</td>
                      <td className="py-3">
                        <CampoNumero
                          valor={regra.percentual}
                          aoAlterar={(valor) =>
                            setRegras((atual) =>
                              atual.map((item) =>
                                item.id === regra.id ? { ...item, percentual: Math.min(Math.max(valor, 0), 100) } : item,
                              ),
                            )
                          }
                          className={`${classeInput} w-24`}
                        />
                      </td>
                      <td className="py-3">
                        <input
                          type="checkbox"
                          checked={regra.ativo}
                          disabled={!dono}
                          onChange={(evento) =>
                            setRegras((atual) =>
                              atual.map((item) =>
                                item.id === regra.id ? { ...item, ativo: evento.target.checked } : item,
                              ),
                            )
                          }
                          className="h-4 w-4 accent-purple-600"
                        />
                      </td>
                      <td className="py-3">
                        {dono ? (
                          <button
                            type="button"
                            onClick={() => setRegras((atual) => atual.filter((item) => item.id !== regra.id))}
                            className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
                          >
                            Remover
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {dono ? (
            <>
              <div className="mt-5 grid items-end gap-3 sm:grid-cols-[170px_minmax(0,1fr)_120px_auto]">
                <Campo rotulo="Nova regra para">
                  <select
                    value={novoEscopo}
                    onChange={(evento) => {
                      setNovoEscopo(evento.target.value as Escopo);
                      setNovoAlvo("");
                    }}
                    className={classeInput}
                  >
                    {(Object.keys(rotuloEscopo) as Escopo[]).map((escopo) => (
                      <option key={escopo} value={escopo}>
                        {rotuloEscopo[escopo]}
                      </option>
                    ))}
                  </select>
                </Campo>

                <Campo rotulo="Alvo">
                  <select
                    value={novoAlvo}
                    disabled={novoEscopo === "default"}
                    onChange={(evento) => setNovoAlvo(evento.target.value)}
                    className={classeInput}
                  >
                    <option value="">{novoEscopo === "default" ? "Todas as vendas" : "Selecione"}</option>
                    {alvos.map((alvo) => (
                      <option key={alvo.id} value={alvo.id}>
                        {alvo.nome}
                      </option>
                    ))}
                  </select>
                </Campo>

                <Campo rotulo="Percentual (%)">
                  <CampoNumero valor={novoPercentual} aoAlterar={setNovoPercentual} className={classeInput} />
                </Campo>

                <button
                  type="button"
                  onClick={adicionarRegra}
                  className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Adicionar
                </button>
              </div>

              <button
                type="button"
                disabled={ocupado}
                onClick={salvarRegras}
                className="mt-5 rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:opacity-60"
              >
                {ocupado ? "Salvando..." : "Salvar regras de comissão"}
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {admin && (dados?.pagamentos ?? []).length > 0 ? (
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Pagamentos realizados</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3">Pago em</th>
                  <th className="py-3">Vendedor</th>
                  <th className="py-3">Até</th>
                  <th className="py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {(dados?.pagamentos ?? []).map((pagamento) => (
                  <tr key={pagamento.id} className="border-b border-slate-100 text-slate-700">
                    <td className="py-3">{new Date(pagamento.pagoEm).toLocaleDateString("pt-BR")}</td>
                    <td className="py-3">{nomeVendedor(pagamento.vendedorId)}</td>
                    <td className="py-3">{pagamento.ate.split("-").reverse().join("/")}</td>
                    <td className="py-3 font-semibold">{brl.format(pagamento.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
