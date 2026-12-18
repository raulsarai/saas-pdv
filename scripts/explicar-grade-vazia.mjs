#!/usr/bin/env node
// Explica por que a disponibilidade voltou vazia.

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

editar('src/server/modules/appointments.ts', [
  [
    'sem grade no dia',
    '  if (faixas.length === 0) return { horarios: [] };',
    `  if (faixas.length === 0) {
    return { horarios: [], motivo: 'sem_grade' };
  }`,
  ],
  [
    'fora da janela',
    '  if (input.date < hoje || new Date(`${input.date}T23:59:59${OFFSET}`) > limite) return { horarios: [] };',
    `  if (input.date < hoje || new Date(\`\${input.date}T23:59:59\${OFFSET}\`) > limite) {
    return { horarios: [], motivo: 'fora_janela' };
  }`,
  ],
  [
    'retorno normal',
    '  return { horarios: [...new Set(horarios)].sort() };',
    '  return { horarios: [...new Set(horarios)].sort(), motivo: null };',
  ],
]);

editar('src/app/(app)/agenda/page.tsx', [
  [
    'aviso na tela',
    '        if (!cancelado) setHorarios((corpo?.horarios ?? []) as string[]);',
    `        if (cancelado) return;

        setHorarios((corpo?.horarios ?? []) as string[]);

        if (corpo?.motivo === 'sem_grade') {
          setErro("Este profissional não tem horário cadastrado para este dia da semana. Ajuste a grade de trabalho para liberar horários.");
        } else if (corpo?.motivo === 'fora_janela') {
          setErro("Esta data está fora da janela de agendamento configurada.");
        } else {
          setErro("");
        }`,
  ],
]);
