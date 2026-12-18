#!/usr/bin/env node
// Etapa 5A: esconde vendedor para caixa, normaliza troco e bloqueia soma incompleta.

import { readFileSync, writeFileSync } from 'node:fs';

function editar(caminho, passos) {
  let texto = readFileSync(caminho, 'utf8');
  const original = texto;

  for (const [rotulo, de, para] of passos) {
    if (!texto.includes(de)) {
      if (texto.includes(para)) continue;

      console.error(`Âncora não encontrada em ${caminho}: ${rotulo}`);
      process.exit(1);
    }

    texto = texto.split(de).join(para);
  }

  if (texto !== original) {
    writeFileSync(caminho, texto);
    console.log(`Atualizado: ${caminho}`);
  }
}

editar('src/app/components/VendedorVenda.tsx', [
  [
    'imports',
    'import type { MembroEquipe } from "./DescontoFuncionario";',
    `import { useEffect, useState } from "react";
import type { MembroEquipe } from "./DescontoFuncionario";`,
  ],
  [
    'estado do papel',
    'export default function VendedorVenda({ membros, vendedorId, aoAlterar, ativo }: Props) {\n  if (!ativo) return null;',
    `export default function VendedorVenda({ membros, vendedorId, aoAlterar, ativo }: Props) {
  const [papel, setPapel] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/me", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((corpo) => {
        if (!cancelado && corpo?.role) setPapel(corpo.role);
      })
      .catch(() => null);

    return () => {
      cancelado = true;
    };
  }, []);

  if (!ativo) return null;
  if (papel === "cashier") return null;`,
  ],
]);

editar('src/app/dados/DadosProvider.tsx', [
  [
    'marcador do bloqueio',
    'const somaPagamentos = pagamentos.reduce',
    'const somaPagamentos = pagamentos.reduce',
  ],
  [
    'troco não entra no valor pago',
    `pagamentos.length > 0
                ? pagamentos.map((item) => ({
                    method: item.method,
                    amount: Number(Number(item.amount || 0).toFixed(2)),
                  }))
                : [{ method: formaPagamento, amount: Number(totalCarrinho.toFixed(2)) }]`,
    `pagamentos.length > 0
                ? (() => {
                    const lista = pagamentos.map((item) => ({
                      method: item.method,
                      amount: Number(Number(item.amount || 0).toFixed(2)),
                    }));
                    let excesso = Number(
                      (lista.reduce((acc, item) => acc + item.amount, 0) - totalCarrinho).toFixed(2),
                    );

                    for (let indice = lista.length - 1; indice >= 0 && excesso > 0; indice -= 1) {
                      const corte = Math.min(lista[indice].amount, excesso);
                      lista[indice].amount = Number((lista[indice].amount - corte).toFixed(2));
                      excesso = Number((excesso - corte).toFixed(2));
                    }

                    return lista.filter((item) => item.amount > 0);
                  })()
                : [{ method: formaPagamento, amount: Number(totalCarrinho.toFixed(2)) }]`,
  ],
]);


{
  const caminho = 'src/app/dados/DadosProvider.tsx';
  let texto = readFileSync(caminho, 'utf8');

  if (!texto.includes('A soma dos pagamentos está abaixo do total')) {
    const padrao = /async function finalizarVenda\([^)]*\)\s*\{/;

    if (!padrao.test(texto)) {
      console.error('Função finalizarVenda não encontrada.');
      process.exit(1);
    }

    texto = texto.replace(padrao, (trecho) => `${trecho}
    if (pagamentos.length > 0) {
      const somaPagamentos = pagamentos.reduce((acc, item) => acc + Number(item.amount || 0), 0);

      if (somaPagamentos + 0.01 < totalCarrinho) {
        setErroPdv("A soma dos pagamentos está abaixo do total da venda.");
        return;
      }
    }
`);

    writeFileSync(caminho, texto);
    console.log('Atualizado: bloqueio de soma incompleta');
  }
}
