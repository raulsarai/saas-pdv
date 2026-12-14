"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";

type Item = {
  variant_id: string;
  produto: string;
  sku: string | null;
  atributos: Record<string, string> | null;
  estoque: number;
  minimo: number;
  sugestao: number;
  dias_restantes: number | null;
};

export default function EstoqueMinimo() {
  const [itens, setItens] = useState<Item[]>([]);
  const [erro, setErro] = useState("");

  useEffect(() => {
    async function carregar() {
      const { data: lojas } = await supabaseBrowser
        .from("tenant_members")
        .select("tenant_id")
        .limit(1);

      const loja = lojas?.[0]?.tenant_id;

      if (!loja) return;

      const { data, error } = await supabaseBrowser.rpc("purchase_suggestions", {
        p_tenant_id: loja,
        p_days: 90,
      });

      if (error) {
        setErro(error.message);
        return;
      }

      setItens(((data ?? []) as Item[]).slice(0, 6));
    }

    carregar();
  }, []);

  return (
    <div className="rounded-3xl bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Estoque mínimo</h2>
          <p className="mt-1 text-xs text-slate-500">
            Abaixo do mínimo por variação ou perto de zerar dentro do prazo do fornecedor.
          </p>
        </div>
        <Link
          href="/reposicao"
          className="rounded-xl bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700"
        >
          Ver reposição
        </Link>
      </div>

      {erro ? (
        <p className="mt-4 text-sm text-red-600">{erro}</p>
      ) : itens.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">Nenhuma variação precisa de reposição.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {itens.map((item) => (
            <div
              key={item.variant_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">{item.produto}</p>
                <p className="truncate text-xs text-slate-500">
                  {Object.values(item.atributos ?? {}).filter(Boolean).join(" / ") || "Único"}
                  {item.sku ? ` • ${item.sku}` : ""} • mínimo {item.minimo}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    item.estoque <= 0
                      ? "bg-rose-100 text-rose-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {item.estoque <= 0 ? "Esgotado" : `${item.estoque} un.`}
                </span>
                <p className="mt-1 text-xs font-semibold text-purple-700">
                  comprar {item.sugestao}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
