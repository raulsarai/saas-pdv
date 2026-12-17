import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

const arquivo = "src/app/components/Shell.tsx";

if (!existsSync(arquivo)) {
  console.error("Arquivo não encontrado: " + arquivo);
  process.exit(1);
}

let t = readFileSync(arquivo, "utf8");

if (t.includes("RECURSO_DA_ROTA")) {
  console.log("Já aplicado: " + arquivo);
  process.exit(0);
}

const mapa = `const RECURSO_DA_ROTA: Record<string, Recurso> = {
  "/clientes/inativos": "cli.inativos",
  "/fidelidade": "cli.fidelidade",
  "/comissoes": "comissoes.modulo",
  "/pedidos-catalogo": "catalogo.pedidos",
  "/agenda/servicos": "agenda.modulo",
  "/agenda/profissionais": "agenda.modulo",
  "/agenda/configuracoes": "agenda.modulo",
  "/insumos": "estoque.insumos",
  "/fornecedores": "estoque.fornecedores",
  "/compras": "estoque.compras",
  "/perdas": "estoque.perdas",
  "/promocoes": "estoque.promocoes",
  "/reposicao": "estoque.reposicao",
  "/configuracoes/papeis": "equipe.papeis",
  "/configuracoes/auditoria": "equipe.auditoria",
  "/configuracoes/whatsapp": "integ.whatsapp",
  "/configuracoes/pagamentos": "integ.pagamentos",
};

`;

const passos = [
  [
    "imports",
    /import BotaoUpgrade from "\.\/BotaoUpgrade";/,
    () =>
      'import BotaoUpgrade from "./BotaoUpgrade";\nimport EtiquetaPlano from "./EtiquetaPlano";\nimport { rotuloBloqueio, type Recurso } from "../lib/planos";',
  ],
  ["mapa", /function itemAtivo\(/, (m) => mapa + m],
  [
    "hook",
    /const \{ permite \} = usePlano\(\);/,
    () => "const { permite, carregando: carregandoPlano } = usePlano();",
  ],
  [
    "itens",
    /\{itens\.map\(\(item\) => \(\s*(<Link[\s\S]*?<\/Link>)\s*\)\)\}/,
    (m, link) =>
      `{itens.map((item) => {
                            const recurso = RECURSO_DA_ROTA[item.href];
                            const bloqueado =
                              Boolean(recurso) && !carregandoPlano && !permite(recurso);

                            if (bloqueado) {
                              return (
                                <span
                                  key={item.href}
                                  role="link"
                                  aria-disabled="true"
                                  title={rotuloBloqueio(recurso)}
                                  className="flex cursor-not-allowed items-center justify-between gap-2 px-4 py-2 text-sm font-semibold text-slate-400"
                                >
                                  {item.label}
                                  <EtiquetaPlano recurso={recurso} />
                                </span>
                              );
                            }

                            return (
                              ${link}
                            );
                          })}`,
  ],
];

for (const [nome, padrao, troca] of passos) {
  if (!padrao.test(t)) {
    console.error("Âncora não encontrada em " + arquivo + ": " + nome + ". Nada foi alterado.");
    process.exit(1);
  }

  t = t.replace(padrao, troca);
}

copyFileSync(arquivo, arquivo + ".bak-menu");
writeFileSync(arquivo, t);
console.log("Atualizado: " + arquivo);
