"use client";

type Props = {
  pagina: number;
  total: number;
  porPagina: number;
  aoMudar: (pagina: number) => void;
};

function numerosVisiveis(atual: number, ultima: number) {
  const base = new Set([1, ultima, atual - 1, atual, atual + 1]);
  const lista = Array.from(base)
    .filter((numero) => numero >= 1 && numero <= ultima)
    .sort((a, b) => a - b);
  const itens: (number | "...")[] = [];

  lista.forEach((numero, indice) => {
    if (indice > 0 && numero - lista[indice - 1] > 1) itens.push("...");
    itens.push(numero);
  });

  return itens;
}

export default function Paginacao({ pagina, total, porPagina, aoMudar }: Props) {
  const ultima = Math.max(1, Math.ceil(total / porPagina));

  if (total <= porPagina) return null;

  const inicio = (pagina - 1) * porPagina + 1;
  const fim = Math.min(total, pagina * porPagina);
  const botao =
    "h-9 min-w-9 rounded-lg px-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav
      aria-label="Paginação"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"
    >
      <p className="text-xs text-slate-500">
        Mostrando {inicio}–{fim} de {total}
      </p>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => aoMudar(pagina - 1)}
          disabled={pagina <= 1}
          className={botao + " bg-slate-100 text-slate-700 hover:bg-slate-200"}
        >
          Anterior
        </button>

        {numerosVisiveis(pagina, ultima).map((item, indice) =>
          item === "..." ? (
            <span key={"p" + indice} className="px-1 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => aoMudar(item)}
              aria-current={item === pagina ? "page" : undefined}
              className={
                botao +
                (item === pagina
                  ? " bg-purple-600 text-white"
                  : " bg-slate-100 text-slate-700 hover:bg-slate-200")
              }
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => aoMudar(pagina + 1)}
          disabled={pagina >= ultima}
          className={botao + " bg-slate-100 text-slate-700 hover:bg-slate-200"}
        >
          Próxima
        </button>
      </div>
    </nav>
  );
}
