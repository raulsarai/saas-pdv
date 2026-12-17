"use client";

import type { ComponentProps } from "react";
import { useEffect as useEffectPlano } from "react";
import { usePlano } from "../lib/usePlano";
import BloqueioPlano from "./BloqueioPlano";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = {
  origem: string;
  proporcao?: number;
  aoConfirmar: (imagem: string) => void;
  aoCancelar: () => void;
};

const VISOR = 320;
const SAIDA = 480;
const ZOOM_MAXIMO = 4;

function EditorRecorteInterno({
  origem,
  proporcao = 1,
  aoConfirmar,
  aoCancelar,
}: Props) {
  const largura = VISOR;
  const altura = Math.round(VISOR / proporcao);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [imagem, setImagem] = useState<HTMLImageElement | null>(null);
  const [erro, setErro] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const arrasto = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const carregada = new Image();

    carregada.crossOrigin = "anonymous";
    carregada.onload = () => setImagem(carregada);
    carregada.onerror = () =>
      setErro("Não foi possível abrir esta imagem. Envie o arquivo novamente.");
    carregada.src = origem;
  }, [origem]);

  const cobrir = imagem
    ? Math.max(largura / imagem.naturalWidth, altura / imagem.naturalHeight)
    : 1;
  const encaixar = imagem
    ? Math.min(largura / imagem.naturalWidth, altura / imagem.naturalHeight)
    : 1;
  const zoomMinimo = encaixar / cobrir;

  function limitar(x: number, y: number, z: number) {
    if (!imagem) return { x: 0, y: 0 };

    const w = imagem.naturalWidth * cobrir * z;
    const h = imagem.naturalHeight * cobrir * z;
    const maxX = Math.max(0, (w - largura) / 2);
    const maxY = Math.max(0, (h - altura) / 2);

    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }

  function desenhar(contexto: CanvasRenderingContext2D, W: number, H: number, fator: number) {
    if (!imagem) return;

    const w = imagem.naturalWidth * cobrir * zoom * fator;
    const h = imagem.naturalHeight * cobrir * zoom * fator;

    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, W, H);
    contexto.drawImage(imagem, W / 2 - w / 2 + pos.x * fator, H / 2 - h / 2 + pos.y * fator, w, h);
  }

  useEffect(() => {
    const elemento = canvas.current;
    const contexto = elemento?.getContext("2d");

    if (!elemento || !contexto) return;

    desenhar(contexto, elemento.width, elemento.height, 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagem, zoom, pos]);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") aoCancelar();
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoCancelar]);

  function mudarZoom(novo: number) {
    const z = Math.min(ZOOM_MAXIMO, Math.max(zoomMinimo, novo));

    setZoom(z);
    setPos((atual) => limitar(atual.x, atual.y, z));
  }

  function confirmar() {
    if (!imagem) return;

    const saida = document.createElement("canvas");

    saida.width = SAIDA;
    saida.height = Math.round(SAIDA / proporcao);

    const contexto = saida.getContext("2d");

    if (!contexto) return;

    desenhar(contexto, saida.width, saida.height, SAIDA / largura);

    try {
      aoConfirmar(saida.toDataURL("image/jpeg", 0.85));
    } catch {
      setErro("Não foi possível salvar o recorte desta imagem. Envie o arquivo novamente.");
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) aoCancelar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recorte-titulo"
        className="max-h-[95vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
      >
        <h2 id="recorte-titulo" className="text-lg font-bold text-slate-900">
          Ajustar imagem
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Arraste para posicionar e use o zoom para enquadrar. O que aparece no quadro é o que
          será salvo.
        </p>

        <div className="mt-4 flex justify-center">
          <div
            className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
            style={{ width: largura, height: altura, maxWidth: "100%" }}
          >
            <canvas
              ref={canvas}
              width={largura * 2}
              height={altura * 2}
              style={{ width: "100%", height: "100%", touchAction: "none", cursor: "grab" }}
              onPointerDown={(evento) => {
                evento.currentTarget.setPointerCapture(evento.pointerId);
                arrasto.current = { x: evento.clientX, y: evento.clientY, ox: pos.x, oy: pos.y };
              }}
              onPointerMove={(evento) => {
                const base = arrasto.current;

                if (!base) return;

                setPos(
                  limitar(
                    base.ox + (evento.clientX - base.x),
                    base.oy + (evento.clientY - base.y),
                    zoom,
                  ),
                );
              }}
              onPointerUp={() => {
                arrasto.current = null;
              }}
              onPointerCancel={() => {
                arrasto.current = null;
              }}
            />
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, indice) => (
                <div key={indice} className="border border-white/40" />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => mudarZoom(zoom - 0.1)}
            className="h-8 w-8 shrink-0 rounded-lg bg-slate-100 text-lg font-semibold text-slate-700 hover:bg-slate-200"
            aria-label="Diminuir zoom"
          >
            −
          </button>
          <input
            type="range"
            min={zoomMinimo}
            max={ZOOM_MAXIMO}
            step={0.01}
            value={zoom}
            onChange={(evento) => mudarZoom(Number(evento.target.value))}
            aria-label="Zoom"
            className="min-w-0 flex-1 accent-purple-600"
          />
          <button
            type="button"
            onClick={() => mudarZoom(zoom + 0.1)}
            className="h-8 w-8 shrink-0 rounded-lg bg-slate-100 text-lg font-semibold text-slate-700 hover:bg-slate-200"
            aria-label="Aumentar zoom"
          >
            +
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPos({ x: 0, y: 0 });
            }}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Preencher o quadro
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(zoomMinimo);
              setPos({ x: 0, y: 0 });
            }}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Mostrar imagem inteira
          </button>
          <button
            type="button"
            onClick={() => setPos({ x: 0, y: 0 })}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
          >
            Centralizar
          </button>
        </div>

        {erro ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={aoCancelar}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={!imagem}
            className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
          >
            Aplicar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}


export default function EditorRecorte(props: ComponentProps<typeof EditorRecorteInterno>) {
  const { permite, carregando } = usePlano();
  const liberado = permite("prod.recorte");
  const { origem, aoConfirmar } = props;

  useEffectPlano(() => {
    if (!carregando && !liberado) aoConfirmar(origem);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregando, liberado, origem]);

  if (carregando || !liberado) return null;

  return <EditorRecorteInterno {...props} />;
}
