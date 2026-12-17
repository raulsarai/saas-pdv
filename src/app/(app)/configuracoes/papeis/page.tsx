"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { classeInput } from "@/app/lib/dominio";
import { MODULOS } from "@/app/lib/permissoes";

type Papel = {
  id: string;
  nome: string;
  descricao: string;
  base_role: string;
  is_system: boolean;
  membros: number;
  permissoes: { modulo: string; ver: boolean; editar: boolean }[];
};

type Membro = {
  membro_id: string;
  email: string;
  papel_base: string;
  custom_role_id: string | null;
  papel_nome: string | null;
};

const PRESETS: {
  chave: string;
  titulo: string;
  descricao: string;
  base: string;
  modulos: string[];
}[] = [
  {
    chave: "owner",
    titulo: "Dono",
    descricao: "Acesso total, inclusive segurança e financeiro",
    base: "owner",
    modulos: MODULOS.map((modulo) => modulo.chave),
  },
  {
    chave: "gerente",
    titulo: "Gerente",
    descricao: "Operação completa, sem segurança",
    base: "manager",
    modulos: [
      "dashboard","pdv","caixa","clientes","inativos","fidelidade","comissoes",
      "pedidos","agenda","servicos","profissionais","produtos","categorias",
      "insumos","fornecedores","compras","perdas","promocoes","relatorios",
      "reposicao","configuracoes","equipe","auditoria",
    ],
  },
  {
    chave: "operacao",
    titulo: "Operação",
    descricao: "PDV, caixa, clientes, agenda e fidelidade",
    base: "cashier",
    modulos: ["pdv","caixa","clientes","agenda","fidelidade"],
  },
];

const BASES = [
  { valor: "owner", rotulo: "Dono (acesso total no banco)" },
  { valor: "manager", rotulo: "Gerente" },
  { valor: "cashier", rotulo: "Operacional" },
];

function IconeLixeira() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12M10 11v5M14 11v5" />
    </svg>
  );
}

