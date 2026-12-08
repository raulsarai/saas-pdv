"use client";

import { useEffect, useRef, useState } from "react";

type CampoNumeroProps = {
  valor: number;
  aoAlterar: (valor: number) => void;
  decimais?: number;
  minimo?: number;
  placeholder?: string;
  className?: string;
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
  placeholder,
  className = "",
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

    setTexto(limpo);

    const valorConvertido = converterTexto(limpo);

    aoAlterar(Math.max(minimo, valorConvertido));
  }

  function aoSair(evento: React.FocusEvent<HTMLInputElement>) {
    focado.current = false;

    const valorConvertido = converterTexto(evento.target.value);
    const valorFinal = Math.max(minimo, valorConvertido);

    setTexto(formatarValor(valorFinal, decimais));
    aoAlterar(valorFinal);
  }

  return (
    <input
      inputMode="decimal"
      value={texto}
      placeholder={placeholder}
      onFocus={() => {
        focado.current = true;
      }}
      onChange={alterar}
      onBlur={aoSair}
      className={className}
    />
  );
}