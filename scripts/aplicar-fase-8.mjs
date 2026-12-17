import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  if (!existsSync(arquivo + ".bak-fase8")) copyFileSync(arquivo, arquivo + ".bak-fase8");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

const novos = [
  ["caixa.por_forma", "pro", "Fechamento conferindo cada forma de pagamento"],
  ["integ.whatsapp", "scale", "WhatsApp (notificações)"],
  ["integ.pagamentos", "scale", "Pagamentos online"],
  ["integ.google_agenda", "scale", "Google Agenda"],
  ["equipe.papeis", "scale", "Papéis e permissões personalizados"],
  ["equipe.auditoria", "pro", "Auditoria"]
];

const planos = "src/app/lib/planos.ts";
let p = ler(planos);
const antes = p;

for (const [chave, plano, nome] of novos) {
  if (p.includes('"' + chave + '"')) continue;

  const uniao = /(\| "catalogo\.reserva")/;
  const mapa = /(  "catalogo\.reserva": \{[^\n]*\},\n)/;

  if (!uniao.test(p) || !mapa.test(p)) {
    console.error("Âncoras de catalogo.reserva não encontradas em planos.ts. Nada foi alterado.");
    process.exit(1);
  }

  p = p.replace(uniao, '$1\n  | "' + chave + '"');
  p = p.replace(mapa, '$1  "' + chave + '": { plano: "' + plano + '", nome: "' + nome + '" },\n');
}

if (p !== antes) gravar(planos, p);
else console.log("Já aplicado: " + planos);

const caixa = "src/app/(app)/caixa/page.tsx";
let c = ler(caixa);

if (c.includes("caixa.por_forma")) {
  console.log("Já aplicado: " + caixa);
} else {
  const passos = [
    [
      "imports",
      /import \{ confirmar \} from "\.\.\/\.\.\/lib\/dialogo";/,
      () =>
        'import { confirmar } from "../../lib/dialogo";\nimport EtiquetaPlano from "../../components/EtiquetaPlano";\nimport { usePlano } from "../../lib/usePlano";',
    ],
    [
      "hook",
      /export default function CaixaPage\(\) \{/,
      () => 'export default function CaixaPage() {\n  const { permite } = usePlano();\n  const porForma = permite("caixa.por_forma");',
    ],
    [
      "etiqueta",
      /\{forma\.rotulo\}(\s*)\{forma\.chave === "dinheiro" \? \(/,
      (m, e) =>
        '{forma.rotulo}' +
        e +
        '{forma.chave !== "dinheiro" ? <EtiquetaPlano recurso="caixa.por_forma" className="ml-2 align-middle" /> : null}' +
        e +
        '{forma.chave === "dinheiro" ? (',
    ],
    [
      "desabilitar",
      /aria-label=\{"Valor contado em " \+ forma\.rotulo\}/,
      (m) => m + '\n                        disabled={forma.chave !== "dinheiro" && !porForma}',
    ],
    [
      "estilo",
      /" text-right " \+/,
      () => '" text-right disabled:cursor-not-allowed disabled:opacity-60 " +',
    ],
  ];

  for (const [nome, padrao, troca] of passos) {
    if (!padrao.test(c)) {
      console.error("Âncora não encontrada em " + caixa + ": " + nome + ". Nada foi alterado.");
      process.exit(1);
    }

    c = c.replace(padrao, troca);
  }

  gravar(caixa, c);
}
