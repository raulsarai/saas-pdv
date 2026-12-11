"use client";

import { useCallback, useEffect, useState } from "react";
import {
  classeInput,
  formatarCep,
  formatarDocumento,
  formatarTelefone,
} from "../../lib/dominio";
import { Campo, Miniatura } from "../../components/ui";
import { confirmar } from "../../lib/dialogo";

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
};

export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Omit<Cliente, "id">>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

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
  }

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setAviso("");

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

    setAviso(editando ? "Cliente atualizado." : "Cliente cadastrado.");
    setForm(vazio);
    setEditando(null);
    await carregar(busca);
  }

  function editar(cliente: Cliente) {
    const { id, ...resto } = cliente;

    setEditando(id);
    setForm(resto);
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
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          {editando ? "Editar cliente" : "Novo cliente"}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Cadastro para contato, histórico e vendas futuras.
        </p>

        <form onSubmit={salvar} className="mt-5 grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome">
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
            <Campo rotulo="Telefone / WhatsApp">
              <input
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
                value={form.nascimento}
                onChange={(evento) => alterar("nascimento", evento.target.value)}
                className={classeInput + " w-full"}
              />
            </Campo>
          </div>

          <p className="text-sm font-semibold text-slate-700">Endereço</p>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)_minmax(0,110px)]">
            <Campo rotulo="CEP">
              <input
                inputMode="numeric"
                value={form.cep}
                onChange={(evento) =>
                  alterar("cep", formatarCep(evento.target.value))
                }
                placeholder="00000-000"
                className={classeInput + " w-full"}
              />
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
              className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
            >
              {editando ? "Salvar alterações" : "Cadastrar cliente"}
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
            {clientes.map((cliente) => (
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
      </div>
    </section>
  );
}
