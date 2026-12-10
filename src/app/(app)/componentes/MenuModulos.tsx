"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const operacao = [
  { href: "/dashboard", rotulo: "Dashboard" },
  { href: "/pdv", rotulo: "PDV" },
  { href: "/caixa", rotulo: "Caixa" },
  { href: "/relatorios", rotulo: "Relatórios" },
];

const cadastros = [
  { href: "/produtos", rotulo: "Produtos" },
  { href: "/categorias", rotulo: "Categorias" },
  { href: "/fornecedores", rotulo: "Fornecedores" },
  { href: "/clientes", rotulo: "Clientes" },
];

const administracao = [
  { href: "/configuracoes", rotulo: "Configurações" },
  { href: "/configuracoes/equipe", rotulo: "Equipe" },
  { href: "/configuracoes/auditoria", rotulo: "Auditoria" },
  { href: "/configuracoes/seguranca", rotulo: "Segurança" },
];

const grupos = [
  { titulo: "Operação", itens: operacao },
  { titulo: "Cadastros", itens: cadastros },
  { titulo: "Administração", itens: administracao },
];

export default function MenuModulos() {
  const caminho = usePathname();

  return (
    <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white px-3 py-2 shadow-sm">
      {grupos.map((grupo) => (
        <div key={grupo.titulo} className="flex flex-wrap items-center gap-1">
          <span className="mr-1 hidden text-[10px] font-bold uppercase tracking-wide text-slate-400 sm:inline">
            {grupo.titulo}
          </span>

          {grupo.itens.map((item) => {
            const ativo =
              caminho === item.href ||
              (item.href !== "/configuracoes" && caminho.startsWith(`${item.href}/`));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  ativo
                    ? "bg-purple-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {item.rotulo}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
