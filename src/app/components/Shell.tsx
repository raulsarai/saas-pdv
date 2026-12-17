"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { classeInput } from "../lib/dominio";
import { Miniatura, CupomVisual } from "./ui";
import ImpressaoCupom from "./ImpressaoCupom";
import { useDados } from "../dados/DadosProvider";
import GuardaRota from "./GuardaRota";
import { usePermissoes } from "../lib/usePermissoes";
import { usePlano } from "../lib/usePlano";
import FaixaTeste from "./FaixaTeste";
import BotaoUpgrade from "./BotaoUpgrade";
import EtiquetaPlano from "./EtiquetaPlano";
import { rotuloBloqueio, type Recurso } from "../lib/planos";

const grupos = [
  {
    nome: "Vendas",
    itens: [
      { href: "/pdv", label: "PDV" },
      { href: "/caixa", label: "Caixa" },
      { href: "/clientes", label: "Clientes" },
      { href: "/clientes/inativos", label: "Clientes inativos" },
      { href: "/fidelidade", label: "Fidelidade" },
      { href: "/comissoes", label: "Comissões" },
      { href: "/pedidos-catalogo", label: "Pedidos do catálogo" },
    ],
  },
  {
    nome: "Agenda",
    itens: [
      { href: "/agenda/servicos", label: "Serviços" },
      { href: "/agenda/profissionais", label: "Profissionais" },
      { href: "/agenda/configuracoes", label: "Configurações da agenda" },
    ],
  },
  {
    nome: "Cadastros",
    itens: [
      { href: "/produtos", label: "Produtos" },
      { href: "/categorias", label: "Categorias" },
      { href: "/insumos", label: "Insumos" },
      { href: "/fornecedores", label: "Fornecedores" },
      { href: "/compras", label: "Compras" },
      { href: "/perdas", label: "Baixa de perdas" },
      { href: "/promocoes", label: "Promoções" },
    ],
  },
  {
    nome: "Administração",
    itens: [
      { href: "/configuracoes", label: "Configurações" },
      { href: "/configuracoes/equipe", label: "Equipe" },
      { href: "/configuracoes/papeis", label: "Papéis" },
      { href: "/configuracoes/auditoria", label: "Auditoria" },
      { href: "/configuracoes/seguranca", label: "Segurança" },
      { href: "/configuracoes/whatsapp", label: "WhatsApp" },
      { href: "/configuracoes/catalogo", label: "Catálogo online" },
      { href: "/reposicao", label: "Reposição" },
      { href: "/configuracoes/pagamentos", label: "Pagamentos" },
      { href: "/configuracoes/assinatura", label: "Assinatura" },
    ],
  },
];

const todosHrefs = grupos.flatMap((grupo) =>
  grupo.itens.map((item) => item.href),
);

const RECURSO_DA_ROTA: Record<string, Recurso> = {
  "/clientes/inativos": "cli.inativos",
  "/fidelidade": "cli.fidelidade",
  "/comissoes": "comissoes.modulo",
  "/pedidos-catalogo": "catalogo.pedidos",
  "/agenda/servicos": "agenda.modulo",
  "/agenda/profissionais": "agenda.modulo",
  "/agenda/configuracoes": "agenda.modulo",
  "/insumos": "estoque.insumos",
  "/fornecedores": "estoque.fornecedores",
  "/compras": "estoque.compras",
  "/perdas": "estoque.perdas",
  "/promocoes": "estoque.promocoes",
  "/reposicao": "estoque.reposicao",
  "/configuracoes/papeis": "equipe.papeis",
  "/configuracoes/auditoria": "equipe.auditoria",
  "/configuracoes/whatsapp": "integ.whatsapp",
  "/configuracoes/pagamentos": "integ.pagamentos",
};

