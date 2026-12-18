"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Cupom = {
  id: string;
  codigo: string;
  pct: number;
  meses: number | null;
  valido_ate: string | null;
  max_usos: number | null;
  usos: number;
  ativo: boolean;
  nota: string | null;
  criado_em: string;
};

const dataBr = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "sem prazo");

export default function PaginaCupons() {
  const [cupons, setCupons] = useState<Cupom[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [codigo, setCodigo] = useState("");
  const [pct, setPct] = useState("20");
  const [meses, setMeses] = useState("");
  const [validoAte, setValidoAte] = useState("");
  const [maxUsos, setMaxUsos] = useState("");
  const [nota, setNota] = useState("");

  const carregar = useCallback(async () => {
    const resposta = await fetch("/api/v1/admin/cupons", { cache: "no-store" }).catch(() => null);
    const corpo = resposta ? await resposta.json().catch(() => null) : null;

    if (!resposta || !resposta.ok) {
      setErro(corpo?.message ?? "Não foi possível carregar os cupons.");
      setCarregando(false);
      return;
    }

    setCupons(corpo.cupons as Cupom[]);
    setErro("");
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function enviar(corpo: Record<string, unknown>) {
    const resposta = await fetch("/api/v1/admin/cupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });

    const retorno = await resposta.json().catch(() => null);

    if (!resposta.ok) throw new Error(retorno?.message ?? "Ação não concluída.");
  }

  async function criar() {
    setAviso("");
    setSalvando(true);

    try {
      await enviar({
        acao: "criar",
        codigo,
        pct: Number(pct.replace(",", ".")),
        meses: meses.trim() === "" ? null : Number(meses),
        validoAte: validoAte || null,
        maxUsos: maxUsos.trim() === "" ? null : Number(maxUsos),
        nota,
      });

      setAviso("Cupom " + codigo.toUpperCase() + " criado.");
      setCodigo("");
      setNota("");
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha ao criar.");
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(cupom: Cupom) {
    setAviso("");

    try {
      await enviar({ acao: "alternar", id: cupom.id, ativo: !cupom.ativo });
      await carregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : "Falha na ação.");
    }
  }

  if (carregando) {
    return <main className="min-h-screen bg-slate-100 p-8 text-sm text-slate-500">Carregando cupons...</main>;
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

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="rounded-3xl bg-gradient-to-r from-fuchsia-600 to-purple-600 px-6 py-4 text-white shadow-md">
          <Link href="/admin" className="text-xs font-semibold text-white/80 hover:text-white">
            ← Painel
          </Link>
          <h1 className="mt-1 text-xl font-bold">Cupons de desconto</h1>
          <p className="text-xs text-white/80">
            O cliente digita o cupom ao contratar. Cada loja usa um cupom uma única vez.
          </p>
        </header>

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Novo cupom</h2>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Código
              <input
                value={codigo}
                onChange={(evento) => setCodigo(evento.target.value.toUpperCase())}
                placeholder="LANCAMENTO20"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Desconto (%)
              <input
                value={pct}
                onChange={(evento) => setPct(evento.target.value)}
                inputMode="decimal"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Duração em meses
              <input
                value={meses}
                onChange={(evento) => setMeses(evento.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                placeholder="vazio = sem prazo"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Vale até
              <input
                type="date"
                value={validoAte}
                onChange={(evento) => setValidoAte(evento.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Limite de usos
              <input
                value={maxUsos}
                onChange={(evento) => setMaxUsos(evento.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                placeholder="vazio = ilimitado"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Nota interna
              <input
                value={nota}
                onChange={(evento) => setNota(evento.target.value)}
                maxLength={200}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
          </div>

          {aviso ? (
            <p className="mt-3 rounded-xl bg-purple-50 px-4 py-2 text-sm font-medium text-purple-800">{aviso}</p>
          ) : null}

          <button
            type="button"
            onClick={criar}
            disabled={salvando || codigo.trim().length < 3}
            className="mt-4 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
          >
            {salvando ? "Criando..." : "Criar cupom"}
          </button>
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Cupons criados</h2>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Código</th>
                  <th className="py-2 pr-3 text-right">Desconto</th>
                  <th className="py-2 pr-3">Duração</th>
                  <th className="py-2 pr-3">Vale até</th>
                  <th className="py-2 pr-3 text-right">Usos</th>
                  <th className="py-2 pr-3">Situação</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {cupons.map((cupom) => (
                  <tr key={cupom.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 pr-3">
                      <p className="font-mono font-semibold text-slate-900">{cupom.codigo}</p>
                      {cupom.nota ? <p className="text-xs text-slate-500">{cupom.nota}</p> : null}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-slate-900">{cupom.pct}%</td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {cupom.meses ? cupom.meses + (cupom.meses === 1 ? " mês" : " meses") : "sem prazo"}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">{dataBr(cupom.valido_ate)}</td>
                    <td className="py-3 pr-3 text-right text-slate-900">
                      {cupom.usos}
                      {cupom.max_usos ? " / " + cupom.max_usos : ""}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={
                          "rounded-full px-2.5 py-1 text-xs font-semibold " +
                          (cupom.ativo ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700")
                        }
                      >
                        {cupom.ativo ? "Ativo" : "Desativado"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => alternar(cupom)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {cupom.ativo ? "Desativar" : "Ativar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {cupons.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">Nenhum cupom ainda.</p> : null}
          </div>
        </section>
      </div>
    </main>
  );
}
