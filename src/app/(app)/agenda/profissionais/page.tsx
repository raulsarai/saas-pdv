"use client";

import { useEffect, useMemo, useState } from "react";
import { classeInput } from "../../../lib/dominio";
import { confirmar } from "../../../lib/dialogo";
import { moeda } from "../../../lib/relatorios";
import { useAgendaTermos } from "../../../lib/useAgendaTermos";

type Faixa = { weekday: number; start: string; end: string };
type Atende = { serviceId: string; priceOverride: number | null; durationOverride: number | null; commissionPct: number | null };

type Profissional = {
  id?: string;
  memberUserId: string | null;
  name: string;
  roleTitle: string;
  bio: string;
  photoUrl: string;
  color: string;
  phone: string;
  email: string;
  acceptsOnline: boolean;
  active: boolean;
  services: Atende[];
  hours: Faixa[];
};

type Membro = { userId: string; email: string; role: "owner" | "manager" | "cashier" };
type Servico = { id: string; name: string; price: number; durationMin: number; active: boolean };
type Bloqueio = { id: string; professionalId: string | null; startsAt: string; endsAt: string; reason: string };

const dias = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const papeis = { owner: "Proprietário", manager: "Gerente", cashier: "Funcionário" } as const;
const secao = "min-w-0 rounded-3xl bg-white p-6 shadow-sm";
const rotuloCampo = "grid gap-1 text-sm font-medium text-slate-700";

const modelo = (): Profissional => ({
  memberUserId: null,
  name: "",
  roleTitle: "",
  bio: "",
  photoUrl: "",
  color: "#9333ea",
  phone: "",
  email: "",
  acceptsOnline: true,
  active: true,
  services: [],
  hours: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: "09:00", end: "18:00" })),
});

const formatarData = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

const numeroOuNulo = (valor: string) => {
  if (valor.trim() === "") return null;

  const numero = Number(valor.replace(",", "."));

  return Number.isNaN(numero) || numero < 0 ? null : numero;
};

