"use client";

import { useState } from "react";
import { lerImagem } from "../lib/dominio";
import type { Produto } from "../lib/dominio";
import { useDados } from "../dados/DadosProvider";
import { usePlano } from "../lib/usePlano";
import { LIMITES } from "../lib/planos";


type ComGaleria = Produto & { galeria?: string[] };

export default function GaleriaDoProduto() {
  const { produto, setProduto, ativo } = useDados();
  const { plano } = usePlano();
  const MAXIMO_TOTAL: number = LIMITES.fotosPorProduto[plano];
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  const galeria = (produto as ComGaleria).galeria ?? [];
  const habilitado = ativo("imagem");
  const total = (produto.imagem ? 1 : 0) + galeria.length;
  const restante = MAXIMO_TOTAL - total;

  function gravar(nova: string[], capa?: string) {
    setProduto(
      (anterior) =>
        Object.assign({}, anterior, { galeria: nova }, capa === undefined ? {} : { imagem: capa }) as Produto,
    );
  }

  async function adicionar(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(evento.target.files ?? []).slice(0, Math.max(0, restante));

    evento.target.value = "";

    if (arquivos.length === 0) return;

    setErro("");
    setEnviando(true);

    try {
      const novas: string[] = [];

      for (const arquivo of arquivos) novas.push(await lerImagem(arquivo));

      gravar([...galeria, ...novas.filter(Boolean)]);
    } catch {
      setErro("Uma das imagens é inválida ou grande demais.");
    } finally {
      setEnviando(false);
    }
  }

  function remover(indice: number) {
    gravar(galeria.filter((_, posicao) => posicao !== indice));
  }

  function mover(indice: number, passo: -1 | 1) {
    const destino = indice + passo;

    if (destino < 0 || destino >= galeria.length) return;

    const copia = [...galeria];

    [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
    gravar(copia);
  }

  function tornarCapa(indice: number) {
    const copia = [...galeria];
    const nova = copia[indice];

    if (produto.imagem) copia[indice] = produto.imagem;
    else copia.splice(indice, 1);

    gravar(copia, nova);
  }

  const botao =
    "flex h-8 min-w-8 items-center justify-center rounded-lg bg-slate-100 px-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className={habilitado ? "" : "opacity-50"}>
      <p className="mb-1 text-sm font-medium text-slate-700">Mais imagens (carrossel do catálogo)</p>
      <p className="mb-3 text-xs text-slate-500">
        A imagem principal acima é a capa. Adicione fotos extras para o cliente deslizar no catálogo. Máximo de {MAXIMO_TOTAL} imagens no total ({total} em uso).
      </p>

      <div className="flex flex-wrap gap-3">
        {galeria.map((src, indice) => (
          <div key={`${indice}-${src.slice(-24)}`} className="w-24">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`Imagem extra ${indice + 1}`} className="h-24 w-24 rounded-xl border border-slate-200 object-cover" />
            <div className="mt-1 flex flex-wrap gap-1">
              <button type="button" disabled={!habilitado || indice === 0} onClick={() => mover(indice, -1)} aria-label="Mover para a esquerda" className={botao}>
                ←
              </button>
              <button type="button" disabled={!habilitado || indice === galeria.length - 1} onClick={() => mover(indice, 1)} aria-label="Mover para a direita" className={botao}>
                →
              </button>
              <button type="button" disabled={!habilitado} onClick={() => tornarCapa(indice)} title="Usar como capa" className={botao}>
                Capa
              </button>
              <button type="button" disabled={!habilitado} onClick={() => remover(indice)} aria-label="Remover imagem" className={botao + " text-rose-700"}>
                ✕
              </button>
            </div>
          </div>
        ))}

        {restante > 0 ? (
          <label
            className={
              "flex h-24 w-24 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-1 text-center text-[11px] font-medium text-slate-500 " +
              (habilitado && !enviando ? "cursor-pointer hover:border-purple-400" : "cursor-not-allowed")
            }
          >
            {enviando ? "Enviando…" : "+ Adicionar imagens"}
            <input type="file" accept="image/*" multiple disabled={!habilitado || enviando} onChange={adicionar} className="hidden" />
          </label>
        ) : null}
      </div>

      {erro ? <p className="mt-2 text-xs text-rose-600">{erro}</p> : null}
    </div>
  );
}
