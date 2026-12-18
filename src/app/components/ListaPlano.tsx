import { LIMITES, ORDEM, RECURSOS, type Plano as PlanoId } from "../lib/planos";

export type PlanoCard = {
  id: string;
  nome: string;
  limite_operadores: number | null;
};

const AREAS: Record<string, string> = {
  dash: "Dashboard",
  rel: "Relatórios",
  pdv: "PDV",
  cli: "Clientes",
  prod: "Produtos",
  catalogo: "Catálogo online",
  equipe: "Equipe e segurança",
  integ: "Integrações",
  caixa: "Caixa",
  agenda: "Agenda",
  comissoes: "Comissões",
  estoque: "Estoque",
};

const BASE_ESSENCIAL: [string, string[]][] = [
  [
    "Operação básica",
    [
      "Cadastro de produtos, categorias e variações",
      "Caixa: abertura, fechamento e sangria",
      "Verificação em duas etapas",
    ],
  ],
];

function recursosNovos(id: PlanoId): [string, string[]][] {
  const grupos = new Map<string, string[]>();

  for (const [chave, info] of Object.entries(RECURSOS)) {
    if (info.plano !== id) continue;

    const area = AREAS[chave.split(".")[0]] ?? "Outros";

    grupos.set(area, [...(grupos.get(area) ?? []), info.nome]);
  }

  const lista = [...grupos.entries()];

  return id === "essencial" ? [...BASE_ESSENCIAL, ...lista] : lista;
}

function quantidade(valor: number | null) {
  return valor === null ? "ilimitados" : valor.toLocaleString("pt-BR");
}

export default function ListaPlano({ plano, planos }: { plano: PlanoCard; planos: PlanoCard[] }) {
  const id = plano.id as PlanoId;
  const posicao = ORDEM.indexOf(id);

  if (posicao < 0) {
    return (
      <div className="mt-4 flex-1">
        <ul className="space-y-2 text-sm text-slate-700">
          <li>Suporte por WhatsApp</li>
        </ul>
      </div>
    );
  }

  const anterior = posicao > 0 ? planos.find((item) => item.id === ORDEM[posicao - 1]) : undefined;
  const grupos = recursosNovos(id);
  const total = grupos.reduce((soma, [, itens]) => soma + itens.length, 0);
  const produtos = LIMITES.produtos[id];
  const clientes = LIMITES.clientes[id];
  const fotos = LIMITES.fotosPorProduto[id];

  const equipe =
    plano.limite_operadores === null
      ? "Equipe ilimitada"
      : plano.limite_operadores === 1
        ? "1 membro de equipe além do dono"
        : plano.limite_operadores + " membros de equipe além do dono";

  const limites =
    produtos === null && clientes === null
      ? "Produtos e clientes ilimitados"
      : "Até " + quantidade(produtos) + " produtos e " + quantidade(clientes) + " clientes";

  return (
    <div className="mt-4 flex-1">
      <ul className="space-y-2 text-sm text-slate-700">
        {anterior ? <li className="font-semibold text-purple-700">+ Tudo do plano {anterior.nome}</li> : null}
        <li>{equipe}</li>
        <li>{limites}</li>
        <li>{fotos} fotos por produto</li>
        {id === "essencial" ? <li>Relatórios dos últimos 12 meses</li> : null}
        {id === "pro" ? <li>Histórico completo nos relatórios</li> : null}
        {id === "essencial" ? <li>Precificação pela margem real</li> : null}
        <li className={id === "scale" ? "font-semibold text-purple-700" : undefined}>
          {id === "essencial"
            ? "Suporte por WhatsApp"
            : id === "pro"
              ? "Suporte por WhatsApp com prioridade"
              : "Suporte por WhatsApp com prioridade máxima: seu atendimento fura a fila"}
        </li>
      </ul>

      {total > 0 ? (
        <details className="mt-4 rounded-2xl bg-slate-50 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
            {anterior ? "Ver os " + total + " recursos novos" : "Ver o que está incluído (" + total + ")"}
          </summary>
          <div className="mt-3 space-y-3">
            {grupos.map(([area, itens]) => (
              <div key={area}>
                <p className="text-xs font-semibold uppercase text-slate-500">{area}</p>
                <ul className="mt-1 space-y-1 text-xs text-slate-700">
                  {itens.map((nome) => (
                    <li key={area + nome}>• {nome}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
