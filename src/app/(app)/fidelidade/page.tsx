"use client";

import { useEffect, useState } from "react";
import { brl, classeInput } from "../../lib/dominio";
import {
  carregarFidelidade,
  alternarCampanha,
  atualizarCampanha,
  criarCampanha,
  excluirCampanha,
  listarCampanhas,
  listarMovimentos,
  obterTenantId,
  publicoDaCampanha,
  salvarFidelidade,
} from "../../lib/fidelidade";
import type { ContatoCampanha, PublicoCampanha } from "../../lib/fidelidade";
import { Campo } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import SeletorBusca from "../../components/SeletorBusca";
import AutomacoesCrm from "../../components/AutomacoesCrm";
import { confirmar } from "../../lib/dialogo";

const publicos: { valor: PublicoCampanha; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos os clientes" },
  { valor: "aniversariantes", rotulo: "Aniversariantes do mês" },
  { valor: "inativos", rotulo: "Sem comprar há 90 dias" },
  { valor: "top", rotulo: "Compradores recentes" },
];

type CampanhaSalva = {
  id: string;
  nome: string;
  mensagem: string;
  publico: string;
  ativo: boolean;
};

export default function FidelidadePage() {
  const [tenantId, setTenantId] = useState("");
  const [ativo, setAtivo] = useState(false);
  const [percentual, setPercentual] = useState(5);
  const [validade, setValidade] = useState(60);
  const [minimo, setMinimo] = useState(5);
  const [movimentos, setMovimentos] = useState<Awaited<ReturnType<typeof listarMovimentos>>>([]);
  const [nome, setNome] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [publico, setPublico] = useState<PublicoCampanha>("todos");
  const [contatos, setContatos] = useState<ContatoCampanha[]>([]);
  const [campanhas, setCampanhas] = useState<Awaited<ReturnType<typeof listarCampanhas>>>([]);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [editandoCampanha, setEditandoCampanha] = useState<string | null>(null);
  const [processandoCampanha, setProcessandoCampanha] = useState<string | null>(null);

  useEffect(() => {
    obterTenantId()
      .then(async (id) => {
        setTenantId(id);
        const config = await carregarFidelidade(id);

        setAtivo(config.enabled);
        setPercentual(config.percentual);
        setValidade(config.validade_dias);
        setMinimo(config.minimo_resgate);
        setMovimentos(await listarMovimentos());
        setCampanhas(await listarCampanhas());
      })
      .catch((falha) =>
        setErro(falha instanceof Error ? falha.message : "Falha ao carregar."),
      );
  }, []);

  useEffect(() => {
    publicoDaCampanha(publico)
      .then(setContatos)
      .catch(() => setContatos([]));
  }, [publico]);

  async function salvarConfig() {
    setSalvando(true);
    setErro("");
    setAviso("");

    try {
      await salvarFidelidade(tenantId, {
        enabled: ativo,
        percentual,
        validade_dias: validade,
        minimo_resgate: minimo,
      });
      setAviso("Configuração de fidelidade salva.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvarCampanha() {
    if (!nome.trim() || !mensagem.trim()) {
      setErro("Dê um nome e escreva a mensagem da campanha.");
      return;
    }

    setErro("");
    setAviso("");

    try {
      if (editandoCampanha) {
        await atualizarCampanha(editandoCampanha, {
          nome: nome.trim(),
          mensagem: mensagem.trim(),
          publico,
        });
        setAviso("Campanha atualizada.");
      } else {
        await criarCampanha({ tenantId, nome, mensagem, publico });
        setAviso("Campanha criada.");
      }

      setEditandoCampanha(null);
      setNome("");
      setMensagem("");
      setCampanhas(await listarCampanhas());
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao criar campanha.");
    }
  }

  function editarCampanha(campanha: CampanhaSalva) {
    setErro("");
    setAviso("");
    setEditandoCampanha(campanha.id);
    setNome(campanha.nome);
    setMensagem(campanha.mensagem);
    setPublico(campanha.publico as PublicoCampanha);
    document
      .getElementById("form-campanha")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelarEdicaoCampanha() {
    setEditandoCampanha(null);
    setNome("");
    setMensagem("");
    setErro("");
  }

  async function alternarAtiva(campanha: CampanhaSalva) {
    if (processandoCampanha) return;

    setProcessandoCampanha(campanha.id);
    setErro("");
    setAviso("");

    try {
      await alternarCampanha(campanha.id, !campanha.ativo);
      setCampanhas(await listarCampanhas());
      setAviso(campanha.ativo ? "Campanha inativada." : "Campanha ativada.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao alterar a campanha.");
    } finally {
      setProcessandoCampanha(null);
    }
  }

  async function removerCampanha(campanha: CampanhaSalva) {
    if (processandoCampanha) return;

    const confirmado = await confirmar({
      titulo: "Excluir campanha?",
      mensagem: campanha.nome + " será removida. Essa ação não pode ser desfeita.",
      confirmarTexto: "Excluir",
      perigo: true,
    });

    if (!confirmado) return;

    setProcessandoCampanha(campanha.id);
    setErro("");
    setAviso("");

    try {
      await excluirCampanha(campanha.id);

      if (editandoCampanha === campanha.id) cancelarEdicaoCampanha();

      setCampanhas(await listarCampanhas());
      setAviso("Campanha excluída.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao excluir a campanha.");
    } finally {
      setProcessandoCampanha(null);
    }
  }

  const textoWhats = encodeURIComponent(mensagem);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Fidelidade e campanhas</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cashback automático nas vendas e campanhas segmentadas por WhatsApp.
        </p>
      </div>

      {erro ? (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p>
      ) : null}
      {aviso ? (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {aviso}
        </p>
      ) : null}

      {tenantId ? <AutomacoesCrm tenantId={tenantId} /> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">Cashback</h2>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(evento) => setAtivo(evento.target.checked)}
                className="h-4 w-4"
              />
              Ativo
            </label>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Campo rotulo="Percentual (%)">
              <CampoNumero
                valor={percentual}
                aoAlterar={setPercentual}
                decimais={1}
                maximo={30}
                selecionarAoFocar
                className={classeInput}
              />
            </Campo>
            <Campo rotulo="Validade (dias)">
              <CampoNumero
                valor={validade}
                aoAlterar={setValidade}
                decimais={0}
                minimo={1}
                maximo={365}
                selecionarAoFocar
                className={classeInput}
              />
            </Campo>
            <Campo rotulo="Resgate mínimo">
              <CampoNumero
                valor={minimo}
                aoAlterar={setMinimo}
                decimais={2}
                maximo={10000}
                selecionarAoFocar
                className={classeInput}
              />
            </Campo>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            O crédito é gerado quando a venda é finalizada e o nome do cliente bate com o cadastro.
          </p>

          <button
            type="button"
            onClick={salvarConfig}
            disabled={salvando || !tenantId}
            className="mt-4 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Salvar configuração"}
          </button>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Últimos movimentos</h2>

          <div className="mt-4 max-h-64 divide-y divide-slate-100 overflow-auto">
            {movimentos.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum movimento ainda.</p>
            ) : (
              movimentos.map((movimento) => (
                <div key={movimento.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {movimento.descricao ?? movimento.tipo}
                    </p>
                    <p className="text-xs text-slate-500">
                      {new Date(movimento.created_at).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-sm font-semibold ${
                      movimento.tipo === "credito" ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {movimento.tipo === "credito" ? "+" : "-"}
                    {brl.format(movimento.valor)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div id="form-campanha" className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">
            {editandoCampanha ? "Editar campanha" : "Nova campanha"}
          </h2>
          {editandoCampanha ? (
            <button
              type="button"
              onClick={cancelarEdicaoCampanha}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar edição
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome da campanha">
            <input
              value={nome}
              onChange={(evento) => setNome(evento.target.value)}
              className={classeInput}
              placeholder="Ex.: Aniversário com 10% off"
            />
          </Campo>
          <Campo rotulo="Público">
            <SeletorBusca
              valor={publico}
              opcoes={publicos}
              aoAlterar={(valor) => setPublico(valor as PublicoCampanha)}
            />
          </Campo>
        </div>

        <Campo rotulo="Mensagem">
          <textarea
            rows={3}
            value={mensagem}
            onChange={(evento) => setMensagem(evento.target.value)}
            className={`${classeInput} mt-1 resize-y`}
            placeholder="Olá! Seu mês é de festa..."
          />
        </Campo>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {contatos.length} contato{contatos.length === 1 ? "" : "s"} neste público
          </span>
          <button
            type="button"
            onClick={salvarCampanha}
            disabled={!tenantId}
            className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
          >
            {editandoCampanha ? "Salvar alterações" : "Criar campanha"}
          </button>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {contatos.slice(0, 12).map((contato) => (
            <div
              key={contato.id}
              className="flex min-w-0 items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2"
            >
              <span className="truncate text-sm text-slate-700">{contato.nome}</span>
              {contato.telefone && mensagem ? (
                <a
                  href={`https://wa.me/55${contato.telefone.replace(/\D/g, "")}?text=${textoWhats}`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white"
                >
                  Enviar
                </a>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      {campanhas.length > 0 ? (
        <div className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Campanhas salvas</h2>

          <div className="mt-4 divide-y divide-slate-100">
            {campanhas.map((campanha) => (
              <div
                key={campanha.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className={`min-w-0 flex-1 ${campanha.ativo === false ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{campanha.nome}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        campanha.ativo === false
                          ? "bg-slate-100 text-slate-600"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {campanha.ativo === false ? "Inativa" : "Ativa"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{campanha.mensagem}</p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => editarCampanha(campanha)}
                    disabled={processandoCampanha === campanha.id}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => alternarAtiva(campanha)}
                    disabled={processandoCampanha === campanha.id}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  >
                    {campanha.ativo === false ? "Ativar" : "Inativar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removerCampanha(campanha)}
                    disabled={processandoCampanha === campanha.id}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