export default function PapeisPage() {
  const [papeis, setPapeis] = useState<Papel[]>([]);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [base, setBase] = useState("cashier");
  const [permissoes, setPermissoes] = useState<Record<string, { ver: boolean; editar: boolean }>>({});
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [trocando, setTrocando] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [excluirAlvo, setExcluirAlvo] = useState<Papel | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroExclusao, setErroExclusao] = useState("");

  const carregar = useCallback(async () => {
    const { data: lojas } = await supabaseBrowser.from("tenant_members").select("tenant_id").limit(1);
    const loja = lojas?.[0]?.tenant_id ?? "";
    setTenantId(loja);

    const { data, error } = await supabaseBrowser.rpc("list_custom_roles");

    if (error) {
      setErro(error.message);
      setCarregando(false);
      return;
    }

    setPapeis((data ?? []) as Papel[]);

    const { data: gente } = await supabaseBrowser.rpc("listar_membros");
    setMembros((gente ?? []) as Membro[]);
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const atual = useMemo(
    () => papeis.find((papel) => papel.id === selecionado) ?? null,
    [papeis, selecionado],
  );

  function abrir(papel: Papel) {
    if (salvando || excluindo) return;

    setSelecionado(papel.id);
    setNome(papel.nome);
    setDescricao(papel.descricao);
    setBase(papel.base_role);
    setErro("");
    setAviso("");

    const mapa: Record<string, { ver: boolean; editar: boolean }> = {};
    for (const item of papel.permissoes) {
      mapa[item.modulo] = { ver: item.ver, editar: item.editar };
    }
    setPermissoes(mapa);
  }

  function aplicarPreset(preset: (typeof PRESETS)[number]) {
    if (salvando) return;

    const mapa: Record<string, { ver: boolean; editar: boolean }> = {};
    for (const modulo of preset.modulos) {
      mapa[modulo] = { ver: true, editar: true };
    }

    setSelecionado(null);
    setNome(preset.titulo);
    setDescricao(preset.descricao);
    setBase(preset.base);
    setPermissoes(mapa);
    setErro("");
    setAviso("Modelo carregado. Ajuste o que precisar e salve.");
  }

  function novo() {
    if (salvando || excluindo) return;

    setSelecionado(null);
    setNome("");
    setDescricao("");
    setBase("cashier");
    setPermissoes({});
    setErro("");
    setAviso("");
  }

  function alternar(modulo: string, campo: "ver" | "editar", valor: boolean) {
    setPermissoes((anterior) => {
      const atualModulo = anterior[modulo] ?? { ver: false, editar: false };
      const proximo = { ...atualModulo, [campo]: valor };

      if (campo === "ver" && !valor) proximo.editar = false;
      if (campo === "editar" && valor) proximo.ver = true;

      return { ...anterior, [modulo]: proximo };
    });
  }

  async function salvar() {
    if (salvando) return;

    setErro("");
    setAviso("");

    if (!tenantId) {
      setErro("Loja não identificada.");
      return;
    }

    if (nome.trim().length < 2) {
      setErro("Informe um nome com pelo menos 2 letras.");
      return;
    }

    const lista = Object.entries(permissoes).map(([modulo, valor]) => ({ modulo, ...valor }));

    setSalvando(true);

    const { error } = await supabaseBrowser.rpc("save_custom_role", {
      p_tenant_id: tenantId,
      p_role_id: selecionado,
      p_nome: nome.trim(),
      p_descricao: descricao,
      p_base_role: base,
      p_permissoes: lista,
    });

    setSalvando(false);

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(`Papel "${nome.trim()}" salvo. O formulário está pronto para um novo papel.`);
    setSelecionado(null);
    setNome("");
    setDescricao("");
    setBase("cashier");
    setPermissoes({});
    await carregar();
  }

  function pedirExclusao(papel: Papel, evento?: React.MouseEvent) {
    evento?.stopPropagation();
    evento?.preventDefault();

    setErroExclusao("");
    setExcluirAlvo(papel);
  }

  async function confirmarExclusao() {
    if (!excluirAlvo || excluindo) return;

    setExcluindo(true);
    setErroExclusao("");

    const { error } = await supabaseBrowser.rpc("delete_custom_role", {
      p_tenant_id: tenantId,
      p_role_id: excluirAlvo.id,
    });

    setExcluindo(false);

    if (error) {
      setErroExclusao(error.message);
      return;
    }

    if (selecionado === excluirAlvo.id) {
      setSelecionado(null);
      setNome("");
      setPermissoes({});
    }

    setExcluirAlvo(null);
    setAviso("Papel excluído.");
    await carregar();
  }

  async function trocarPapel(membro: Membro, papelId: string) {
    setErro("");
    setTrocando(membro.membro_id);

    const { error } = await supabaseBrowser.rpc("set_member_role", {
      p_member_id: membro.membro_id,
      p_role_id: papelId || null,
    });

    setTrocando(null);

    if (error) {
      setErro(error.message);
      return;
    }

    setAviso(`Papel de ${membro.email} atualizado.`);
    await carregar();
  }

  const grupos = Array.from(new Set(MODULOS.map((modulo) => modulo.grupo)));

  const botaoSalvar = (compacto: boolean) => (
    <button
      type="button"
      onClick={salvar}
      disabled={salvando}
      className={`rounded-xl bg-purple-600 font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60 ${
        compacto ? "px-4 py-2 text-sm" : "px-5 py-3"
      }`}
    >
      {salvando ? (
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          Salvando...
        </span>
      ) : selecionado ? (
        "Salvar alterações"
      ) : (
        "Salvar papel"
      )}
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 text-slate-800">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Papéis e permissões</h1>
        <p className="text-sm text-slate-500">
          Crie cargos e escolha o que cada um enxerga e pode editar.
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-3">
          <button
            onClick={novo}
            disabled={salvando || excluindo}
            className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            Novo papel
          </button>

          <div className="space-y-2">
            {carregando ? (
              <p className="rounded-xl bg-white p-3 text-center text-sm text-slate-500">Carregando...</p>
            ) : (
              papeis.map((papel) => (
                <div
                  key={papel.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => abrir(papel)}
                  onKeyDown={(evento) => {
                    if (evento.key === "Enter" || evento.key === " ") abrir(papel);
                  }}
                  className={`group flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                    selecionado === papel.id
                      ? "border-purple-400 bg-purple-50"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  } ${salvando || excluindo ? "opacity-60" : ""}`}
                >
                  <div className="min-w-0">
                    <span className="block truncate font-semibold text-slate-800">{papel.nome}</span>
                    <p className="mt-1 text-xs text-slate-500">{papel.membros} membro(s)</p>
                  </div>

                  {papel.is_system ? (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      padrão
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(evento) => pedirExclusao(papel, evento)}
                      disabled={salvando || excluindo}
                      title={`Excluir ${papel.nome}`}
                      aria-label={`Excluir ${papel.nome}`}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      <IconeLixeira />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  {selecionado ? "Editando papel" : "Novo papel"}
                </h2>
                <p className="text-xs text-slate-400">
                  {selecionado ? atual?.descricao || "Defina nome, base e permissões" : "Comece pelo nome"}
                </p>
              </div>
              {botaoSalvar(true)}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label className="block text-sm font-medium text-slate-700">Nome do papel</label>
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  disabled={salvando}
                  placeholder="Ex.: Recepção"
                  className={`${classeInput} block w-full`}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="block text-sm font-medium text-slate-700">Classificação do papel</label>
                <select
                  value={base}
                  onChange={(e) => setBase(e.target.value)}
                  disabled={salvando}
                  className={`${classeInput} block w-full`}
                >
                  {BASES.map((opcao) => (
                    <option key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="block text-sm font-medium text-slate-700">Descrição</label>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                disabled={salvando}
                placeholder="Para que serve este papel"
                className={`${classeInput} block w-full`}
              />
            </div>

            {!selecionado ? (
              <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Começar de um modelo
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.chave}
                      type="button"
                      onClick={() => aplicarPreset(preset)}
                      disabled={salvando}
                      className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-purple-300 hover:bg-purple-50 disabled:opacity-60"
                    >
                      <span className="block text-sm font-semibold text-slate-800">{preset.titulo}</span>
                      <span className="mt-1 block text-xs text-slate-500">{preset.descricao}</span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">
                  O modelo apenas preenche a matriz. Nada é salvo até você clicar em salvar.
                </p>
              </div>
            ) : null}

            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              Estas permissões controlam o que a pessoa vê no menu e nas telas. O poder real no banco
              vem do papel base de cada pessoa, definido em Equipe. Somente o dono cria papéis com
              classificação Proprietário, e ninguém concede um acesso que não possui.
            </p>
          </div>

          <div className={`space-y-5 rounded-2xl bg-white p-5 shadow-sm ${salvando ? "opacity-60" : ""}`}>
            {grupos.map((grupo) => (
              <div key={grupo} className="space-y-2">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{grupo}</h2>
                <div className="grid gap-1">
                  {MODULOS.filter((modulo) => modulo.grupo === grupo).map((modulo) => {
                    const valor = permissoes[modulo.chave] ?? { ver: false, editar: false };

                    return (
                      <div key={modulo.chave} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50">
                        <span className="text-sm text-slate-700">{modulo.nome}</span>
                        <div className="flex gap-4 text-xs text-slate-600">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={valor.ver}
                              disabled={salvando}
                              onChange={(e) => alternar(modulo.chave, "ver", e.target.checked)}
                            />
                            ver
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={valor.editar}
                              disabled={salvando}
                              onChange={(e) => alternar(modulo.chave, "editar", e.target.checked)}
                            />
                            editar
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {botaoSalvar(false)}
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Membros</h2>
            <div className="mt-3 space-y-2">
              {membros.map((membro) => (
                <div
                  key={membro.membro_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{membro.email}</p>
                    <p className="text-xs text-slate-500">base: {membro.papel_base}</p>
                  </div>
                  <select
                    value={membro.custom_role_id ?? ""}
                    disabled={trocando === membro.membro_id}
                    onChange={(e) => trocarPapel(membro, e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-60"
                  >
                    <option value="">Sem papel personalizado</option>
                    {papeis.map((papel) => (
                      <option key={papel.id} value={papel.id}>{papel.nome}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {excluirAlvo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold text-slate-900">Excluir papel</h2>
              <p className="text-sm text-slate-600">
                Você está prestes a excluir <strong>{excluirAlvo.nome}</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Esta ação não é reversível. As permissões configuradas neste papel serão perdidas.
            </div>

            {excluirAlvo.membros > 0 ? (
              <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                Este papel está em uso por {excluirAlvo.membros} membro(s). Troque o papel deles antes de excluir.
              </div>
            ) : null}

            {erroExclusao ? (
              <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erroExclusao}</p>
            ) : null}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExcluirAlvo(null)}
                disabled={excluindo}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExclusao}
                disabled={excluindo}
                className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {excluindo ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Excluindo...
                  </span>
                ) : (
                  "Excluir definitivamente"
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
