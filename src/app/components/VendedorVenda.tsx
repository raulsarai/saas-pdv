"use client";

import type { MembroEquipe } from "./DescontoFuncionario";

type Props = {
  membros: MembroEquipe[];
  vendedorId: string;
  aoAlterar: (id: string) => void;
  ativo: boolean;
};

export default function VendedorVenda({ membros, vendedorId, aoAlterar, ativo }: Props) {
  if (!ativo) return null;

  const equipe = membros.filter((item) => item.papel !== "owner");

  if (equipe.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Vendedor desta venda
      </label>
      <select
        value={vendedorId}
        onChange={(evento) => aoAlterar(evento.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
      >
        <option value="">Eu mesmo</option>
        {equipe.map((item) => (
          <option key={item.membroId} value={item.membroId}>
            {item.nome} · {item.papel === "manager" ? "gerente" : "caixa"}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[10px] text-slate-500">
        A comissão e o histórico ficam no nome do vendedor escolhido.
      </p>
    </div>
  );
}
