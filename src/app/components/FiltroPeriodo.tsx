"use client";

import { classeInput } from "../lib/dominio";
import { isoHoje, primeiroDoMes, somarDias } from "../lib/relatorios";

type Props = {
  de: string;
  ate: string;
  aoMudar: (de: string, ate: string) => void;
};

const botao =
  "rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200";

export default function FiltroPeriodo({ de, ate, aoMudar }: Props) {
  const hoje = isoHoje();
  const fimMesPassado = somarDias(primeiroDoMes(hoje), -1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          De
          <input
            type="date"
            value={de}
            onChange={(evento) => aoMudar(evento.target.value, ate)}
            className={classeInput}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Até
          <input
            type="date"
            value={ate}
            onChange={(evento) => aoMudar(de, evento.target.value)}
            className={classeInput}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={botao} onClick={() => aoMudar(hoje, hoje)}>
          Hoje
        </button>
        <button
          type="button"
          className={botao}
          onClick={() => aoMudar(somarDias(hoje, -6), hoje)}
        >
          Últimos 7 dias
        </button>
        <button
          type="button"
          className={botao}
          onClick={() => aoMudar(primeiroDoMes(hoje), hoje)}
        >
          Este mês
        </button>
        <button
          type="button"
          className={botao}
          onClick={() => aoMudar(primeiroDoMes(fimMesPassado), fimMesPassado)}
        >
          Mês passado
        </button>
      </div>

      {de > ate ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          A data inicial precisa ser anterior à data final.
        </p>
      ) : null}
    </div>
  );
}
