"use client";

import { useEffect, useMemo, useState } from "react";
import CampoNumero from "../../../components/CampoNumero";
import { classeInput } from "../../../lib/dominio";
import { confirmar } from "../../../lib/dialogo";
import { moeda } from "../../../lib/relatorios";

type Categoria = { id: string; name: string; sortOrder: number };

type Servico = {
  id?: string;
  categoryId: string | null;
  name: string;
  description: string;
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  price: number;
  cost: number;
  commissionPct: number | null;
  depositType: "none" | "percent" | "fixed";
  depositValue: number;
  modality: "unit" | "home" | "online";
  onlineBookable: boolean;
  color: string;
  active: boolean;
};

const modelo = (): Servico => ({
  categoryId: null,
  name: "",
  description: "",
  durationMin: 60,
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  price: 0,
  cost: 0,
  commissionPct: null,
  depositType: "none",
  depositValue: 0,
  modality: "unit",
  onlineBookable: true,
  color: "#9333ea",
  active: true,
});

const modalidades = { unit: "Na unidade", home: "No endereço do cliente", online: "Online" } as const;
const secao = "min-w-0 rounded-3xl bg-white p-6 shadow-sm";
const rotuloCampo = "grid gap-1 text-sm font-medium text-slate-700";

function duracaoTexto(minutos: number) {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;

  if (horas === 0) return `${resto} min`;

  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

export default function ServicosPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [versao, setVersao] = useState(0);
  const [editando, setEditando] = useState<Servico | null>(null);
  const [novaCategoria, setNovaCategoria] = useState("");
  const [nomesCategoria, setNomesCategoria] = useState<Record<string, string>>({});
  const [filtro, setFiltro] = useState("todas");
  const [arquivados, setArquivados] = useState(false);
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/agenda/services", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar os serviços.");
        if (cancelado) return;

        setCategorias(corpo.categorias as Categoria[]);
        setServicos(corpo.servicos as Servico[]);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      });

    return () => {
      cancelado = true;
    };
  }, [versao]);

  async function chamar(caminho: string, metodo: "PUT" | "DELETE", corpo?: unknown, parametro = "") {
    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch(`/api/v1/agenda/${caminho}${parametro}`, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const resultado = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(resultado?.message ?? "Não foi possível concluir a operação.");
        return false;
      }

      setVersao((atual) => atual + 1);

      return true;
    } catch {
      setErro("Não foi possível concluir a operação.");
      return false;
    } finally {
      setEnviando(false);
    }
  }

  const nomeCategoria = useMemo(() => new Map(categorias.map((item) => [item.id, item.name])), [categorias]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return servicos
      .filter((servico) => (arquivados ? true : servico.active))
      .filter((servico) => filtro === "todas" || (filtro === "sem" ? !servico.categoryId : servico.categoryId === filtro))
      .filter((servico) => !termo || servico.name.toLowerCase().includes(termo))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [servicos, filtro, arquivados, busca]);

  async function salvarServico() {
    if (!editando) return;

    if (!editando.name.trim()) {
      setErro("Informe o nome do serviço.");
      return;
    }

    if (await chamar("services", "PUT", editando)) setEditando(null);
  }

  async function arquivar(servico: Servico) {
    if (!(await confirmar(`Arquivar "${servico.name}"? Ele deixa de aparecer para agendamento, mas o histórico é mantido.`))) return;

    await chamar("services", "DELETE", undefined, `?id=${servico.id}`);
  }

  async function excluirCategoria(categoria: Categoria) {
    if (!(await confirmar(`Excluir a categoria "${categoria.name}"?`))) return;

    await chamar("categories", "DELETE", undefined, `?id=${categoria.id}`);
  }

  async function adicionarCategoria() {
    if (!novaCategoria.trim()) return;

    if (await chamar("categories", "PUT", { name: novaCategoria.trim(), sortOrder: categorias.length })) setNovaCategoria("");
  }

  const margem = editando ? editando.price - editando.cost : 0;

  return (
    <div className="space-y-5">
      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Categorias</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {categorias.map((categoria) => (
            <div key={categoria.id} className="flex items-center gap-1 rounded-xl bg-slate-50 p-1.5">
              <input
                value={nomesCategoria[categoria.id] ?? categoria.name}
                onChange={(evento) => setNomesCategoria((atual) => ({ ...atual, [categoria.id]: evento.target.value }))}
                className={classeInput + " w-40!"}
                aria-label="Nome da categoria"
              />
              {nomesCategoria[categoria.id] !== undefined && nomesCategoria[categoria.id] !== categoria.name ? (
                <button
                  type="button"
                  disabled={enviando}
                  onClick={async () => {
                    if (await chamar("categories", "PUT", { id: categoria.id, name: nomesCategoria[categoria.id], sortOrder: categoria.sortOrder })) {
                      setNomesCategoria((atual) => {
                        const proximo = { ...atual };

                        delete proximo[categoria.id];

                        return proximo;
                      });
                    }
                  }}
                  className="rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  Salvar
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => excluirCategoria(categoria)}
                className="rounded-lg px-2 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                aria-label={"Excluir " + categoria.name}
              >
                Excluir
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1 rounded-xl border border-dashed border-slate-300 p-1.5">
            <input
              value={novaCategoria}
              onChange={(evento) => setNovaCategoria(evento.target.value)}
              placeholder="Nova categoria"
              className={classeInput + " w-40!"}
            />
            <button
              type="button"
              disabled={enviando || !novaCategoria.trim()}
              onClick={adicionarCategoria}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Adicionar
            </button>
          </div>
        </div>
      </section>

      {editando ? (
        <section className={secao}>
          <h2 className="text-lg font-bold text-slate-900">{editando.id ? "Editar serviço" : "Novo serviço"}</h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className={rotuloCampo + " lg:col-span-2"}>
              Nome *
              <input value={editando.name} onChange={(evento) => setEditando({ ...editando, name: evento.target.value })} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Categoria
              <select
                value={editando.categoryId ?? ""}
                onChange={(evento) => setEditando({ ...editando, categoryId: evento.target.value || null })}
                className={classeInput}
              >
                <option value="">Sem categoria</option>
                {categorias.map((categoria) => (
                  <option key={categoria.id} value={categoria.id}>
                    {categoria.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={rotuloCampo + " sm:col-span-2 lg:col-span-3"}>
              Descrição (aparece na página pública)
              <textarea rows={2} value={editando.description} onChange={(evento) => setEditando({ ...editando, description: evento.target.value })} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Duração (minutos)
              <CampoNumero valor={editando.durationMin} aoAlterar={(valor) => setEditando({ ...editando, durationMin: Math.max(5, Math.round(valor)) })} decimais={0} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Intervalo antes (min)
              <CampoNumero valor={editando.bufferBeforeMin} aoAlterar={(valor) => setEditando({ ...editando, bufferBeforeMin: Math.max(0, Math.round(valor)) })} decimais={0} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Intervalo depois (min)
              <CampoNumero valor={editando.bufferAfterMin} aoAlterar={(valor) => setEditando({ ...editando, bufferAfterMin: Math.max(0, Math.round(valor)) })} decimais={0} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Preço (R$)
              <CampoNumero valor={editando.price} aoAlterar={(valor) => setEditando({ ...editando, price: Math.max(0, valor) })} decimais={2} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Custo estimado (R$)
              <CampoNumero valor={editando.cost} aoAlterar={(valor) => setEditando({ ...editando, cost: Math.max(0, valor) })} decimais={2} className={classeInput} />
              <span className="text-xs font-normal text-slate-500">Insumos e materiais. Margem: {moeda(margem)}</span>
            </label>
            <label className={rotuloCampo}>
              Comissão do serviço (%)
              <CampoNumero
                valor={editando.commissionPct ?? 0}
                aoAlterar={(valor) => setEditando({ ...editando, commissionPct: valor > 0 ? Math.min(100, valor) : null })}
                decimais={2}
                maximo={100}
                className={classeInput}
              />
              <span className="text-xs font-normal text-slate-500">Deixe zero para usar a regra padrão de comissão da loja.</span>
            </label>
            <label className={rotuloCampo}>
              Onde acontece
              <select value={editando.modality} onChange={(evento) => setEditando({ ...editando, modality: evento.target.value as Servico["modality"] })} className={classeInput}>
                {Object.entries(modalidades).map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label className={rotuloCampo}>
              Sinal
              <select value={editando.depositType} onChange={(evento) => setEditando({ ...editando, depositType: evento.target.value as Servico["depositType"] })} className={classeInput}>
                <option value="none">Sem sinal</option>
                <option value="percent">Percentual do preço</option>
                <option value="fixed">Valor fixo</option>
              </select>
            </label>
            {editando.depositType !== "none" ? (
              <label className={rotuloCampo}>
                {editando.depositType === "percent" ? "Sinal (%)" : "Sinal (R$)"}
                <CampoNumero valor={editando.depositValue} aoAlterar={(valor) => setEditando({ ...editando, depositValue: Math.max(0, valor) })} decimais={2} className={classeInput} />
              </label>
            ) : null}
            <label className={rotuloCampo}>
              Cor na agenda
              <input type="color" value={editando.color} onChange={(evento) => setEditando({ ...editando, color: evento.target.value })} className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editando.onlineBookable} onChange={(evento) => setEditando({ ...editando, onlineBookable: evento.target.checked })} className="h-4 w-4 accent-purple-600" />
              Disponível para agendamento online
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editando.active} onChange={(evento) => setEditando({ ...editando, active: evento.target.checked })} className="h-4 w-4 accent-purple-600" />
              Ativo
            </label>
          </div>

          <div className="mt-5 flex gap-2">
            <button type="button" disabled={enviando} onClick={salvarServico} className="rounded-xl bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
              {enviando ? "Salvando…" : "Salvar serviço"}
            </button>
            <button type="button" onClick={() => setEditando(null)} className="rounded-xl border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100">
              Cancelar
            </button>
          </div>
        </section>
      ) : null}

      <section className={secao}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Serviços</h2>
          <button type="button" onClick={() => setEditando(modelo())} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">
            Novo serviço
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select value={filtro} onChange={(evento) => setFiltro(evento.target.value)} className={classeInput + " w-52!"}>
            <option value="todas">Todas as categorias</option>
            <option value="sem">Sem categoria</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.name}
              </option>
            ))}
          </select>
          <input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar serviço" className={classeInput + " w-60!"} />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={arquivados} onChange={(evento) => setArquivados(evento.target.checked)} className="h-4 w-4 accent-purple-600" />
            Mostrar arquivados
          </label>
        </div>

        {visiveis.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Nenhum serviço ainda. Crie um acima ou aplique o modelo do seu segmento em Configurações da agenda.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Serviço</th>
                  <th className="py-2 pr-3">Categoria</th>
                  <th className="py-2 pr-3">Onde</th>
                  <th className="py-2 pr-3 text-right">Duração</th>
                  <th className="py-2 pr-3 text-right">Preço</th>
                  <th className="py-2 pr-3 text-right">Margem</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {visiveis.map((servico) => (
                  <tr key={servico.id} className={"border-b border-slate-100 text-slate-700 " + (servico.active ? "" : "opacity-60")}>
                    <td className="py-3 pr-3 font-medium text-slate-900">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ backgroundColor: servico.color }} />
                      {servico.name}
                      {!servico.active ? <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Arquivado</span> : null}
                      {servico.active && !servico.onlineBookable ? <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Só no balcão</span> : null}
                    </td>
                    <td className="py-3 pr-3">{servico.categoryId ? nomeCategoria.get(servico.categoryId) ?? "—" : "—"}</td>
                    <td className="py-3 pr-3">{modalidades[servico.modality]}</td>
                    <td className="py-3 pr-3 text-right">{duracaoTexto(servico.durationMin)}</td>
                    <td className="py-3 pr-3 text-right font-semibold">{moeda(servico.price)}</td>
                    <td className={"py-3 pr-3 text-right " + (servico.price - servico.cost < 0 ? "text-rose-700" : "text-emerald-700")}>{moeda(servico.price - servico.cost)}</td>
                    <td className="py-3 text-right">
                      <button type="button" onClick={() => setEditando({ ...servico })} className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                        Editar
                      </button>
                      {servico.active ? (
                        <button type="button" onClick={() => arquivar(servico)} className="ml-2 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                          Arquivar
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
