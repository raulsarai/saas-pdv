"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  classeInput,
  formatarCep,
  formatarDocumento,
  formatarTelefone,
} from "../../lib/dominio";
import { Campo, Miniatura } from "../../components/ui";
import { confirmar } from "../../lib/dialogo";
import { buscarCep } from "../../lib/cep";
import { registrarConsentimento } from "../../lib/crm";
import Aniversariantes from "../../components/Aniversariantes";
import HistoricoCliente from "../../components/HistoricoCliente";
import Paginacao from "../../components/Paginacao";
import EtiquetaPlano from "../../components/EtiquetaPlano";
import { usePlano } from "../../lib/usePlano";
import { rotuloBloqueio } from "../../lib/planos";

type Cliente = {
  id: string;
  nome: string;
  documento: string;
  telefone: string;
  email: string;
  nascimento: string;
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  observacoes: string;
  marketing_opt_in: boolean;
};

const vazio: Omit<Cliente, "id"> = {
  nome: "",
  documento: "",
  telefone: "",
  email: "",
  nascimento: "",
  cep: "",
  rua: "",
  numero: "",
  bairro: "",
  cidade: "",
  uf: "",
  observacoes: "",
  marketing_opt_in: false,
};

export default function ClientesPage() {
  const { permite } = usePlano();
  const podeNascimento = permite("cli.nascimento");
  const podeMarketing = permite("cli.marketing");
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Omit<Cliente, "id">>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [historico, setHistorico] = useState<{ id: string; nome: string } | null>(null);
  const [salvandoCliente, setSalvandoCliente] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [avisoCep, setAvisoCep] = useState("");
  const cepPreenchido = useRef({ rua: "", bairro: "", cidade: "", uf: "" });
  const TAM_PAGINA = 20;
  const [pagina, setPagina] = useState(1);
  const paginaSegura = Math.min(pagina, Math.max(1, Math.ceil(clientes.length / TAM_PAGINA)));
  const clientesPagina = clientes.slice((paginaSegura - 1) * TAM_PAGINA, paginaSegura * TAM_PAGINA);

  useEffect(() => {
    setPagina(1);
  }, [busca]);

  const carregar = useCallback(async (termo: string) => {
    const resposta = await fetch(
      "/api/v1/customers" + (termo ? "?busca=" + encodeURIComponent(termo) : ""),
      { cache: "no-store" },
    );
    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar os clientes.");
      return;
    }

    setClientes(corpo.clientes);
  }, []);

  useEffect(() => {
    const temporizador = setTimeout(() => carregar(busca), 300);

    return () => clearTimeout(temporizador);
  }, [busca, carregar]);

  function alterar(chave: keyof Omit<Cliente, "id">, valor: string) {
    setForm((atual) => ({ ...atual, [chave]: valor }));
    setErro("");
    setAviso("");
  }

  async function consultarCep(valor: string) {
    const digitos = valor.replace(/\D/g, "");

    if (digitos.length !== 8) {
      setAvisoCep("");
      return;
    }

    setBuscandoCep(true);
    setAvisoCep("");

    try {
      const endereco = await buscarCep(digitos);

      if (!endereco) {
        setAvisoCep("CEP não encontrado. Preencha o endereço manualmente.");
        return;
      }

      const anterior = cepPreenchido.current;
      const aplicado = { rua: "", bairro: "", cidade: "", uf: "" };

      setForm((atual) => {
        aplicado.rua = !atual.rua.trim() || atual.rua === anterior.rua ? endereco.rua : atual.rua;
        aplicado.bairro =
          !atual.bairro.trim() || atual.bairro === anterior.bairro
            ? endereco.bairro
            : atual.bairro;
        aplicado.cidade =
          !atual.cidade.trim() || atual.cidade === anterior.cidade
            ? endereco.cidade
            : atual.cidade;
        aplicado.uf = !atual.uf.trim() || atual.uf === anterior.uf ? endereco.uf : atual.uf;

        return { ...atual, cep: endereco.cep, ...aplicado };
      });

      cepPreenchido.current = aplicado;
      setAvisoCep("");
    } finally {
      setBuscandoCep(false);
    }
  }

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (salvandoCliente) return;

    const celular = form.telefone.replace(/\D/g, "");

    if (!form.nome.trim()) {
      setAviso("");
      setErro("Informe o nome do cliente.");
      return;
    }

    if (celular.length !== 11 || celular[2] !== "9") {
      setAviso("");
      setErro("Informe um celular válido com DDD, por exemplo (11) 99999-9999.");
      return;
    }

    setErro("");
    setAviso("");
    setSalvandoCliente(true);

    try {
      const resposta = await fetch(
        editando ? "/api/v1/customers/" + editando : "/api/v1/customers",
        {
          method: editando ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível salvar o cliente.");
        return;
      }

      const clienteId = editando ?? corpo?.id;

      if (clienteId) {
        await registrarConsentimento(clienteId, marketing).catch(() => null);
      }

      setErro("");
      setAviso(editando ? "Cliente atualizado." : "Cliente cadastrado.");
      setForm(vazio);
      setEditando(null);
      setMarketing(false);
      await carregar(busca);
    } catch {
      setErro("Não foi possível salvar. Verifique a conexão e tente de novo.");
    } finally {
      setSalvandoCliente(false);
    }
  }

  function editar(cliente: Cliente) {
    const { id, ...resto } = cliente;

    setEditando(id);
    setForm(resto);
    setMarketing(Boolean((cliente as Cliente & { marketing_opt_in?: boolean }).marketing_opt_in));
    setErro("");
    setAviso("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function excluir(cliente: Cliente) {
    const confirmado = await confirmar({
      titulo: "Excluir cliente?",
      mensagem:
        cliente.nome + " será removido do cadastro. Essa ação não pode ser desfeita.",
      confirmarTexto: "Excluir",
      perigo: true,
    });

    if (!confirmado) return;

    setErro("");
    setAviso("");

    const resposta = await fetch("/api/v1/customers/" + cliente.id, {
      method: "DELETE",
    });
    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível excluir.");
      return;
    }

    if (editando === cliente.id) {
      setEditando(null);
      setForm(vazio);
    }

    setAviso("Cliente excluído.");
    await carregar(busca);
  }

  function cancelarEdicao() {
    setEditando(null);
    setForm(vazio);
    setErro("");
  }

  return (
    <section className="space-y-6">
      {permite("cli.aniversariantes") ? <Aniversariantes /> : null}
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {editando ? "Editar cliente" : "Novo cliente"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Cadastro para contato, histórico e vendas futuras.
        </p>

        <form onSubmit={salvar} className="mt-5 grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome *">
              <input
                required
                value={form.nome}
                onChange={(evento) => alterar("nome", evento.target.value)}
                placeholder="Nome completo"
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="CPF ou CNPJ">
              <input
                inputMode="numeric"
                value={form.documento}
                onChange={(evento) =>
                  alterar("documento", formatarDocumento(evento.target.value))
                }
                placeholder="000.000.000-00"
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="Celular / WhatsApp *">
              <input
                required
                maxLength={15}
                inputMode="tel"
                value={form.telefone}
                onChange={(evento) =>
                  alterar("telefone", formatarTelefone(evento.target.value))
                }
                placeholder="(11) 99999-9999"
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="E-mail">
              <input
                type="email"
                value={form.email}
                onChange={(evento) => alterar("email", evento.target.value)}
                placeholder="cliente@email.com"
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="Nascimento">
              <input
                type="date"
                disabled={!podeNascimento}
                value={form.nascimento}
                onChange={(evento) => alterar("nascimento", evento.target.value)}
                className={classeInput + " w-full disabled:cursor-not-allowed disabled:opacity-50"}
              />
              <EtiquetaPlano recurso="cli.nascimento" className="mt-1" />
            </Campo>

            <label className={"flex items-start gap-3 rounded-2xl bg-slate-50 p-4 sm:col-span-2" + (podeMarketing ? "" : " cursor-not-allowed opacity-60")}>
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
                Consentimento registrado com data e hora. O cliente pode sair quando quiser.
              </span>
            </label>
          </div>

          <p className="text-sm font-semibold text-slate-700">Endereço</p>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)_minmax(0,110px)]">
            <Campo rotulo="CEP">
              <input
                inputMode="numeric"
                value={form.cep}
                onChange={(evento) => {
                  const formatado = formatarCep(evento.target.value);

                  alterar("cep", formatado);
                  consultarCep(formatado);
                }}
                placeholder="00000-000"
                className={classeInput + " w-full"}
              />
              {buscandoCep ? (
                <p className="mt-1 text-xs text-slate-500">Buscando endereço...</p>
              ) : null}
              {avisoCep ? (
                <p className="mt-1 text-xs text-amber-700">{avisoCep}</p>
              ) : null}
            </Campo>
            <Campo rotulo="Rua">
              <input
                value={form.rua}
                onChange={(evento) => alterar("rua", evento.target.value)}
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="Número">
              <input
                value={form.numero}
                onChange={(evento) => alterar("numero", evento.target.value)}
                className={classeInput + " w-full"}
              />
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,100px)]">
            <Campo rotulo="Bairro">
              <input
                value={form.bairro}
                onChange={(evento) => alterar("bairro", evento.target.value)}
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="Cidade">
              <input
                value={form.cidade}
                onChange={(evento) => alterar("cidade", evento.target.value)}
                className={classeInput + " w-full"}
              />
            </Campo>
            <Campo rotulo="UF">
              <input
                maxLength={2}
                value={form.uf}
                onChange={(evento) =>
                  alterar("uf", evento.target.value.toUpperCase())
                }
                placeholder="SP"
                className={classeInput + " w-full"}
              />
            </Campo>
          </div>

          <Campo rotulo="Observações">
            <textarea
              rows={3}
              value={form.observacoes}
              onChange={(evento) => alterar("observacoes", evento.target.value)}
              placeholder="Preferências, restrições, lembretes"
              className={classeInput + " min-h-[88px] w-full resize-y"}
            />
          </Campo>

          {erro ? (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {erro}
            </p>
          ) : null}
          {aviso ? (
            <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              {aviso}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={salvandoCliente}
              className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {salvandoCliente
                ? "Salvando..."
                : editando
                  ? "Salvar alterações"
                  : "Cadastrar cliente"}
            </button>
            {editando ? (
              <button
                type="button"
                onClick={cancelarEdicao}
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Cancelar edição
              </button>
            ) : null}
          </div>
        </form>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">
            Clientes cadastrados
          </h2>
          <input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar por nome, telefone ou e-mail"
            className={classeInput + " w-full sm:w-80"}
          />
        </div>

        {clientes.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            Nenhum cliente encontrado.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {clientesPagina.map((cliente) => (
              <div
                key={cliente.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Miniatura src="" nome={cliente.nome} className="h-10 w-10" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {cliente.nome}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[cliente.telefone, cliente.email, cliente.documento]
                        .filter(Boolean)
                        .join(" • ") || "Sem contato cadastrado"}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!permite("cli.historico")}
                    title={permite("cli.historico") ? undefined : rotuloBloqueio("cli.historico")}
                    onClick={() => setHistorico({ id: cliente.id, nome: cliente.nome })}
                    className="rounded-xl bg-purple-50 px-3 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Histórico<EtiquetaPlano recurso="cli.historico" className="ml-1.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => editar(cliente)}
                    className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => excluir(cliente)}
                    className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Paginacao
          pagina={paginaSegura}
          total={clientes.length}
          porPagina={TAM_PAGINA}
          aoMudar={setPagina}
        />
      </div>
      {historico ? (
        <HistoricoCliente cliente={historico} aoFechar={() => setHistorico(null)} />
      ) : null}
    </section>
  );
}
