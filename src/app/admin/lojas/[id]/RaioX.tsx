"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";

type Dados = {
  papel: "admin" | "suporte";
  loja: {
    id: string;
    nome: string;
    slug: string;
    razao_social: string | null;
    documento: string | null;
    telefone: string | null;
    email: string | null;
    cidade: string | null;
    estado: string | null;
    criada_em: string;
    tipo_negocio: string | null;
    segmento: string | null;
    responsavel: string | null;
    email_dono: string | null;
    email_verificado: boolean;
    telefone_verificado: boolean;
    origem: string | null;
    origem_detalhe: string | null;
    inativa_em: string | null;
    motivo_inativacao: string | null;
  };
  assinatura: {
    plano: string;
    plano_pendente: string | null;
    status: "trialing" | "active" | "past_due" | "canceled" | "exempt";
    ciclo: string;
    forma_pagamento: string | null;
    trial_fim: string | null;
    periodo_fim: string | null;
    cancelamento_agendado: boolean;
    primeiro_pagamento: string | null;
    atraso_desde: string | null;
    valor_lista_mensal: number | null;
    desconto_mensal: number | null;
    fidelidade_ate: string | null;
    cancelada_em: string | null;
    motivo_cancelamento: string | null;
    observacao: string | null;
  } | null;
  plano_efetivo: string;
  equipe: { email: string; papel: string; entrou_em: string; ultimo_login: string | null }[];
  uso: {
    produtos: number;
    produtos_ativos: number;
    imagens_em_uso: number;
    arquivos_armazenados: number;
    bytes_armazenados: number;
    clientes: number;
    operadores: number;
    caixas_abertos: number;
    vendas_total: number;
    vendas_30d: number;
    faturamento_30d: number;
    vendas_canceladas: number;
  };
  engajamento: {
    ultimo_login: string | null;
    ultima_venda: string | null;
    modulos: { modulo: string; total: number; ultimos_30d: number; ultimo_uso: string | null }[];
  };
  marcos: Record<string, boolean>;
  faturas: {
    id: string;
    tipo: string;
    status: string;
    forma: string | null;
    valor: number;
    vencimento: string | null;
    pago_em: string | null;
    link: string | null;
  }[];
  acoes: { acao: string; quando: string; admin: string | null; detalhes: Record<string, unknown> }[];
  notas: { id: string; autor: string | null; texto: string; criada_em: string }[];
  flags: { chave: string; nome: string; descricao: string | null; ativa: boolean }[];
  limites: { produtos: number | null; clientes: number | null; fotosPorProduto: number; operadores: number | null };
};

const nomePlano: Record<string, string> = { essencial: "Essencial", pro: "Pro", scale: "Scale" };

const statusRotulo: Record<string, { texto: string; classe: string }> = {
  trialing: { texto: "Em teste", classe: "bg-amber-100 text-amber-800" },
  active: { texto: "Ativa", classe: "bg-emerald-100 text-emerald-800" },
  past_due: { texto: "Atrasada", classe: "bg-rose-100 text-rose-800" },
  canceled: { texto: "Cancelada", classe: "bg-slate-200 text-slate-700" },
  exempt: { texto: "Isenta", classe: "bg-sky-100 text-sky-800" },
};

const statusFatura: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmada",
  received: "Paga",
  overdue: "Vencida",
  refunded: "Estornada",
  canceled: "Cancelada",
};

const rotuloMarco: Record<string, string> = {
  loja_cadastrada: "Cadastrou a loja",
  primeiro_produto: "Cadastrou o primeiro produto",
  primeiro_cliente: "Cadastrou o primeiro cliente",
  caixa_aberto: "Abriu o caixa",
  primeira_venda: "Fez a primeira venda",
  catalogo_ativo: "Ativou o catálogo online",
  equipe_convidada: "Convidou a equipe",
};

const rotuloAcao: Record<string, string> = {
  estender_trial: "Estendeu o teste",
  isentar: "Isentou de cobrança",
  inativar_loja: "Inativou a loja",
  reativar_loja: "Reativou a loja",
  zerar_dados: "Zerou os dados",
};

const brl = (valor: number | null | undefined) =>
  Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataBr = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

const dataHoraBr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

function haQuanto(iso: string | null | undefined) {
  if (!iso) return "nunca";

  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";

  return "há " + dias + " dias";
}