function itemAtivo(pathname: string, href: string) {
  const corresponde = (alvo: string) =>
    pathname === alvo || pathname.startsWith(alvo + "/");

  if (!corresponde(href)) return false;

  return !todosHrefs.some(
    (outro) => outro.length > href.length && corresponde(outro),
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const {
    config,
    modoCaixa,
    confirmandoSaida,
    setConfirmandoSaida,
    senhaSaida,
    setSenhaSaida,
    erroSaida,
    verificandoSenha,
    erroArmazenamento,
    cupomAberto,
    copiandoImagem,
    avisoCupom,
    estiloTema,
    pedirTelaCheia,
    abrirSaidaModoCaixa,
    confirmarSaidaModoCaixa,
    fecharCupom,
    copiarImagemCupom,
  } = useDados();

  const pathname = usePathname();
  const router = useRouter();
  const { podeRota } = usePermissoes();
  const { permite, carregando: carregandoPlano } = usePlano();
  const [menuAberto, setMenuAberto] = useState<string | null>(null);
  const menuRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (modoCaixa && pathname !== "/pdv") router.replace("/pdv");
  }, [modoCaixa, pathname, router]);

  useEffect(() => {
    setMenuAberto(null);
  }, [pathname]);

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      if (!menuRef.current?.contains(evento.target as Node)) {
        setMenuAberto(null);
      }
    }

    document.addEventListener("mousedown", aoClicarFora);

    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  return (
    <main
      style={estiloTema}
      className={`bg-slate-100 ${
        modoCaixa
          ? "fixed inset-0 z-30 overflow-y-auto p-4"
          : "min-h-screen p-4 md:p-6"
      }`}
    >
      <div
        className={`mx-auto space-y-5 ${modoCaixa ? "max-w-none" : "max-w-6xl"}`}
      >
        {modoCaixa ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-3">
              <Miniatura
                src={config.empresa.logo}
                nome={config.empresa.nome || "L"}
                className="h-10 w-10 rounded-xl"
              />
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">
                  {config.empresa.nome || "Frente de caixa"}
                </p>
                <p className="text-xs text-slate-500">
                  Modo caixa • somente PDV
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={pedirTelaCheia}
                className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              >
                Tela cheia do navegador
              </button>
              <button
                onClick={abrirSaidaModoCaixa}
                className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
              >
                Sair do modo caixa
              </button>
            </div>
          </div>
        ) : null}

        {!modoCaixa ? (
          <header
            className={`relative z-20 rounded-2xl text-white shadow-md ${
              config.aparencia.cabecalhoGradiente
                ? "bg-gradient-to-r from-fuchsia-600 to-purple-600"
                : "bg-purple-600"
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
              <Link
                href="/dashboard"
                title={config.empresa.slogan || config.empresa.nome}
                className="flex min-w-0 items-center gap-3"
              >
                <Miniatura
                  src={config.empresa.logo}
                  nome={config.empresa.nome || "L"}
                  className="h-9 w-9 rounded-xl"
                />
                <div className="min-w-0">
                  <span className="block truncate text-base font-bold leading-tight md:text-lg">
                    {config.empresa.nome || "Minha empresa"}
                  </span>
                  {config.empresa.slogan ? (
                    <span className="block truncate text-xs leading-tight text-white/80">
                      {config.empresa.slogan}
                    </span>
                  ) : null}
                </div>
              </Link>

              <nav
                ref={menuRef}
                className="flex flex-1 flex-wrap items-center justify-end gap-1"
              >
                <Link
                  href="/dashboard"
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/dashboard")
                      ? "bg-white text-purple-700"
                      : "text-white/90 hover:bg-white/15"
                  }`}
                >
                  Dashboard
                </Link>

                <Link
                  href="/relatorios"
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    pathname.startsWith("/relatorios")
                      ? "bg-white text-purple-700"
                      : "text-white/90 hover:bg-white/15"
                  }`}
                >
                  Relatórios
                </Link>

                {grupos.map((grupo) => {
                  const itens = grupo.itens.filter((item) => podeRota(item.href));

                  if (itens.length === 0) return null;
                  const aberto = menuAberto === grupo.nome;
                  const ativoNoGrupo = itens.some((item) =>
                    itemAtivo(pathname, item.href),
                  );

                  return (
                    <div key={grupo.nome} className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setMenuAberto(aberto ? null : grupo.nome)
                        }
                        aria-expanded={aberto}
                        className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                          ativoNoGrupo || aberto
                            ? "bg-white text-purple-700"
                            : "text-white/90 hover:bg-white/15"
                        }`}
                      >
                        {grupo.nome} ▾
                      </button>

                      {aberto ? (
                        <div className="absolute right-0 top-full z-30 mt-2 w-48 overflow-hidden rounded-2xl bg-white py-1 shadow-xl">
                          {itens.map((item) => {
                            const recurso = RECURSO_DA_ROTA[item.href];
                            const bloqueado =
                              Boolean(recurso) && !carregandoPlano && !permite(recurso);

                            if (bloqueado) {
                              return (
                                <span
                                  key={item.href}
                                  role="link"
                                  aria-disabled="true"
                                  title={rotuloBloqueio(recurso)}
                                  className="flex cursor-not-allowed items-center justify-between gap-2 px-4 py-2 text-sm font-semibold text-slate-400"
                                >
                                  {item.label}
                                  <EtiquetaPlano recurso={recurso} />
                                </span>
                              );
                            }

                            return (
                              <Link
                              key={item.href}
                              href={item.href}
                              className={`block px-4 py-2 text-sm font-semibold ${
                                itemAtivo(pathname, item.href)
                                  ? "bg-purple-50 text-purple-700"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              {item.label}
                            </Link>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              <BotaoUpgrade />
              </nav>
            </div>
          </header>
        ) : null}

        {!modoCaixa ? <FaixaTeste /> : null}

        {erroArmazenamento ? (
          <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {erroArmazenamento}
          </p>
        ) : null}

        <GuardaRota>{children}</GuardaRota>
      </div>

      {cupomAberto ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-slate-100 p-5 shadow-2xl">
            <div className="max-h-[65vh] overflow-auto rounded-2xl border border-slate-300 bg-white py-2">
              <CupomVisual cupom={cupomAberto} config={config} />
            </div>

            {permite("pdv.impressao_termica") ? (
              <ImpressaoCupom cupom={cupomAberto} config={config} />
            ) : (
              <p className="mt-3 text-center text-xs text-slate-500">
                Impressão térmica disponível no plano Pro
              </p>
            )}

            {avisoCupom ? (
              <p
                className={`mt-3 rounded-xl px-4 py-2 text-center text-xs font-medium ${
                  avisoCupom.erro
                    ? "bg-rose-50 text-rose-700"
                    : "bg-emerald-50 text-emerald-800"
                }`}
              >
                {avisoCupom.texto}
              </p>
            ) : null}

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                onClick={copiarImagemCupom}
                disabled={copiandoImagem}
                className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {copiandoImagem ? "Copiando..." : "Copiar para WhatsApp"}
              </button>
              <button
                onClick={fecharCupom}
                className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>

            <p className="mt-3 text-center text-xs text-slate-500">
              Depois de copiar, abra a conversa no WhatsApp Web e cole com
              Ctrl+V.
            </p>
          </div>
        </div>
      ) : null}
      {confirmandoSaida ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={confirmarSaidaModoCaixa}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Sair do modo caixa
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Digite a senha do usuário logado para liberar as demais áreas do
              sistema.
            </p>

            <input
              type="password"
              autoFocus
              autoComplete="current-password"
              value={senhaSaida}
              onChange={(evento) => setSenhaSaida(evento.target.value)}
              placeholder="Senha"
              className={`${classeInput} mt-4 w-full`}
            />

            {erroSaida ? (
              <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
                {erroSaida}
              </p>
            ) : null}

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={verificandoSenha || !senhaSaida}
                className="flex-1 rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {verificandoSenha ? "Verificando..." : "Confirmar"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoSaida(false)}
                className="rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </main>
  );
}
