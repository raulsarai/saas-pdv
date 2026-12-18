"use client";

// Gráficos sem dependências externas (SVG e HTML), no tom neutro do painel.

export const PALETA = ["#e4e4e7", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#2dd4bf", "#f97316", "#a1a1aa", "#71717a", "#d4d4d8"];

export const numero = (valor: number | null | undefined) => (valor === null || valor === undefined ? "—" : valor.toLocaleString("pt-BR"));

export const porcento = (valor: number | null | undefined) =>
  valor === null || valor === undefined ? "—" : valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

export const moeda = (valor: number | null | undefined) =>
  valor === null || valor === undefined ? "—" : valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type ItemBarra = { nome: string; valor: number; detalhe?: string };

export function Barras({ itens, formato = numero, cor = "#e4e4e7" }: { itens: ItemBarra[]; formato?: (n: number) => string; cor?: string }) {
  const maximo = Math.max(1, ...itens.map((item) => item.valor));

  if (itens.length === 0) return <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p>;

  return (
    <ul className="space-y-2">
      {itens.map((item) => (
        <li key={item.nome} className="text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-medium text-slate-800">{item.nome}</span>
            <span className="shrink-0 text-slate-600">
              {formato(item.valor)}
              {item.detalhe ? <span className="ml-1 text-slate-500">{item.detalhe}</span> : null}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-200">
            <div className="h-2 rounded-full" style={{ width: Math.max(2, (item.valor / maximo) * 100) + "%", backgroundColor: cor }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BarrasDuplas({
  itens,
  rotuloA,
  rotuloB,
}: {
  itens: { nome: string; a: number; b: number }[];
  rotuloA: string;
  rotuloB: string;
}) {
  const maximo = Math.max(1, ...itens.map((item) => Math.max(item.a, item.b)));

  if (itens.length === 0) return <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p>;

  return (
    <div>
      <div className="mb-2 flex gap-4 text-[11px] text-slate-600">
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: PALETA[0] }} />
          {rotuloA}
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: PALETA[1] }} />
          {rotuloB}
        </span>
      </div>
      <ul className="space-y-3">
        {itens.map((item) => (
          <li key={item.nome} className="text-xs">
            <p className="truncate font-medium text-slate-800">{item.nome}</p>
            {[
              { valor: item.a, cor: PALETA[0] },
              { valor: item.b, cor: PALETA[1] },
            ].map((barra, indice) => (
              <div key={indice} className="mt-1 flex items-center gap-2">
                <div className="h-2 flex-1 rounded-full bg-slate-200">
                  <div
                    className="h-2 rounded-full"
                    style={{ width: Math.max(barra.valor > 0 ? 2 : 0, (barra.valor / maximo) * 100) + "%", backgroundColor: barra.cor }}
                  />
                </div>
                <span className="w-6 text-right text-slate-600">{barra.valor}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Rosca({ fatias }: { fatias: { nome: string; valor: number }[] }) {
  const total = fatias.reduce((soma, fatia) => soma + fatia.valor, 0);

  if (total === 0) return <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p>;

  const raio = 42;
  const circunferencia = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0 -rotate-90" role="img" aria-label="Distribuição">
        <circle cx="60" cy="60" r={raio} fill="none" stroke="#27272a" strokeWidth="16" />
        {fatias.map((fatia, indice) => {
          const comprimento = (fatia.valor / total) * circunferencia;
          const deslocamento = -acumulado;

          acumulado += comprimento;

          return (
            <circle
              key={fatia.nome}
              cx="60"
              cy="60"
              r={raio}
              fill="none"
              stroke={PALETA[indice % PALETA.length]}
              strokeWidth="16"
              strokeDasharray={comprimento + " " + (circunferencia - comprimento)}
              strokeDashoffset={deslocamento}
            />
          );
        })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs">
        {fatias.map((fatia, indice) => (
          <li key={fatia.nome} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <i className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: PALETA[indice % PALETA.length] }} />
              <span className="truncate text-slate-800">{fatia.nome}</span>
            </span>
            <span className="shrink-0 text-slate-600">
              {fatia.valor} · {porcento((fatia.valor / total) * 100)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SerieTemporal({ pontos }: { pontos: { rotulo: string; leads: number; convertidos: number }[] }) {
  if (pontos.length < 2) return <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p>;

  const largura = 640;
  const altura = 170;
  const margem = 8;
  const maximo = Math.max(1, ...pontos.map((p) => p.leads));
  const x = (indice: number) => margem + (indice / (pontos.length - 1)) * (largura - margem * 2);
  const y = (valor: number) => altura - 20 - (valor / maximo) * (altura - 36);

  const linhaLeads = pontos.map((p, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(p.leads).toFixed(1)).join(" ");
  const area = linhaLeads + " L" + x(pontos.length - 1).toFixed(1) + " " + (altura - 20) + " L" + x(0).toFixed(1) + " " + (altura - 20) + " Z";
  const linhaConv = pontos.map((p, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(p.convertidos).toFixed(1)).join(" ");

  const formatar = (rotulo: string) => rotulo.slice(8, 10) + "/" + rotulo.slice(5, 7);

  return (
    <div>
      <div className="mb-1 flex gap-4 text-[11px] text-slate-600">
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: PALETA[1] }} />
          Leads
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: PALETA[2] }} />
          Assinantes
        </span>
      </div>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="h-44 w-full" preserveAspectRatio="none" role="img" aria-label="Leads por período">
        <line x1={margem} x2={largura - margem} y1={altura - 20} y2={altura - 20} stroke="#3f3f46" />
        <path d={area} fill={PALETA[1]} opacity="0.15" />
        <path d={linhaLeads} fill="none" stroke={PALETA[1]} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d={linhaConv} fill="none" stroke={PALETA[2]} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>{formatar(pontos[0].rotulo)}</span>
        <span>pico de {maximo} no período</span>
        <span>{formatar(pontos[pontos.length - 1].rotulo)}</span>
      </p>
    </div>
  );
}

export function Funil({ etapas }: { etapas: { etapa: string; valor: number | null; de_anterior: number | null }[] }) {
  const maximo = Math.max(1, ...etapas.map((e) => e.valor ?? 0));

  return (
    <ul className="space-y-2">
      {etapas.map((etapa, indice) => (
        <li key={etapa.etapa}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium text-slate-800">{etapa.etapa}</span>
            <span className="text-slate-600">
              {etapa.valor === null ? "sem rastreio" : numero(etapa.valor)}
              {indice > 0 && etapa.de_anterior !== null ? (
                <span className="ml-2 text-slate-500">{porcento(etapa.de_anterior)} da etapa anterior</span>
              ) : null}
            </span>
          </div>
          <div className="mt-1 h-5 rounded bg-slate-200">
            {etapa.valor !== null ? (
              <div
                className="h-5 rounded"
                style={{ width: Math.max(1.5, (etapa.valor / maximo) * 100) + "%", backgroundColor: PALETA[indice % PALETA.length], opacity: 0.85 }}
              />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function MapaDeCalor({ matriz }: { matriz: number[][] }) {
  const maximo = Math.max(1, ...matriz.flat());

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]">
        <div className="ml-9 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5 text-[9px] text-slate-500">
          {Array.from({ length: 24 }, (_, hora) => (
            <span key={hora} className="text-center">
              {hora % 3 === 0 ? hora : ""}
            </span>
          ))}
        </div>
        {matriz.map((linha, dia) => (
          <div key={dia} className="mt-0.5 flex items-center gap-1">
            <span className="w-8 shrink-0 text-[10px] text-slate-500">{DIAS[dia]}</span>
            <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5">
              {linha.map((valor, hora) => (
                <div
                  key={hora}
                  title={`${DIAS[dia]}, ${hora}h: ${valor} lead(s)`}
                  className="h-5 rounded-sm"
                  style={{ backgroundColor: valor === 0 ? "#1b1b1f" : `rgba(56, 189, 248, ${0.2 + (valor / maximo) * 0.8})` }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export type GrupoLinha = {
  nome: string;
  leads: number;
  cadastros: number;
  ativaram: number;
  convertidos: number;
  conversao: number | null;
  mrr: number;
  telefone_pct: number | null;
};

export function TabelaGrupos({ titulo, linhas, vazio = "—" }: { titulo: string; linhas: GrupoLinha[]; vazio?: string }) {
  if (linhas.length === 0) return <p className="py-4 text-center text-sm text-slate-500">Sem dados no período.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-2">{titulo}</th>
            <th className="py-2 pr-2 text-right">Leads</th>
            <th className="py-2 pr-2 text-right">Contas</th>
            <th className="py-2 pr-2 text-right">Ativaram</th>
            <th className="py-2 pr-2 text-right">Assinantes</th>
            <th className="py-2 pr-2 text-right">Conversão</th>
            <th className="py-2 text-right">MRR est.</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={linha.nome} className="border-b border-slate-100 last:border-0">
              <td className="max-w-[220px] truncate py-2 pr-2 font-medium text-slate-900">{linha.nome || vazio}</td>
              <td className="py-2 pr-2 text-right text-slate-800">{linha.leads}</td>
              <td className="py-2 pr-2 text-right text-slate-800">{linha.cadastros}</td>
              <td className="py-2 pr-2 text-right text-slate-800">{linha.ativaram}</td>
              <td className="py-2 pr-2 text-right text-slate-800">{linha.convertidos}</td>
              <td className="py-2 pr-2 text-right text-slate-800">{porcento(linha.conversao)}</td>
              <td className="py-2 text-right font-semibold text-slate-900">{moeda(linha.mrr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
