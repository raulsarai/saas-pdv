"use client";

import { useState } from "react";

type Cliente = {
  tenant_id: string;
  loja: string;
  plano: string;
  status: string;
  desconto_pct: number;
  desconto_ate: string | null;
};

type Props = {
  tipo: "plano" | "desconto" | "remover";
  cliente: Cliente;
  aoFechar: () => void;
  aoConcluir: (mensagem: string) => void;
};

const planos = [
  { id: "essencial", nome: "Essencial" },
  { id: "pro", nome: "Pro" },
  { id: "scale", nome: "Scale" },
];

export default function AcaoCobranca({ tipo, cliente, aoFechar, aoConcluir }: Props) {
  const outrosPlanos = planos.filter((plano) => plano.id !== cliente.plano);

  const [plano, setPlano] = useState(outrosPlanos[0]?.id ?? "pro");
  const [pct, setPct] = useState("10");
  const [meses, setMeses] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  const pctNumero = Number(pct.replace(",", "."));
  const mesesNumero = meses.trim() === "" ? null : Number(meses);

  const invalido =
    tipo === "desconto" &&
    (!Number.isFinite(pctNumero) ||
      pctNumero < 1 ||
      pctNumero > 90 ||
      motivo.trim().length < 3 ||
      (mesesNumero !== null && (!Number.isInteger(mesesNumero) || mesesNumero < 1 || mesesNumero > 24)));

  async function confirmar() {
    setErro("");
    setEnviando(true);

    try {
      const corpo =
        tipo === "plano"
          ? { acao: "alterar_plano", plano }
          : tipo === "desconto"
            ? { acao: "aplicar_desconto", pct: pctNumero, meses: mesesNumero, motivo: motivo.trim() }
            : { acao: "remover_desconto" };

      const resposta = await fetch("/api/v1/admin/acoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: cliente.tenant_id, ...corpo }),
      });

      const retorno = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(retorno?.message ?? "Ação não concluída.");

      aoConcluir(
        tipo === "plano"
          ? cliente.loja + " agora está no plano " + (planos.find((p) => p.id === plano)?.nome ?? plano) + "."
          : tipo === "desconto"
            ? cliente.loja + " com " + pctNumero + "% de desconto."
            : "Desconto de " + cliente.loja + " removido.",
      );
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha na ação.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
        {tipo === "plano" ? (
          <>
            <h2 className="text-lg font-bold text-slate-900">Alterar plano de {cliente.loja}</h2>
            <p className="mt-2 text-sm text-slate-600">
              Troca o plano e, se a loja paga por assinatura no Asaas, atualiza o valor das próximas cobranças e das
              pendentes. Não gera cobrança de diferença nem estorno.
            </p>
            <label className="mt-4 block text-xs font-semibold text-slate-700">
              Novo plano
              <select
                value={plano}
                onChange={(evento) => setPlano(evento.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              >
                {outrosPlanos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}

        {tipo === "desconto" ? (
          <>
            <h2 className="text-lg font-bold text-slate-900">Desconto para {cliente.loja}</h2>
            <p className="mt-2 text-sm text-slate-600">
              Reduz o valor das cobranças. Para quem paga por assinatura, o Asaas é atualizado na hora. Um desconto
              por vez por loja.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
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
                Por quantos meses
                <input
                  value={meses}
                  onChange={(evento) => setMeses(evento.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  placeholder="vazio = sem prazo"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                />
              </label>
            </div>

            <label className="mt-3 block text-xs font-semibold text-slate-700">
              Motivo (fica registrado)
              <input
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value)}
                maxLength={300}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
          </>
        ) : null}

        {tipo === "remover" ? (
          <>
            <h2 className="text-lg font-bold text-slate-900">Remover desconto de {cliente.loja}</h2>
            <p className="mt-2 text-sm text-slate-600">
              A loja volta a pagar o valor cheio do plano nas próximas cobranças
              {cliente.desconto_pct ? " (hoje com " + cliente.desconto_pct + "% de desconto)" : ""}.
            </p>
          </>
        ) : null}

        {erro ? <p className="mt-3 text-xs font-medium text-rose-700">{erro}</p> : null}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={aoFechar}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={enviando || invalido}
            className="flex-1 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
          >
            {enviando ? "Aguarde..." : "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
