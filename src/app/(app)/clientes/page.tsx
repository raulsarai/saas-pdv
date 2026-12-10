"use client";

import { useCallback, useEffect, useState } from "react";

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

const campo =
  "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-purple-400";

export default function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Omit<Cliente, "id">>(vazio);
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async (termo: string) => {
    const resposta = await fetch(
      `/api/v1/customers${termo ? `?busca=${encodeURIComponent(termo)}` : ""}`,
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
      editando ? `/api/v1/customers/${editando}` : "/api/v1/customers",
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
    if (!window.confirm(`Excluir ${cliente.nome}?`)) return;

    setErro("");
    setAviso("");

    const resposta = await fetch(`/api/v1/customers/${cliente.id}`, { method: "DELETE" });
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

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Clientes</h1>
        <p className="text-sm text-slate-500">
          Cadastro para contato, histórico e vendas futuras.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p>
      ) : null}

      <form onSubmit={salvar} className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
        <h2 className="font-semibold text-slate-900 sm:col-span-2">
          {editando ? "Editar cliente" : "Novo cliente"}
        </h2>

        <input
          required
          placeholder="Nome"
          value={form.nome}
          onChange={(evento) => alterar("nome", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="CPF ou CNPJ"
          value={form.documento}
          onChange={(evento) => alterar("documento", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="Telefone"
          value={form.telefone}
          onChange={(evento) => alterar("telefone", evento.target.value)}
          className={campo}
        />
        <input
          type="email"
          placeholder="E-mail"
          value={form.email}
          onChange={(evento) => alterar("email", evento.target.value)}
          className={campo}
        />
        <label className="text-xs text-slate-500">
          Nascimento
          <input
            type="date"
            value={form.nascimento}
            onChange={(evento) => alterar("nascimento", evento.target.value)}
            className={campo}
          />
        </label>
        <input
          placeholder="CEP"
          value={form.cep}
          onChange={(evento) => alterar("cep", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="Rua"
          value={form.rua}
          onChange={(evento) => alterar("rua", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="Número"
          value={form.numero}
          onChange={(evento) => alterar("numero", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="Bairro"
          value={form.bairro}
          onChange={(evento) => alterar("bairro", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="Cidade"
          value={form.cidade}
          onChange={(evento) => alterar("cidade", evento.target.value)}
          className={campo}
        />
        <input
          placeholder="UF"
          maxLength={2}
          value={form.uf}
          onChange={(evento) => alterar("uf", evento.target.value.toUpperCase())}
          className={campo}
        />
        <textarea
          placeholder="Observações"
          value={form.observacoes}
          onChange={(evento) => alterar("observacoes", evento.target.value)}
          className={`${campo} sm:col-span-2`}
          rows={2}
        />

        <div className="flex gap-2 sm:col-span-2">
          <button className="rounded-xl bg-purple-600 px-4 py-2 font-semibold text-white hover:bg-purple-700">
            {editando ? "Salvar alterações" : "Cadastrar cliente"}
          </button>
          {editando ? (
            <button
              type="button"
              onClick={() => {
                setEditando(null);
                setForm(vazio);
              }}
              className="rounded-xl bg-slate-100 px-4 py-2 font-semibold text-slate-700"
            >
              Cancelar
            </button>
          ) : null}
        </div>
      </form>

      <div className="space-y-3">
        <input
          placeholder="Buscar por nome, telefone ou e-mail"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          className={campo}
        />

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {clientes.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Nenhum cliente encontrado.</p>
          ) : (
            clientes.map((cliente) => (
              <div
                key={cliente.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{cliente.nome}</p>
                  <p className="text-xs text-slate-500">
                    {[cliente.telefone, cliente.email, cliente.documento]
                      .filter(Boolean)
                      .join(" • ") || "Sem contato cadastrado"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => editar(cliente)}
                    className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => excluir(cliente)}
                    className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
