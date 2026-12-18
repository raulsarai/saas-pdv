"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Linha = {
  tenant_id: string;
  loja: string;
  slug: string;
  email_dono: string | null;
  telefone: string | null;
  situacao: "teste_acabando" | "teste_expirado" | "pagamento_atrasado" | "cancelada";
  plano: string;
  estagio: "ok" | "aviso" | "restrito" | "bloqueado";
  dias_atraso: number;
  valor_vencido: number;
  faturas_vencidas: number;
  link_fatura: string | null;
  trial_fim: string | null;
  ultimo_lembrete: string | null;
};

const situacaoRotulo: Record<Linha["situacao"], string> = {
  teste_acabando: "Teste acabando",
  teste_expirado: "Teste expirado",
  pagamento_atrasado: "Pagamento atrasado",
  cancelada: "Cancelada",
};

const estagioRotulo: Record<Linha["estagio"], { texto: string; classe: string }> = {
  ok: { texto: "Em dia", classe: "bg-slate-100 text-slate-700" },
  aviso: { texto: "Aviso", classe: "bg-amber-100 text-amber-800" },
  restrito: { texto: "Restrito", classe: "bg-orange-100 text-orange-800" },
  bloqueado: { texto: "Bloqueado", classe: "bg-rose-100 text-rose-800" },
};

const filtros: { chave: "todas" | Linha["situacao"]; texto: string }[] = [
  { chave: "todas", texto: "Todas" },
  { chave: "pagamento_atrasado", texto: "Pagamento atrasado" },
  { chave: "teste_expirado", texto: "Teste expirado" },
  { chave: "teste_acabando", texto: "Teste acabando" },
  { chave: "cancelada", texto: "Canceladas" },
];

const brl = (valor: number) =>
  Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

function whatsapp(linha: Linha) {
  const digitos = (linha.telefone ?? "").replace(/\D/g, "");

  if (digitos.length < 10) return null;

  const numero = digitos.startsWith("55") && digitos.length > 11 ? digitos : "55" + digitos;
  const texto =
    "Olá! Aqui é do LumosPDV. Passando para falar sobre a assinatura da loja " + linha.loja + ". Posso ajudar?";

  return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
}

export default function PaginaCobranca() {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState<(typeof filtros)[number]["chave"]>("todas");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/admin/cobranca", { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => null) : null;

    if (!resposta || !resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar a cobrança.");
      setCarregando(false);
      return;
    }

    setLinhas(corpo.linhas as Linha[]);
    setErro("");
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function enviarLembrete(linha: Linha) {
    setEnviando(linha.tenant_id);
    setAviso("");

    try {
      const resposta = await fetch("/api/v1/admin/cobranca/lembrete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: linha.tenant_id }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível enviar.");

      setAviso("Lembrete de " + linha.loja + " na fila de envio.");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha no envio.");
    } finally {
      setEnviando(null);
    }
  }

  const lista = useMemo(
    () => (filtro === "todas" ? linhas : linhas.filter((linha) => linha.situacao === filtro)),
    [linhas, filtro],
  );

  const totalVencido = linhas.reduce((soma, linha) => soma + Number(linha.valor_vencido ?? 0), 0);
  const contar = (estagio: Linha["estagio"]) => linhas.filter((linha) => linha.estagio === estagio).length;

  if (carregando) {
    return <main className="min-h-screen bg-slate-100 p-8 text-sm text-slate-500">Carregando cobrança...</main>;
  }

  if (erro) {
    return (
      <main className="min-h-screen bg-slate-100 p-8">
        <p className="rounded-2xl bg-rose-50 px-5 py-4 text-sm font-medium text-rose-700">{erro}</p>
        <Link href="/admin" className="mt-4 inline-block text-sm font-semibold text-purple-700">
          Voltar ao painel
        </Link>
      </main>
    );
  }

  const cartoes = [
    { t: "Valor vencido", v: brl(totalVencido), d: "faturas em atraso" },
    { t: "Em aviso", v: String(contar("aviso")), d: "até 7 dias de atraso" },
    { t: "Restritas", v: String(contar("restrito")), d: "8 a 15 dias" },
    { t: "Bloqueadas", v: String(contar("bloqueado")), d: "16 dias ou mais" },
  ];

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-4 text-white shadow-md">
          <Link href="/admin" className="text-xs font-semibold text-white/80 hover:text-white">
            ← Painel
          </Link>
          <h1 className="mt-1 text-xl font-bold">Cobrança e inadimplência</h1>
          <p className="text-xs text-white/80">
            Aviso por 7 dias, restrição de configurações e relatórios até o 15º, bloqueio total a partir do 16º.
          </p>
        </header>

        <section className="grid gap-3 sm:grid-cols-4">
          {cartoes.map((cartao) => (
            <div key={cartao.t} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-xs text-slate-500">{cartao.t}</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{cartao.v}</p>
              <p className="mt-1 text-[11px] text-slate-500">{cartao.d}</p>
            </div>
          ))}
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {filtros.map((item) => (
                <button
                  key={item.chave}
                  type="button"
                  onClick={() => setFiltro(item.chave)}
                  className={
                    "rounded-full px-3 py-1.5 text-xs font-semibold " +
                    (filtro === item.chave ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700")
                  }
                >
                  {item.texto}
                </button>
              ))}
            </div>
          </div>

          {aviso ? (
            <p className="mt-3 rounded-xl bg-purple-50 px-4 py-2 text-sm font-medium text-purple-800">{aviso}</p>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Loja</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2 pr-3">Estágio</th>
                  <th className="py-2 pr-3 text-right">Dias</th>
                  <th className="py-2 pr-3 text-right">Vencido</th>
                  <th className="py-2 pr-3">Último lembrete</th>
                  <th className="py-2">Ações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((linha) => {
                  const selo = estagioRotulo[linha.estagio];
                  const link = whatsapp(linha);

                  return (
                    <tr key={linha.tenant_id} className="border-b border-slate-100 last:border-0">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">{linha.loja}</p>
                        <p className="text-xs text-slate-500">{linha.email_dono ?? "sem e-mail"}</p>
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-700">
                        {situacaoRotulo[linha.situacao]}
                        {linha.situacao === "teste_acabando" ? " · fim " + dataBr(linha.trial_fim) : ""}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + selo.classe}>
                          {selo.texto}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right text-slate-900">
                        {linha.estagio === "ok" ? "—" : linha.dias_atraso}
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-slate-900">
                        {linha.link_fatura ? (
                          <a href={linha.link_fatura} target="_blank" rel="noreferrer" className="text-purple-700 underline">
                            {brl(linha.valor_vencido)}
                          </a>
                        ) : (
                          brl(linha.valor_vencido)
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs text-slate-600">{dataBr(linha.ultimo_lembrete)}</td>
                      <td className="py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => enviarLembrete(linha)}
                            disabled={enviando === linha.tenant_id || !linha.email_dono}
                            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {enviando === linha.tenant_id ? "..." : "Enviar lembrete"}
                          </button>
                          {link ? (
                            <a
                              href={link}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                            >
                              WhatsApp
                            </a>
                          ) : null}
                          <Link
                            href={"/admin/lojas/" + linha.tenant_id}
                            className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
                          >
                            Raio-X
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {lista.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Nenhuma loja nessa situação.</p>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}
