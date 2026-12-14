"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { classeInput } from "../lib/dominio";
import { useDados } from "../dados/DadosProvider";

function normalizarSku(valor: string) {
  return valor.trim().toLowerCase();
}

function prefixoDoNome(nome: string) {
  const letras = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();

  return letras.slice(0, 3) || "PRD";
}

export function gerarSku(nome: string, existentes: string[]) {
  const prefixo = prefixoDoNome(nome);
  const usados = new Set(existentes.map(normalizarSku));
  const padrao = new RegExp("^" + prefixo.toLowerCase() + "-(\\d+)$");

  let maior = 0;

  usados.forEach((sku) => {
    const encontrado = padrao.exec(sku);

    if (encontrado) maior = Math.max(maior, Number(encontrado[1]));
  });

  let numero = maior + 1;
  let candidato = prefixo + "-" + String(numero).padStart(3, "0");

  while (usados.has(normalizarSku(candidato))) {
    numero += 1;
    candidato = prefixo + "-" + String(numero).padStart(3, "0");
  }

  return candidato;
}

function LeitorCamera({
  aoLer,
  aoFechar,
}: {
  aoLer: (codigo: string) => void;
  aoFechar: () => void;
}) {
  const [erro, setErro] = useState("");
  const idElemento = useRef("leitor-" + Math.random().toString(36).slice(2));

  useEffect(() => {
    let montado = true;
    let lido = false;
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;

    async function iniciar() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );

        if (!montado) return;

        const instancia = new Html5Qrcode(idElemento.current, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
          ],
        });

        scanner = instancia;

        await instancia.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 280, height: 140 } },
          (texto) => {
            if (!montado || lido) return;

            lido = true;
            navigator.vibrate?.(80);
            aoLer(texto.trim());
          },
          () => {},
        );

        if (!montado) {
          await instancia.stop().catch(() => {});
          instancia.clear();
        }
      } catch {
        if (montado) {
          setErro(
            "Não foi possível abrir a câmera. Permita o acesso no navegador e confirme que o site está em HTTPS.",
          );
        }
      }
    }

    iniciar();

    return () => {
      montado = false;

      const atual = scanner;

      if (atual) {
        atual
          .stop()
          .then(() => atual.clear())
          .catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <h3 className="text-base font-bold text-slate-900">
          Ler código de barras
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Aponte a câmera para o código. O campo é preenchido assim que ele for
          reconhecido.
        </p>

        <div
          id={idElemento.current}
          className="mt-4 min-h-[200px] overflow-hidden rounded-2xl bg-slate-100"
        />

        {erro ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <button
          type="button"
          onClick={aoFechar}
          className="mt-4 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default function CampoSku({
  variacaoId,
  valor,
  desabilitado,
  aoAlterar,
  classeEntrada = "w-36",
}: {
  variacaoId: string;
  valor: string;
  desabilitado: boolean;
  aoAlterar: (sku: string) => void;
  classeEntrada?: string;
}) {
  const { produto, produtos } = useDados();
  const [lendo, setLendo] = useState(false);

  const aviso = useMemo(() => {
    const atual = normalizarSku(valor);

    if (!atual) return "";

    const repetidoNoProduto = produto.variacoes.some(
      (item) => item.id !== variacaoId && normalizarSku(item.sku) === atual,
    );

    if (repetidoNoProduto) return "Repetido nesta lista de variações.";

    const outro = produtos.find(
      (item) =>
        item.id !== produto.id &&
        item.variacoes.some((variacao) => normalizarSku(variacao.sku) === atual),
    );

    return outro ? "Já usado em " + outro.nome + "." : "";
  }, [valor, variacaoId, produto, produtos]);

  function gerar() {
    const existentes = [
      ...produtos
        .filter((item) => item.id !== produto.id)
        .flatMap((item) => item.variacoes.map((variacao) => variacao.sku)),
      ...produto.variacoes
        .filter((item) => item.id !== variacaoId)
        .map((item) => item.sku),
    ].filter(Boolean);

    aoAlterar(gerarSku(produto.nome, existentes));
  }

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1">
        <input
          value={valor}
          disabled={desabilitado}
          onChange={(evento) => aoAlterar(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") evento.preventDefault();
          }}
          className={classeInput + " " + classeEntrada}
          placeholder="SKU ou código"
        />

        <button
          type="button"
          disabled={desabilitado}
          onClick={() => setLendo(true)}
          title="Ler código de barras com a câmera"
          className="shrink-0 whitespace-nowrap rounded-lg bg-sky-100 px-2 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Câmera
        </button>

        <button
          type="button"
          disabled={desabilitado}
          onClick={gerar}
          title="Gerar um SKU automático"
          className="shrink-0 whitespace-nowrap rounded-lg bg-slate-100 px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Gerar
        </button>
      </div>

      {aviso ? <p className="mt-1 text-xs text-rose-600">{aviso}</p> : null}

      {lendo ? (
        <LeitorCamera
          aoLer={(codigo) => {
            aoAlterar(codigo);
            setLendo(false);
          }}
          aoFechar={() => setLendo(false)}
        />
      ) : null}
    </div>
  );
}
