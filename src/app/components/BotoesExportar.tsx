"use client";

import { useState } from "react";
import { exportarCsv, exportarPdf } from "../lib/exportar";
import type { DadosExportacao } from "../lib/exportar";
import { useDados } from "../dados/DadosProvider";

type Props = {
  dados: () => DadosExportacao;
  desabilitado?: boolean;
  somentePdf?: boolean;
};

export default function BotoesExportar({ dados, desabilitado, somentePdf }: Props) {
  const { config } = useDados();
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");

  function montar() {
    return { empresa: config.empresa.nome || undefined, ...dados() };
  }

  async function baixarPdf() {
    setErro("");
    setGerando(true);

    try {
      await exportarPdf(montar());
    } catch {
      setErro("Não foi possível gerar o PDF.");
    } finally {
      setGerando(false);
    }
  }

  const classe =
    "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {somentePdf ? null : (
        <button type="button" disabled={desabilitado} onClick={() => exportarCsv(montar())} className={classe}>
          Baixar CSV
        </button>
      )}
      <button type="button" disabled={desabilitado || gerando} onClick={baixarPdf} className={classe}>
        {gerando ? "Gerando PDF..." : "Baixar PDF"}
      </button>
      {erro ? <span className="text-xs font-medium text-rose-700">{erro}</span> : null}
    </div>
  );
}
