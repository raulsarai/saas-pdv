// CentralRelatorios
import Link from "next/link";

const relatorios = [
  {
    href: "/relatorios/lucro",
    titulo: "Lucro real",
    texto: "Faturamento menos custo, custos embutidos e comissões, por produto, categoria, vendedor e dia.",
  },
  {
    href: "/relatorios/vendas",
    titulo: "Vendas e pagamentos",
    texto: "Faturamento, ticket médio, formas de pagamento, vendas por dia e lista de cupons.",
  },
  {
    href: "/relatorios/estoque",
    titulo: "Estoque",
    texto: "Posição por variação, valor em estoque a custo, itens zerados e com estoque baixo.",
  },
  {
    href: "/relatorios/uso-interno",
    titulo: "Uso interno / cortesia",
    texto: "Retiradas sem cobrança, com motivo, autorizador e custo real.",
  },
  {
    href: "/relatorios/clientes",
    titulo: "Clientes",
    texto: "Ranking de compradores, ticket médio por cliente e clientes sem compra no período.",
  },
  {
    href: "/relatorios/promocoes",
    titulo: "Promoções",
    texto: "Receita, descontos, custo e margem das vendas feitas com promoção.",
  },
  {
    href: "/caixa",
    titulo: "Caixa",
    texto: "Abertura, sangrias, suprimentos e fechamento de caixa. Abre na tela de Caixa.",
  },
  {
    href: "/comissoes",
    titulo: "Comissões",
    texto: "Comissões por vendedor e pagamentos. Abre na tela de Comissões.",
  },
  {
    href: "/fidelidade",
    titulo: "Fidelidade e cashback",
    texto: "Movimentos de cashback e campanhas. Abre na tela de Fidelidade.",
  },
];

export default function CentralRelatorios() {
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {relatorios.map((item) => (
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
      ))}
    </section>
  );
}