function tamanho(bytes: number) {
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";

  return (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
}

function linkWhatsapp(telefone: string | null) {
  const digitos = (telefone ?? "").replace(/\D/g, "");

  if (digitos.length < 10) return null;

  return "https://wa.me/" + (digitos.startsWith("55") && digitos.length > 11 ? digitos : "55" + digitos);
}

function Barra({ rotulo, usado, limite }: { rotulo: string; usado: number; limite: number | null }) {
  const pct = limite ? Math.min(100, Math.round((usado / limite) * 100)) : 0;
  const cor = !limite ? "bg-purple-500" : pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-purple-500";

  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold text-slate-700">{rotulo}</span>
        <span className="text-slate-500">
          {usado} de {limite ?? "ilimitado"}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className={"h-2 rounded-full " + cor} style={{ width: (limite ? pct : 8) + "%" }} />
      </div>
    </div>
  );
}

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-3xl bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold text-slate-900">{titulo}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 py-1.5 text-sm last:border-0">
      <span className="text-xs text-slate-500">{rotulo}</span>
      <span className="min-w-0 truncate text-right font-medium text-slate-900">{valor ?? "—"}</span>
    </div>
  );
}

export default function RaioX({ tenantId }: { tenantId: string }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [nota, setNota] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroNota, setErroNota] = useState("");
  const [suporteAberto, setSuporteAberto] = useState(false);
  const [motivoSuporte, setMotivoSuporte] = useState("");
  const [erroSuporte, setErroSuporte] = useState("");
  const [iniciando, setIniciando] = useState(false);
  const [flagOcupada, setFlagOcupada] = useState<string | null>(null);
  const [erroFlag, setErroFlag] = useState("");

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/admin/lojas/" + tenantId, { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => null) : null;

    if (!resposta || !resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar a loja.");
      setCarregando(false);
      return;
    }

    setDados(corpo as Dados);
    setErro("");
    setCarregando(false);
  }, [tenantId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function salvarNota() {
    setErroNota("");
    setSalvando(true);

    try {
      const resposta = await fetch("/api/v1/admin/lojas/" + tenantId + "/notas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: nota }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível salvar a nota.");

      setNota("");
      await carregar();
    } catch (falha) {
      setErroNota(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function iniciarSuporte() {
    setErroSuporte("");
    setIniciando(true);

    try {
      const resposta = await fetch("/api/v1/admin/suporte/iniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, motivo: motivoSuporte }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível iniciar.");

      const ate = new Date(corpo.ate as string);
      const valor = encodeURIComponent(ate.toISOString() + "|" + (corpo.loja ?? ""));

      document.cookie = "suporte=" + valor + "; path=/; expires=" + ate.toUTCString() + "; SameSite=Lax";
      window.location.assign("/dashboard");
    } catch (falha) {
      setErroSuporte(falha instanceof Error ? falha.message : "Falha ao iniciar.");
      setIniciando(false);
    }
  }

  async function alternarFlag(chave: string, ativa: boolean) {
    setErroFlag("");
    setFlagOcupada(chave);

    try {
      const resposta = await fetch("/api/v1/admin/lojas/" + tenantId + "/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chave, ativa }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível alterar.");

      await carregar();
    } catch (falha) {
      setErroFlag(falha instanceof Error ? falha.message : "Falha ao alterar.");
    } finally {
      setFlagOcupada(null);
    }
  }

  if (carregando) {
    return <main className="min-h-screen bg-slate-100 p-8 text-sm text-slate-500">Carregando loja...</main>;
  }

  if (erro || !dados) {
    return (
      <main className="min-h-screen bg-slate-100 p-8">
        <p className="rounded-2xl bg-rose-50 px-5 py-4 text-sm font-medium text-rose-700">{erro || "Loja indisponível."}</p>
        <Link href="/admin" className="mt-4 inline-block text-sm font-semibold text-purple-700">
          Voltar ao painel
        </Link>
      </main>
    );
  }

  const { loja, assinatura, uso, limites, engajamento } = dados;
  const selo = assinatura ? statusRotulo[assinatura.status] : null;
  const whatsapp = linkWhatsapp(loja.telefone);
  const marcos = Object.entries(dados.marcos);
  const feitos = marcos.filter(([, ok]) => ok).length;
  const proximoPasso = marcos.find(([, ok]) => !ok);

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-4 text-white shadow-md">
          <Link href="/admin" className="text-xs font-semibold text-white/80 hover:text-white">
            ← Painel
          </Link>
          <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">{loja.nome}</h1>
              <p className="text-xs text-white/80">
                /{loja.slug} · cliente desde {dataBr(loja.criada_em)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selo ? (
                <span className={"rounded-full px-3 py-1 text-xs font-semibold " + selo.classe}>{selo.texto}</span>
              ) : null}
              {loja.inativa_em ? (
                <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">Inativa</span>
              ) : null}
              {whatsapp ? (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  WhatsApp
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setMotivoSuporte("");
                  setErroSuporte("");
                  setSuporteAberto(true);
                }}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50"
              >
                Entrar como cliente
              </button>
              {dados.papel === "admin" ? (
                <a
                  href={"/api/v1/admin/lojas/" + tenantId + "/exportar"}
                  className="rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                >
                  Exportar dados
                </a>
              ) : null}
            </div>
          </div>
        </header>

        {loja.inativa_em ? (
          <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            Inativa desde {dataBr(loja.inativa_em)}
            {loja.motivo_inativacao ? " · " + loja.motivo_inativacao : ""}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { t: "Último login", v: haQuanto(engajamento.ultimo_login), d: dataHoraBr(engajamento.ultimo_login) },
            { t: "Última venda", v: haQuanto(engajamento.ultima_venda), d: dataHoraBr(engajamento.ultima_venda) },
            { t: "Vendas em 30 dias", v: String(uso.vendas_30d), d: brl(uso.faturamento_30d) },
            { t: "Caixas abertos", v: String(uso.caixas_abertos), d: uso.vendas_canceladas + " vendas canceladas" },
          ].map((c) => (
            <div key={c.t} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">{c.t}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{c.v}</p>
              <p className="mt-1 text-[11px] text-slate-500">{c.d}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Cartao titulo="Cadastro">
            <Linha rotulo="Responsável" valor={loja.responsavel} />
            <Linha rotulo="E-mail do dono" valor={loja.email_dono} />
            <Linha rotulo="E-mail da loja" valor={loja.email} />
            <Linha rotulo="Telefone" valor={loja.telefone} />
            <Linha rotulo="Razão social" valor={loja.razao_social} />
            <Linha rotulo="Documento" valor={loja.documento} />
            <Linha rotulo="Cidade" valor={[loja.cidade, loja.estado].filter(Boolean).join(" / ")} />
            <Linha rotulo="Segmento" valor={[loja.tipo_negocio, loja.segmento].filter(Boolean).join(" · ")} />
            <Linha rotulo="Como conheceu" valor={[loja.origem, loja.origem_detalhe].filter(Boolean).join(" · ")} />
            <Linha
              rotulo="Verificações"
              valor={
                (loja.email_verificado ? "e-mail ok" : "e-mail não verificado") +
                " · " +
                (loja.telefone_verificado ? "telefone ok" : "telefone não verificado")
              }
            />
          </Cartao>

          <Cartao titulo="Assinatura">
            {assinatura ? (
              <>
                <Linha rotulo="Plano contratado" valor={nomePlano[assinatura.plano] ?? assinatura.plano} />
                <Linha rotulo="Plano em vigor agora" valor={nomePlano[dados.plano_efetivo] ?? dados.plano_efetivo} />
                {assinatura.plano_pendente ? (
                  <Linha rotulo="Plano escolhido" valor={nomePlano[assinatura.plano_pendente] ?? assinatura.plano_pendente} />
                ) : null}
                <Linha
                  rotulo="Cobrança"
                  valor={
                    (assinatura.ciclo === "YEARLY" ? "Anual" : "Mensal") +
                    (assinatura.forma_pagamento
                      ? " · " + (assinatura.forma_pagamento === "CREDIT_CARD" ? "cartão" : "Pix")
                      : "")
                  }
                />
                <Linha rotulo="Fim do teste" valor={dataBr(assinatura.trial_fim)} />
                <Linha rotulo="Período pago até" valor={dataBr(assinatura.periodo_fim)} />
                <Linha rotulo="Primeiro pagamento" valor={dataBr(assinatura.primeiro_pagamento)} />
                <Linha
                  rotulo="Valor mensal"
                  valor={
                    assinatura.valor_lista_mensal
                      ? brl(assinatura.valor_lista_mensal - (assinatura.desconto_mensal ?? 0))
                      : "—"
                  }
                />
                <Linha rotulo="Fidelidade até" valor={dataBr(assinatura.fidelidade_ate)} />
                {assinatura.atraso_desde ? <Linha rotulo="Em atraso desde" valor={dataBr(assinatura.atraso_desde)} /> : null}
                {assinatura.cancelamento_agendado ? (
                  <Linha rotulo="Cancelamento" valor={"pedido; sai em " + dataBr(assinatura.periodo_fim)} />
                ) : null}
                {assinatura.motivo_cancelamento ? (
                  <Linha rotulo="Motivo" valor={assinatura.motivo_cancelamento} />
                ) : null}
              </>
            ) : (
              <p className="text-sm text-slate-500">Loja sem assinatura registrada.</p>
            )}
          </Cartao>
        </div>

        <Cartao titulo="Uso e limites do plano">
          <div className="grid gap-4 sm:grid-cols-2">
            <Barra rotulo="Produtos" usado={uso.produtos} limite={limites.produtos} />
            <Barra rotulo="Clientes" usado={uso.clientes} limite={limites.clientes} />
            <Barra rotulo="Operadores (além do dono)" usado={uso.operadores} limite={limites.operadores} />
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-700">Imagens</p>
              <p className="mt-1">
                {uso.imagens_em_uso} em produtos · limite de {limites.fotosPorProduto} por produto
              </p>
              <p className="mt-1">
                {uso.arquivos_armazenados} arquivos guardados ({tamanho(uso.bytes_armazenados)})
              </p>
            </div>
          </div>
        </Cartao>

        {dados.flags.length > 0 ? (
          <Cartao titulo="Recursos em teste (flags)">
            {erroFlag ? <p className="mb-2 text-xs font-medium text-rose-700">{erroFlag}</p> : null}
            <ul className="space-y-2">
              {dados.flags.map((flag) => (
                <li key={flag.chave} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{flag.nome}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      <span className="font-mono">{flag.chave}</span>
                      {flag.descricao ? " · " + flag.descricao : ""}
                    </p>
                  </div>
                  {dados.papel === "admin" ? (
                    <button
                      type="button"
                      onClick={() => alternarFlag(flag.chave, !flag.ativa)}
                      disabled={flagOcupada === flag.chave}
                      className={
                        "rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50 " +
                        (flag.ativa ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")
                      }
                    >
                      {flag.ativa ? "Ligada" : "Desligada"}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">{flag.ativa ? "Ligada" : "Desligada"}</span>
                  )}
                </li>
              ))}
            </ul>
          </Cartao>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-2">
          <Cartao titulo={"Primeiros passos · " + feitos + " de " + marcos.length}>
            <ul className="space-y-1.5 text-sm">
              {marcos.map(([chave, ok]) => (
                <li key={chave} className={ok ? "text-slate-700" : "text-slate-400"}>
                  <span className={"mr-2 font-bold " + (ok ? "text-emerald-600" : "text-slate-300")}>{ok ? "✓" : "○"}</span>
                  {rotuloMarco[chave] ?? chave}
                </li>
              ))}
            </ul>
            {proximoPasso ? (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Travou em: {rotuloMarco[proximoPasso[0]] ?? proximoPasso[0]}.
              </p>
            ) : (
              <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Todos os passos concluídos.</p>
            )}
          </Cartao>

          <Cartao titulo="Uso por módulo">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-1.5 pr-2">Módulo</th>
                  <th className="py-1.5 pr-2 text-right">Total</th>
                  <th className="py-1.5 pr-2 text-right">30 dias</th>
                  <th className="py-1.5">Último uso</th>
                </tr>
              </thead>
              <tbody>
                {engajamento.modulos.map((m) => (
                  <tr key={m.modulo} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 pr-2 text-slate-700">{m.modulo}</td>
                    <td className="py-1.5 pr-2 text-right text-slate-900">{m.total}</td>
                    <td className="py-1.5 pr-2 text-right font-semibold text-slate-900">{m.ultimos_30d}</td>
                    <td className="py-1.5 text-xs text-slate-500">{haQuanto(m.ultimo_uso)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Cartao>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Cartao titulo={"Equipe · " + dados.equipe.length}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-1.5 pr-2">E-mail</th>
                    <th className="py-1.5 pr-2">Papel</th>
                    <th className="py-1.5">Último login</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.equipe.map((pessoa) => (
                    <tr key={pessoa.email} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5 pr-2 text-xs text-slate-700">{pessoa.email}</td>
                      <td className="py-1.5 pr-2 text-xs text-slate-600">
                        {pessoa.papel === "owner" ? "Dono" : pessoa.papel === "manager" ? "Gerente" : "Caixa"}
                      </td>
                      <td className="py-1.5 text-xs text-slate-500">{haQuanto(pessoa.ultimo_login)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Cartao>

          <Cartao titulo="Faturas">
            {dados.faturas.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma fatura ainda.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-1.5 pr-2">Vencimento</th>
                      <th className="py-1.5 pr-2">Status</th>
                      <th className="py-1.5 pr-2 text-right">Valor</th>
                      <th className="py-1.5">Pago em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.faturas.map((fatura) => (
                      <tr key={fatura.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-1.5 pr-2 text-xs text-slate-700">
                          {fatura.link ? (
                            <a href={fatura.link} target="_blank" rel="noreferrer" className="text-purple-700 underline">
                              {dataBr(fatura.vencimento)}
                            </a>
                          ) : (
                            dataBr(fatura.vencimento)
                          )}
                          {fatura.tipo === "cancellation_fee" ? " · taxa" : ""}
                        </td>
                        <td className={"py-1.5 pr-2 text-xs font-semibold " + (fatura.status === "overdue" ? "text-rose-700" : "text-slate-700")}>
                          {statusFatura[fatura.status] ?? fatura.status}
                        </td>
                        <td className="py-1.5 pr-2 text-right text-slate-900">{brl(fatura.valor)}</td>
                        <td className="py-1.5 text-xs text-slate-500">{dataBr(fatura.pago_em)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Cartao titulo="Notas internas">
            <textarea
              value={nota}
              onChange={(evento) => setNota(evento.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Ex.: ligou pedindo ajuda com o caixa; combinado retorno na segunda."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
            {erroNota ? <p className="mt-1 text-xs font-medium text-rose-700">{erroNota}</p> : null}
            <button
              type="button"
              onClick={salvarNota}
              disabled={salvando || nota.trim().length === 0}
              className="mt-2 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
            >
              {salvando ? "Salvando..." : "Adicionar nota"}
            </button>

            <ul className="mt-4 space-y-3">
              {dados.notas.map((n) => (
                <li key={n.id} className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="whitespace-pre-wrap text-sm text-slate-800">{n.texto}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {n.autor ?? "—"} · {dataHoraBr(n.criada_em)}
                  </p>
                </li>
              ))}
              {dados.notas.length === 0 ? <li className="text-sm text-slate-500">Nenhuma nota.</li> : null}
            </ul>
          </Cartao>

          <Cartao titulo="Ações da plataforma">
            {dados.acoes.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma ação registrada nesta loja.</p>
            ) : (
              <ul className="space-y-2">
                {dados.acoes.map((acao, indice) => (
                  <li key={indice} className="border-b border-slate-100 pb-2 text-sm last:border-0">
                    <p className="font-medium text-slate-800">{rotuloAcao[acao.acao] ?? acao.acao}</p>
                    <p className="text-[11px] text-slate-500">
                      {acao.admin ?? "—"} · {dataHoraBr(acao.quando)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>

      {suporteAberto ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Entrar como {loja.nome}</h2>
            <p className="mt-2 text-sm text-slate-600">
              Você verá o sistema como o dono vê, somente para leitura, por 30 minutos. Nada pode ser alterado. O acesso
              e o motivo ficam registrados.
            </p>

            <label className="mt-4 block text-xs font-semibold text-slate-700">
              Motivo do acesso (obrigatório)
              <textarea
                value={motivoSuporte}
                onChange={(evento) => setMotivoSuporte(evento.target.value)}
                rows={3}
                maxLength={300}
                placeholder="Ex.: cliente relatou erro ao fechar o caixa"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>

            {erroSuporte ? <p className="mt-2 text-xs font-medium text-rose-700">{erroSuporte}</p> : null}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setSuporteAberto(false)}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={iniciarSuporte}
                disabled={iniciando || motivoSuporte.trim().length < 10}
                className="flex-1 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
              >
                {iniciando ? "Entrando..." : "Entrar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