export default function ProfissionaisPage() {
  const termos = useAgendaTermos();
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [versao, setVersao] = useState(0);
  const [editando, setEditando] = useState<Profissional | null>(null);
  const [mostrarArquivados, setMostrarArquivados] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [novoBloqueio, setNovoBloqueio] = useState({ professionalId: "", inicio: "", fim: "", motivo: "" });

  useEffect(() => {
    let cancelado = false;

    Promise.all([
      fetch("/api/v1/agenda/professionals", { cache: "no-store" }),
      fetch("/api/v1/agenda/services", { cache: "no-store" }),
      fetch("/api/v1/agenda/blocks", { cache: "no-store" }),
    ])
      .then(async ([respostaProf, respostaServ, respostaBloq]) => {
        const corpoProf = await respostaProf.json().catch(() => null);
        const corpoServ = await respostaServ.json().catch(() => null);
        const corpoBloq = await respostaBloq.json().catch(() => null);

        if (!respostaProf.ok) throw new Error(corpoProf?.message ?? "Não foi possível carregar a equipe.");
        if (cancelado) return;

        setProfissionais(corpoProf.profissionais as Profissional[]);
        setMembros(corpoProf.membros as Membro[]);
        setServicos(((corpoServ?.servicos ?? []) as Servico[]).filter((item) => item.active));
        setBloqueios((corpoBloq?.bloqueios ?? []) as Bloqueio[]);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      });

    return () => {
      cancelado = true;
    };
  }, [versao]);

  async function chamar(caminho: string, metodo: "PUT" | "DELETE", corpo?: unknown, parametro = "") {
    setErro("");
    setEnviando(true);

    try {
      const resposta = await fetch(`/api/v1/agenda/${caminho}${parametro}`, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const resultado = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(resultado?.message ?? "Não foi possível concluir a operação.");
        return false;
      }

      setVersao((atual) => atual + 1);

      return true;
    } catch {
      setErro("Não foi possível concluir a operação.");
      return false;
    } finally {
      setEnviando(false);
    }
  }

  const nomeProfissional = useMemo(() => new Map(profissionais.map((item) => [item.id ?? "", item.name])), [profissionais]);
  const vinculados = useMemo(
    () => new Set(profissionais.filter((item) => item.memberUserId && item.id !== editando?.id).map((item) => item.memberUserId as string)),
    [profissionais, editando?.id],
  );
  const membroDe = (userId: string | null) => membros.find((item) => item.userId === userId);

  const lista = profissionais.filter((item) => mostrarArquivados || item.active);

  function alternarServico(serviceId: string, marcado: boolean) {
    if (!editando) return;

    setEditando({
      ...editando,
      services: marcado
        ? [...editando.services, { serviceId, priceOverride: null, durationOverride: null, commissionPct: null }]
        : editando.services.filter((item) => item.serviceId !== serviceId),
    });
  }

  function alterarAtende(serviceId: string, alteracao: Partial<Atende>) {
    if (!editando) return;

    setEditando({
      ...editando,
      services: editando.services.map((item) => (item.serviceId === serviceId ? { ...item, ...alteracao } : item)),
    });
  }

  function alterarFaixa(indice: number, alteracao: Partial<Faixa>) {
    if (!editando) return;

    setEditando({ ...editando, hours: editando.hours.map((faixa, posicao) => (posicao === indice ? { ...faixa, ...alteracao } : faixa)) });
  }

  function adicionarFaixa(weekday: number) {
    if (!editando) return;

    setEditando({ ...editando, hours: [...editando.hours, { weekday, start: "09:00", end: "18:00" }] });
  }

  function copiarSegundaParaUteis() {
    if (!editando) return;

    const segunda = editando.hours.filter((faixa) => faixa.weekday === 1);
    const outros = editando.hours.filter((faixa) => ![2, 3, 4, 5].includes(faixa.weekday));

    setEditando({
      ...editando,
      hours: [...outros, ...[2, 3, 4, 5].flatMap((weekday) => segunda.map((faixa) => ({ ...faixa, weekday })))],
    });
  }

  async function salvar() {
    if (!editando) return;

    if (!editando.name.trim()) {
      setErro("Informe o nome.");
      return;
    }

    if (await chamar("professionals", "PUT", editando)) setEditando(null);
  }

  async function arquivar(item: Profissional) {
    if (!(await confirmar(`Arquivar ${item.name}? Os horários e o histórico são mantidos, mas deixa de receber agendamentos.`))) return;

    await chamar("professionals", "DELETE", undefined, `?id=${item.id}`);
  }

  async function adicionarBloqueio() {
    if (!novoBloqueio.inicio || !novoBloqueio.fim) {
      setErro("Informe o início e o fim do bloqueio.");
      return;
    }

    const ok = await chamar("blocks", "PUT", {
      professionalId: novoBloqueio.professionalId || null,
      startsAt: `${novoBloqueio.inicio}:00-03:00`,
      endsAt: `${novoBloqueio.fim}:00-03:00`,
      reason: novoBloqueio.motivo,
    });

    if (ok) setNovoBloqueio({ professionalId: "", inicio: "", fim: "", motivo: "" });
  }

  return (
    <div className="space-y-5">
      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}

      {editando ? (
        <section key={editando.id ?? "novo"} className={secao}>
          <h2 className="text-lg font-bold text-slate-900">
            {editando.id ? "Editar" : "Novo(a)"} {termos.profissional.toLowerCase()}
          </h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className={rotuloCampo}>
              Nome *
              <input value={editando.name} onChange={(evento) => setEditando({ ...editando, name: evento.target.value })} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Especialidade ou cargo
              <input value={editando.roleTitle} onChange={(evento) => setEditando({ ...editando, roleTitle: evento.target.value })} className={classeInput} placeholder="Ex.: Cabeleireira" />
            </label>
            <label className={rotuloCampo}>
              Cor na agenda
              <input type="color" value={editando.color} onChange={(evento) => setEditando({ ...editando, color: evento.target.value })} className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 bg-white p-1" />
            </label>
            <label className={rotuloCampo}>
              Telefone
              <input value={editando.phone} onChange={(evento) => setEditando({ ...editando, phone: evento.target.value })} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              E-mail de contato
              <input value={editando.email} onChange={(evento) => setEditando({ ...editando, email: evento.target.value })} className={classeInput} />
            </label>
            <label className={rotuloCampo}>
              Foto (endereço da imagem)
              <input value={editando.photoUrl} onChange={(evento) => setEditando({ ...editando, photoUrl: evento.target.value })} className={classeInput} placeholder="https://" />
            </label>
            <label className={rotuloCampo + " sm:col-span-2 lg:col-span-3"}>
              Apresentação (aparece na página pública)
              <textarea rows={2} value={editando.bio} onChange={(evento) => setEditando({ ...editando, bio: evento.target.value })} className={classeInput} />
            </label>
          </div>

          <div className="mt-5 rounded-2xl bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-900">Acesso ao sistema</h3>
            <p className="mt-1 text-xs text-slate-500">
              Pode ser só um cadastro (aparece na agenda, mas não entra no sistema) ou estar ligado a um usuário da equipe,
              que passa a ver a própria agenda.
            </p>
            <select
              value={editando.memberUserId ?? ""}
              onChange={(evento) => setEditando({ ...editando, memberUserId: evento.target.value || null })}
              className={classeInput + " mt-3 max-w-md"}
            >
              <option value="">Sem login (apenas cadastro)</option>
              {membros
                .filter((item) => !vinculados.has(item.userId))
                .map((item) => (
                  <option key={item.userId} value={item.userId}>
                    {item.email} · {papeis[item.role]}
                  </option>
                ))}
            </select>
            {membros.length === 0 ? <p className="mt-2 text-xs text-slate-500">Cadastre usuários em Administração, Equipe para poder vincular.</p> : null}
          </div>

          <div className="mt-5">
            <h3 className="text-sm font-bold text-slate-900">Serviços que realiza</h3>
            {servicos.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Cadastre serviços na aba Serviços primeiro.</p>
            ) : (
              <div className="mt-2 grid gap-2">
                {servicos.map((servico) => {
                  const atende = editando.services.find((item) => item.serviceId === servico.id);

                  return (
                    <div key={servico.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                      <label className="flex min-w-48 flex-1 items-center gap-2 text-sm font-medium text-slate-800">
                        <input type="checkbox" checked={Boolean(atende)} onChange={(evento) => alternarServico(servico.id, evento.target.checked)} className="h-4 w-4 accent-purple-600" />
                        {servico.name}
                        <span className="text-xs font-normal text-slate-500">
                          {moeda(servico.price)} · {servico.durationMin} min
                        </span>
                      </label>
                      {atende ? (
                        <>
                          <input
                            inputMode="decimal"
                            placeholder="Preço próprio"
                            defaultValue={atende.priceOverride ?? ""}
                            onBlur={(evento) => alterarAtende(servico.id, { priceOverride: numeroOuNulo(evento.target.value) })}
                            className={classeInput + " w-32!"}
                            aria-label={"Preço próprio de " + servico.name}
                          />
                          <input
                            inputMode="decimal"
                            placeholder="Comissão (%)"
                            defaultValue={atende.commissionPct ?? ""}
                            onBlur={(evento) => {
                              const numero = numeroOuNulo(evento.target.value);

                              alterarAtende(servico.id, { commissionPct: numero === null ? null : Math.min(100, numero) });
                            }}
                            className={classeInput + " w-32!"}
                            aria-label={"Comissão própria de " + servico.name}
                          />
                          <input
                            inputMode="numeric"
                            placeholder="Duração (min)"
                            defaultValue={atende.durationOverride ?? ""}
                            onBlur={(evento) => {
                              const numero = numeroOuNulo(evento.target.value);

                              alterarAtende(servico.id, { durationOverride: numero === null ? null : Math.max(5, Math.round(numero)) });
                            }}
                            className={classeInput + " w-32!"}
                            aria-label={"Duração própria de " + servico.name}
                          />
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500">Deixe preço, duração e comissão em branco para usar os do serviço ou a regra padrão da loja.</p>
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Horário de trabalho</h3>
              <button type="button" onClick={copiarSegundaParaUteis} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                Copiar segunda para terça a sexta
              </button>
            </div>
            <div className="mt-2 grid gap-2">
              {dias.map((nome, weekday) => {
                const faixas = editando.hours.map((faixa, indice) => ({ faixa, indice })).filter((item) => item.faixa.weekday === weekday);

                return (
                  <div key={nome} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                    <span className="w-20 text-sm font-semibold text-slate-800">{nome}</span>
                    {faixas.length === 0 ? <span className="text-sm text-slate-400">Folga</span> : null}
                    {faixas.map(({ faixa, indice }) => (
                      <div key={indice} className="flex items-center gap-1">
                        <input type="time" value={faixa.start} onChange={(evento) => alterarFaixa(indice, { start: evento.target.value })} className={classeInput + " w-28!"} aria-label={`Início, ${nome}`} />
                        <span className="text-slate-500">às</span>
                        <input type="time" value={faixa.end} onChange={(evento) => alterarFaixa(indice, { end: evento.target.value })} className={classeInput + " w-28!"} aria-label={`Fim, ${nome}`} />
                        <button type="button" onClick={() => setEditando({ ...editando, hours: editando.hours.filter((_, posicao) => posicao !== indice) })} className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50" aria-label="Remover faixa">
                          Remover
                        </button>
                      </div>
                    ))}
                    <button type="button" onClick={() => adicionarFaixa(weekday)} className="ml-auto rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                      + Faixa
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">Use duas faixas no mesmo dia para marcar o intervalo de almoço (ex.: 09:00 às 12:00 e 13:00 às 18:00).</p>
          </div>

          <div className="mt-5 flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editando.acceptsOnline} onChange={(evento) => setEditando({ ...editando, acceptsOnline: evento.target.checked })} className="h-4 w-4 accent-purple-600" />
              Recebe agendamento online
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editando.active} onChange={(evento) => setEditando({ ...editando, active: evento.target.checked })} className="h-4 w-4 accent-purple-600" />
              Ativo
            </label>
          </div>

          <div className="mt-5 flex gap-2">
            <button type="button" disabled={enviando} onClick={salvar} className="rounded-xl bg-purple-600 px-5 py-2.5 font-semibold text-white hover:bg-purple-700 disabled:opacity-50">
              {enviando ? "Salvando…" : "Salvar"}
            </button>
            <button type="button" onClick={() => setEditando(null)} className="rounded-xl border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-100">
              Cancelar
            </button>
          </div>
        </section>
      ) : null}

      <section className={secao}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{termos.profissionais}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={mostrarArquivados} onChange={(evento) => setMostrarArquivados(evento.target.checked)} className="h-4 w-4 accent-purple-600" />
              Mostrar arquivados
            </label>
            <button type="button" onClick={() => setEditando(modelo())} className="rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-700">
              Adicionar
            </button>
          </div>
        </div>

        {lista.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Nenhum cadastro ainda.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((item) => {
              const membro = membroDe(item.memberUserId);

              return (
                <div key={item.id} className={"rounded-2xl border border-slate-200 p-4 " + (item.active ? "" : "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{item.name}</p>
                      <p className="truncate text-xs text-slate-500">{item.roleTitle || "—"}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className={"rounded-full px-2 py-0.5 " + (item.memberUserId ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600")}>
                      {item.memberUserId ? "Com login" : "Sem login"}
                    </span>
                    <span className="rounded-full bg-purple-100 px-2 py-0.5 text-purple-800">{item.services.length} serviço(s)</span>
                    {!item.acceptsOnline ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Só no balcão</span> : null}
                    {!item.active ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Arquivado</span> : null}
                  </div>
                  {membro ? <p className="mt-2 truncate text-xs text-slate-500">{membro.email}</p> : null}
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => setEditando({ ...item })} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200">
                      Editar
                    </button>
                    {item.active ? (
                      <button type="button" onClick={() => arquivar(item)} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                        Arquivar
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Folgas, férias e bloqueios</h2>
        <p className="mt-1 text-xs text-slate-500">Horários bloqueados não aparecem como disponíveis na agenda nem na página pública.</p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className={rotuloCampo}>
            Para
            <select value={novoBloqueio.professionalId} onChange={(evento) => setNovoBloqueio({ ...novoBloqueio, professionalId: evento.target.value })} className={classeInput}>
              <option value="">Toda a loja</option>
              {profissionais.filter((item) => item.active).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className={rotuloCampo}>
            Início
            <input type="datetime-local" value={novoBloqueio.inicio} onChange={(evento) => setNovoBloqueio({ ...novoBloqueio, inicio: evento.target.value })} className={classeInput} />
          </label>
          <label className={rotuloCampo}>
            Fim
            <input type="datetime-local" value={novoBloqueio.fim} onChange={(evento) => setNovoBloqueio({ ...novoBloqueio, fim: evento.target.value })} className={classeInput} />
          </label>
          <label className={rotuloCampo}>
            Motivo
            <input value={novoBloqueio.motivo} onChange={(evento) => setNovoBloqueio({ ...novoBloqueio, motivo: evento.target.value })} className={classeInput} placeholder="Ex.: Férias, feriado" />
          </label>
          <div className="flex items-end">
            <button type="button" disabled={enviando} onClick={adicionarBloqueio} className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
              Bloquear
            </button>
          </div>
        </div>

        {bloqueios.length > 0 ? (
          <div className="mt-4 space-y-2">
            {bloqueios.map((bloqueio) => (
              <div key={bloqueio.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="font-semibold text-slate-800">
                  {bloqueio.professionalId ? nomeProfissional.get(bloqueio.professionalId) ?? "Profissional" : "Toda a loja"}
                </span>
                <span className="text-slate-600">
                  {formatarData(bloqueio.startsAt)} até {formatarData(bloqueio.endsAt)}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-500">{bloqueio.reason}</span>
                <button type="button" onClick={() => chamar("blocks", "DELETE", undefined, `?id=${bloqueio.id}`)} className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                  Excluir
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
