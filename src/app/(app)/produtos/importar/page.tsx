"use client";

import { useMemo, useRef, useState } from "react";
import { brl } from "../../../lib/dominio";

type Linha = {
  sku: string;
  nome: string;
  retail_price?: number;
  wholesale_price?: number;
  stock?: number;
  erro?: string;
};

type Resultado = {
  atualizados: number;
  nao_encontrados: string[];
  invalidos: { sku: string; motivo: string }[];
};

function normalizar(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function numero(valor: string | undefined) {
  if (!valor) return undefined;
  const limpo = valor.replace(/[R$\s.]/g, "").replace(",", ".");
  const parsed = Number(limpo);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default function ImportarPlanilhaPage() {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [mensagem, setMensagem] = useState("");
  const entrada = useRef<HTMLInputElement>(null);

  const validas = useMemo(() => linhas.filter((item) => !item.erro), [linhas]);
  const invalidas = useMemo(() => linhas.filter((item) => item.erro), [linhas]);

  function lerArquivo(arquivo: File) {
    setMensagem("");
    setResultado(null);
    setNomeArquivo(arquivo.name);

    const leitor = new FileReader();

    leitor.onload = () => {
      const texto = String(leitor.result ?? "").replace(/\r/g, "");
      const linhasBrutas = texto.split("\n").filter((linha) => linha.trim() !== "");

      if (linhasBrutas.length < 2) {
        setMensagem("O arquivo precisa de cabeçalho e pelo menos uma linha.");
        setLinhas([]);
        return;
      }

      const separador = linhasBrutas[0].includes(";") ? ";" : ",";
      const cabecalho = linhasBrutas[0].split(separador).map((item) => normalizar(item));
      const posicao = (nomes: string[]) => cabecalho.findIndex((item) => nomes.includes(item));

      const iSku = posicao(["sku", "codigo", "cod"]);
      const iNome = posicao(["nome", "produto", "descricao"]);
      const iPreco = posicao(["preco", "preco varejo", "varejo", "retail_price"]);
      const iAtacado = posicao(["atacado", "preco atacado", "wholesale_price"]);
      const iEstoque = posicao(["estoque", "stock", "quantidade", "qtd"]);

      if (iSku < 0) {
        setMensagem("O cabeçalho precisa ter uma coluna SKU.");
        setLinhas([]);
        return;
      }

      const lidas: Linha[] = linhasBrutas.slice(1).map((linha) => {
        const colunas = linha.split(separador);
        const sku = (colunas[iSku] ?? "").trim();
        const preco = iPreco >= 0 ? numero(colunas[iPreco]) : undefined;
        const atacado = iAtacado >= 0 ? numero(colunas[iAtacado]) : undefined;
        const estoque = iEstoque >= 0 ? numero(colunas[iEstoque]) : undefined;
        const nenhumValor = preco === undefined && atacado === undefined && estoque === undefined;

        return {
          sku,
          nome: iNome >= 0 ? (colunas[iNome] ?? "").trim() : "",
          retail_price: preco,
          wholesale_price: atacado,
          stock: estoque === undefined ? undefined : Math.trunc(estoque),
          erro: !sku
            ? "SKU vazio"
            : nenhumValor
              ? "Sem preço ou estoque"
              : (preco !== undefined && preco < 0) || (estoque !== undefined && estoque < 0)
                ? "Valor negativo"
                : undefined,
        };
      });

      setLinhas(lidas);
    };

    leitor.readAsText(arquivo, "utf-8");
  }

  async function importar() {
    if (validas.length === 0) return;

    setEnviando(true);
    setMensagem("");

    try {
      const resposta = await fetch("/api/v1/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itens: validas.map(({ erro, nome, ...item }) => item) }),
      });

      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setMensagem(corpo?.message ?? "Não foi possível importar.");
        return;
      }

      setResultado(corpo as Resultado);
      setMensagem(`Importação concluída: ${corpo.atualizados} linha(s) aplicada(s).`);
    } catch {
      setMensagem("Falha de conexão ao importar.");
    } finally {
      setEnviando(false);
    }
  }

  function baixarModelo() {
    const csv = "sku,nome,preco,atacado,estoque\nABC-001,Produto exemplo,49.90,39.90,10\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-importacao.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="rounded-3xl bg-white p-5 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900">Importar preços e estoque</h1>
        <p className="mt-1 text-sm text-slate-600">
          Envie um CSV com as colunas sku, preco, atacado e estoque. Só o que estiver preenchido é
          alterado. O SKU precisa existir no catálogo.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
          >
            Escolher arquivo
          </button>
          <button
            type="button"
            onClick={baixarModelo}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Baixar modelo
          </button>
          <input
            ref={entrada}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(evento) => {
              const arquivo = evento.target.files?.[0];
              if (arquivo) lerArquivo(arquivo);
            }}
          />
        </div>

        {nomeArquivo ? (
          <p className="mt-2 text-xs text-slate-500">
            {nomeArquivo} · {validas.length} válida(s) · {invalidas.length} com erro
          </p>
        ) : null}

        {mensagem ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">{mensagem}</p>
        ) : null}
      </div>

      {linhas.length > 0 ? (
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Prévia</h2>
          <div className="mt-3 max-h-80 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-2 py-2">SKU</th>
                  <th className="px-2 py-2">Nome</th>
                  <th className="px-2 py-2">Varejo</th>
                  <th className="px-2 py-2">Atacado</th>
                  <th className="px-2 py-2">Estoque</th>
                  <th className="px-2 py-2">Situação</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((linha, indice) => (
                  <tr key={`${linha.sku}-${indice}`} className="border-t border-slate-100">
                    <td className="px-2 py-2 font-mono text-[11px]">{linha.sku || "—"}</td>
                    <td className="px-2 py-2">{linha.nome || "—"}</td>
                    <td className="px-2 py-2">
                      {linha.retail_price !== undefined ? brl.format(linha.retail_price) : "—"}
                    </td>
                    <td className="px-2 py-2">
                      {linha.wholesale_price !== undefined ? brl.format(linha.wholesale_price) : "—"}
                    </td>
                    <td className="px-2 py-2">{linha.stock ?? "—"}</td>
                    <td className={`px-2 py-2 ${linha.erro ? "text-rose-600" : "text-emerald-700"}`}>
                      {linha.erro ?? "Ok"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            disabled={enviando || validas.length === 0}
            onClick={importar}
            className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Importando..." : `Importar ${validas.length} linha(s)`}
          </button>
        </div>
      ) : null}

      {resultado ? (
        <div className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Resultado</h2>
          <p className="mt-1 text-sm text-emerald-700">{resultado.atualizados} atualizado(s).</p>

          {resultado.nao_encontrados.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs font-semibold text-amber-700">SKUs não encontrados</p>
              <p className="mt-1 break-words font-mono text-[11px] text-slate-600">
                {resultado.nao_encontrados.join(", ")}
              </p>
            </div>
          ) : null}

          {resultado.invalidos.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs font-semibold text-rose-700">Linhas inválidas</p>
              <ul className="mt-1 space-y-1 text-[11px] text-slate-600">
                {resultado.invalidos.map((item, indice) => (
                  <li key={`${item.sku}-${indice}`}>
                    {item.sku}: {item.motivo}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
