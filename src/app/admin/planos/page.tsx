"use client";

import { useCallback, useEffect, useState } from "react";
import AdminPagina, { Aviso, Cartao } from "../AdminPagina";
import { api, brl } from "../adminApi";

type Plano = {
  id: "essencial" | "pro" | "scale";
  nome: string;
  preco_mensal: number;
  preco_anual_mensal: number;
  limite_operadores: number | null;
  ativo: boolean;
  ordem: number;
  limite_produtos: number | null;
  limite_fotos: number | null;
  assinantes: number;
};

function Linha({ plano, aoSalvar }: { plano: Plano; aoSalvar: (mensagem: string) => void }) {
  const [nome, setNome] = useState(plano.nome);
  const [mensal, setMensal] = useState(String(plano.preco_mensal).replace(".", ","));
  const [anual, setAnual] = useState(String(plano.preco_anual_mensal).replace(".", ","));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const numero = (texto: string) => Number(texto.replace(",", "."));
  const descontoPct =
    numero(mensal) > 0 ? Math.round((1 - numero(anual) / numero(mensal)) * 100) : 0;

  const alterado =
    nome !== plano.nome || numero(mensal) !== Number(plano.preco_mensal) || numero(anual) !== Number(plano.preco_anual_mensal);

  async function salvar() {
    setErro("");
    setSalvando(true);

    try {
      await api("/api/v1/admin/planos", {
        id: plano.id,
        nome,
        precoMensal: numero(mensal),
        precoAnualMensal: numero(anual),
      });

      aoSalvar("Plano " + nome + " atualizado. Vale para novas contratações.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-100 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-slate-400">{plano.id}</p>
        <p className="text-xs text-slate-500">{plano.assinantes} assinante(s) ativo(s)</p>
      </div>

      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-semibold text-slate-700">
          Nome
          <input
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            maxLength={40}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Preço mensal (R$)
          <input
            value={mensal}
            onChange={(evento) => setMensal(evento.target.value)}
            inputMode="decimal"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Mensal no plano anual (R$)
          <input
            value={anual}
            onChange={(evento) => setAnual(evento.target.value)}
            inputMode="decimal"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
          />
        </label>
      </div>

      <p className="mt-2 text-xs text-slate-500">
        Anual: {brl(numero(anual) * 12)} à vista no Pix, ou 12x de {brl(numero(anual))} no cartão
        {Number.isFinite(descontoPct) ? " · " + descontoPct + "% de desconto" : ""}.
      </p>

      <p className="mt-1 text-xs text-slate-500">
        Limites do plano (definidos no código): {plano.limite_produtos ?? "ilimitados"} produtos,{" "}
        {plano.limite_fotos ?? "—"} fotos por produto, {plano.limite_operadores ?? "ilimitados"} operadores.
      </p>

      {erro ? <p className="mt-2 text-xs font-medium text-rose-700">{erro}</p> : null}

      <button
        type="button"
        onClick={salvar}
        disabled={salvando || !alterado}
        className="mt-3 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
      >
        {salvando ? "Salvando..." : "Salvar"}
      </button>
    </div>
  );
}

export default function PaginaPlanos() {
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async () => {
    try {
      const corpo = await api<{ planos: Plano[] }>("/api/v1/admin/planos");

      setPlanos(corpo.planos);
      setErro("");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  return (
    <AdminPagina
      titulo="Planos e preços"
      subtitulo="Nome e preços dos planos. O novo preço vale para quem contrata a partir de agora."
    >
      <Aviso texto={erro} erro />
      <Aviso texto={aviso} />

      <Cartao>
        <div className="space-y-4">
          {planos.map((plano) => (
            <Linha
              key={plano.id + plano.nome + plano.preco_mensal + plano.preco_anual_mensal}
              plano={plano}
              aoSalvar={async (mensagem) => {
                setAviso(mensagem);
                await carregar();
              }}
            />
          ))}
        </div>

        <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Quem já assina continua pagando o valor que contratou: o Asaas não muda sozinho. Para reajustar uma loja, use
          &quot;Alterar plano&quot; no painel. Quais recursos cada plano libera e os limites de produtos, fotos e
          operadores ficam no código e no banco juntos, e mudar isso exige uma alteração no sistema.
        </p>
      </Cartao>
    </AdminPagina>
  );
}
