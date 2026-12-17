"use client";

import Link from "next/link";
import { usePlano } from "../../lib/usePlano";
import { NOME_PLANO, planoDoRecurso, type Recurso } from "../../lib/planos";

type Item = { href: string; titulo: string; texto: string; recurso: Recurso };

const relatorios: Item[] = [
  { href: "/relatorios/lucro", titulo: "Lucro real", texto: "Faturamento menos custo, custos embutidos e comissões, por produto, categoria, vendedor e dia.", recurso: "rel.lucro" },
  { href: "/relatorios/vendas", titulo: "Vendas e pagamentos", texto: "Faturamento, ticket médio, formas de pagamento, vendas por dia e lista de cupons.", recurso: "rel.vendas" },
  { href: "/relatorios/estoque", titulo: "Estoque", texto: "Posição por variação, valor em estoque a custo, itens zerados e com estoque baixo.", recurso: "rel.estoque" },
  { href: "/relatorios/reposicao", titulo: "Sugestão de compra", texto: "Reposição calculada por giro e cobertura em dias para evitar ruptura de estoque.", recurso: "rel.reposicao" },
  { href: "/relatorios/curva-abc", titulo: "Curva ABC", texto: "Classificação dos produtos que mais concentram faturamento e giro no período.", recurso: "rel.curva_abc" },
  { href: "/relatorios/cmv", titulo: "CMV", texto: "Custo das mercadorias vendidas agrupado por produto, categoria e período.", recurso: "rel.cmv" },
  { href: "/relatorios/perdas", titulo: "Perdas de estoque", texto: "Avarias, vencimentos e quebras registradas com custo total de perda.", recurso: "rel.perdas" },
  { href: "/relatorios/cancelamentos", titulo: "Cancelamentos", texto: "Vendas canceladas no período, motivos registrados e impacto no faturamento.", recurso: "rel.cancelamentos" },
  { href: "/relatorios/uso-interno", titulo: "Uso interno / cortesia", texto: "Retiradas sem cobrança, com motivo, autorizador e custo real.", recurso: "rel.uso_interno" },
  { href: "/relatorios/clientes", titulo: "Clientes", texto: "Ranking de compradores, ticket médio por cliente e clientes sem compra no período.", recurso: "rel.clientes" },
  { href: "/relatorios/promocoes", titulo: "Promoções", texto: "Receita, descontos, custo e margem das vendas feitas com promoção.", recurso: "rel.promocoes" },
  { href: "/relatorios/caixa", titulo: "Fechamentos de caixa", texto: "Histórico de sessões fechadas, conferência por forma de pagamento e quebras.", recurso: "rel.caixa" },
  { href: "/comissoes", titulo: "Comissões", texto: "Comissões por vendedor e profissional, extrato exportável e pagamentos.", recurso: "rel.comissoes" },
  { href: "/fidelidade", titulo: "Fidelidade e cashback", texto: "Movimentos de cashback e campanhas. Abre na tela de Fidelidade.", recurso: "rel.fidelidade" },
];

export default function CentralRelatorios() {
  const { permite } = usePlano();

  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {relatorios.map((item) => {
        if (!permite(item.recurso)) {
          const plano = planoDoRecurso(item.recurso);

          return (
            <div
              key={item.href}
              aria-disabled="true"
              className="group relative cursor-not-allowed rounded-3xl border border-dashed border-slate-300 bg-white/60 p-6"
            >
              <span className="pointer-events-none absolute -top-3 left-6 z-10 hidden rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white shadow-lg group-hover:block">
                Disponível no plano {NOME_PLANO[plano]}
              </span>

              <h2 className="text-base font-bold text-slate-400">{item.titulo}</h2>
              <p className="mt-2 text-sm text-slate-400">{item.texto}</p>
              <span className="mt-4 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                Disponível no plano {NOME_PLANO[plano]}
              </span>
            </div>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-purple-300 hover:shadow-md"
          >
            <h2 className="text-base font-bold text-slate-900 group-hover:text-purple-700">
              {item.titulo}
            </h2>
            <p className="mt-2 text-sm text-slate-500">{item.texto}</p>
            <span className="mt-4 inline-block text-xs font-semibold text-purple-700">
              Abrir →
            </span>
          </Link>
        );
      })}
    </section>
  );
}
