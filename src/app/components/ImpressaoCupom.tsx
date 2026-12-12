"use client";

import { useState } from "react";
import { brl } from "../lib/dominio";
import type { Configuracoes, Cupom } from "../lib/dominio";
import { createClient } from "../(app)/lib/supabase/client";

function escapar(texto: string) {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function montarHtml(cupom: Cupom, config: Configuracoes, largura: number) {
  const empresa = config.empresa;
  const fonte = largura === 58 ? 9 : 11;
  const endereco = [
    [empresa.rua, empresa.numero].filter(Boolean).join(", "),
    [empresa.bairro, [empresa.cidade, empresa.uf].filter(Boolean).join("/")]
      .filter(Boolean)
      .join(" - "),
  ]
    .filter(Boolean)
    .join(" - ");

  const itens = cupom.itens
    .map(
      (item, indice) => `
      <div class="item">
        <div class="linha"><span>${indice + 1}. ${escapar(item.nome)}</span><span>${brl.format(item.total)}</span></div>
        <div class="detalhe">${item.quantidade} x ${brl.format(item.precoUnitario)}</div>
      </div>`,
    )
    .join("");

  const logo =
    config.cupom.mostrarLogo && empresa.logo
      ? `<img src="${empresa.logo}" alt="" style="max-height:56px;max-width:80%;margin:0 auto 6px;display:block" />`
      : "";

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<style>
  @page { size: ${largura}mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { width: ${largura - 6}mm; margin: 0; font-family: "Courier New", monospace; font-size: ${fonte}px; color: #000; }
  .centro { text-align: center; }
  .negrito { font-weight: bold; }
  .linha { display: flex; justify-content: space-between; gap: 4px; }
  .traco { border-top: 1px dashed #000; margin: 4px 0; }
  .item { margin-bottom: 3px; }
  .detalhe { font-size: ${fonte - 1}px; }
  .total { font-size: ${fonte + 3}px; font-weight: bold; }
</style></head>
<body>
  <div class="centro">
    ${logo}
    ${config.cupom.mostrarEmpresa ? `<div class="negrito">${escapar(empresa.nome)}</div>` : ""}
    ${config.cupom.mostrarEmpresa && empresa.documento ? `<div>CNPJ/CPF: ${escapar(empresa.documento)}</div>` : ""}
    ${config.cupom.mostrarEmpresa && endereco ? `<div>${escapar(endereco)}</div>` : ""}
    ${config.cupom.mostrarEmpresa && empresa.telefone ? `<div>Tel: ${escapar(empresa.telefone)}</div>` : ""}
    <div class="negrito">${escapar(config.cupom.titulo)}</div>
    ${config.cupom.mostrarAvisoFiscal ? "<div>*** SEM VALOR FISCAL ***</div>" : ""}
  </div>

  <div class="traco"></div>
  <div>CUPOM: ${String(cupom.numero).padStart(6, "0")}</div>
  <div>DATA: ${new Date(cupom.dataHora).toLocaleString("pt-BR")}</div>
  ${cupom.cliente ? `<div>CLIENTE: ${escapar(cupom.cliente)}</div>` : ""}

  <div class="traco"></div>
  ${itens}

  <div class="traco"></div>
  <div class="linha"><span>SUBTOTAL</span><span>${brl.format(cupom.subtotal)}</span></div>
  ${cupom.desconto > 0 ? `<div class="linha"><span>DESCONTO</span><span>-${brl.format(cupom.desconto)}</span></div>` : ""}
  <div class="linha total"><span>TOTAL</span><span>${brl.format(cupom.total)}</span></div>
  <div class="linha"><span>PAGAMENTO</span><span>${escapar(cupom.formaPagamento)}</span></div>

  <div class="traco"></div>
  <div class="centro" style="white-space:pre-line">${escapar(config.cupom.rodape)}</div>
</body></html>`;
}

export default function ImpressaoCupom({
  cupom,
  config,
}: {
  cupom: Cupom;
  config: Configuracoes;
}) {
  const [aviso, setAviso] = useState("");
  const [imprimindo, setImprimindo] = useState(false);

  async function imprimir(largura: 58 | 80, tipo: "original" | "reimpressao") {
    if (imprimindo) return;

    setImprimindo(true);
    setAviso("");

    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("registrar_impressao", {
        p_sale_id: cupom.id,
        p_largura: largura,
        p_tipo: tipo,
        p_idempotency_key: crypto.randomUUID(),
      });

      if (error) {
        setAviso("Não foi possível registrar a impressão. O cupom será impresso mesmo assim.");
      }
    } catch {
      setAviso("Falha ao registrar a impressão no servidor.");
    }

    const quadro = document.createElement("iframe");
    quadro.style.position = "fixed";
    quadro.style.right = "0";
    quadro.style.bottom = "0";
    quadro.style.width = "0";
    quadro.style.height = "0";
    quadro.style.border = "0";
    quadro.srcdoc = montarHtml(cupom, config, largura);

    quadro.onload = () => {
      const janela = quadro.contentWindow;

      if (!janela) return;

      janela.focus();
      janela.print();

      setTimeout(() => {
        quadro.remove();
        setImprimindo(false);
      }, 1000);
    };

    document.body.appendChild(quadro);
  }

  return (
    <div className="mt-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => imprimir(80, "original")}
          disabled={imprimindo}
          className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          Imprimir 80 mm
        </button>
        <button
          type="button"
          onClick={() => imprimir(58, "reimpressao")}
          disabled={imprimindo}
          className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          Imprimir 58 mm
        </button>
      </div>

      {aviso ? (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {aviso}
        </p>
      ) : null}

      <p className="mt-2 text-center text-xs text-slate-500">
        Na janela de impressão, escolha a impressora térmica e desative cabeçalho e rodapé.
      </p>
    </div>
  );
}
