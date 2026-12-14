"use client";

import { useEffect, useRef, useState } from "react";

type CampoNumeroProps = {
  valor: number;
  aoAlterar: (valor: number) => void;
  decimais?: number;
  minimo?: number;
  maximo?: number;
  placeholder?: string;
  className?: string;
  selecionarAoFocar?: boolean;
};

function formatarValor(valor: number, decimais: number) {
  if (!Number.isFinite(valor)) return "";

  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: decimais,
    maximumFractionDigits: decimais,
  });
}

function converterTexto(texto: string) {
  const limpo = texto.replace(/[^\d,]/g, "");

  if (!limpo) return 0;

  const valor = Number(limpo.replace(",", "."));

  return Number.isFinite(valor) ? valor : 0;
}

export default function CampoNumero({
  valor,
  aoAlterar,
  decimais = 2,
  minimo = 0,
  maximo,
  placeholder,
  className = "",
  selecionarAoFocar = false,
}: CampoNumeroProps) {
  const [texto, setTexto] = useState(() => formatarValor(valor, decimais));
  const focado = useRef(false);

  useEffect(() => {
    if (!focado.current) {
      setTexto(formatarValor(valor, decimais));
    }
  }, [valor, decimais]);

  function alterar(evento: React.ChangeEvent<HTMLInputElement>) {
    const digitado = evento.target.value;

    let limpo = digitado.replace(/[^\d,]/g, "");

    if (limpo.startsWith("0") && !limpo.startsWith("0,")) {
      limpo = limpo.replace(/^0+/, "");
    }

    if (limpo === "") {
      setTexto("");
      aoAlterar(0);
      return;
    }

    const partes = limpo.split(",");

    if (partes.length > 2) {
      limpo = `${partes[0]},${partes.slice(1).join("")}`;
    }

    if (partes[1] && partes[1].length > decimais) {
      limpo = `${partes[0]},${partes[1].slice(0, decimais)}`;
    }

    if (maximo !== undefined && converterTexto(limpo) > maximo) return;

    setTexto(limpo);

    const valorConvertido = converterTexto(limpo);

    aoAlterar(Math.max(minimo, valorConvertido));
  }

  function aoSair(evento: React.FocusEvent<HTMLInputElement>) {
    focado.current = false;

    const valorConvertido = converterTexto(evento.target.value);
    const valorFinal = Math.min(
      maximo ?? Number.POSITIVE_INFINITY,
      Math.max(minimo, valorConvertido),
    );

    setTexto(formatarValor(valorFinal, decimais));
    aoAlterar(valorFinal);
  }

  return (
    <input
      inputMode="decimal"
      value={texto}
      placeholder={placeholder}
      onFocus={(evento) => {
        focado.current = true;

        if (selecionarAoFocar) {
          const alvo = evento.target;
          requestAnimationFrame(() => alvo.select());
        }
      }}
      onChange={alterar}
      onBlur={aoSair}
      className={className}
    />
  );
}