"use client";

import { useEffect, useMemo, useState } from "react";

type Servico = { id: string; categoryId: string | null; nome: string; descricao: string; duracao: number; preco: number; modalidade: string };
type Profissional = { id: string; nome: string; cargo: string; bio: string; foto: string; cor: string; servicos: { serviceId: string; preco: number | null }[] };
type Categoria = { id: string; name: string };
type Loja = { nome: string; logo: string; endereco: string; telefone: string; boasVindas: string };

const FUSO = "America/Sao_Paulo";
const campo = "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-purple-500";

const moeda = (valor: number) => valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: FUSO });

function somarDias(iso: string, dias: number) {
  const data = new Date(iso + "T12:00:00-03:00");
  data.setDate(data.getDate() + dias);
  return data.toLocaleDateString("en-CA", { timeZone: FUSO });
}

function duracaoTexto(minutos: number) {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

function dataLonga(iso: string) {
  return new Date(iso + "T12:00:00-03:00").toLocaleDateString("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}

function linkGoogle(inicioIso: string, fimIso: string, titulo: string, local: string) {
  const formato = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    "&text=" + encodeURIComponent(titulo) +
    "&dates=" + formato(inicioIso) + "/" + formato(fimIso) +
    "&location=" + encodeURIComponent(local)
  );
}

export default function AgendamentoPublico({
  slug,
  loja,
  categorias,
  servicos,
  profissionais,
}: {
  slug: string;
  loja: Loja;
  categorias: Categoria[];
  servicos: Servico[];
  profissionais: Profissional[];
}) {
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [profissional, setProfissional] = useState("");
  const [data, setData] = useState(hoje());
  const [horarios, setHorarios] = useState<string[] | null>(null);
  const [hora, setHora] = useState("");
  const [cliente, setCliente] = useState({ nome: "", telefone: "", email: "", observacoes: "", consent: false, website: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState<{ token: string; inicio: string; fim: string; status: string } | null>(null);

  const escolhidos = useMemo(
    () => selecionados.map((id) => servicos.find((item) => item.id === id)).filter(Boolean) as Servico[],
    [selecionados, servicos],
  );

  const total = escolhidos.reduce((soma, item) => soma + item.preco, 0);
  const duracao = escolhidos.reduce((soma, item) => soma + item.duracao, 0);

  const disponiveis = profissionais.filter((item) =>
    selecionados.every((id) => item.servicos.some((servico) => servico.serviceId === id)),
  );

  useEffect(() => {
    const aindaAtende = profissionais.some(
      (item) =>
        item.id === profissional &&
        selecionados.every((id) => item.servicos.some((servico) => servico.serviceId === id)),
    );

    if (profissional && !aindaAtende) setProfissional("");
    setHora("");
  }, [selecionados.join(","), profissional, profissionais]);

  useEffect(() => {
    if (!profissional || selecionados.length === 0 || !data) {
      setHorarios(null);
      return;
    }

    let cancelado = false;
    setHorarios(null);
    setHora("");

    fetch(`/api/public/agenda/${slug}/availability?date=${data}&professionalId=${profissional}&serviceIds=${selecionados.join(",")}`)
      .then((resposta) => resposta.json())
      .then((corpo) => {
        if (!cancelado) setHorarios((corpo?.horarios ?? []) as string[]);
      })
      .catch(() => {
        if (!cancelado) setHorarios([]);
      });

    return () => {
      cancelado = true;
    };
  }, [slug, profissional, selecionados.join(","), data]);

  function alternarServico(id: string) {
    setSelecionados((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]));
    setSucesso(null);
    setErro("");
  }

  async function confirmar() {
    setErro("");

    if (selecionados.length === 0 || !profissional || !hora) {
      setErro("Escolha o serviço, o profissional e o horário.");
      return;
    }

    if (cliente.nome.trim().length < 2 || cliente.telefone.replace(/\D/g, "").length < 10) {
      setErro("Informe seu nome e um WhatsApp com DDD.");
      return;
    }

    if (!cliente.consent) {
      setErro("É preciso aceitar o uso dos dados para concluir o agendamento.");
      return;
    }

    setEnviando(true);

    try {
      const resposta = await fetch(`/api/public/agenda/${slug}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: cliente.nome.trim(),
          customerPhone: cliente.telefone,
          customerEmail: cliente.email.trim(),
          serviceIds: selecionados,
          professionalId: profissional,
          date: data,
          time: hora,
          notes: cliente.observacoes,
          consent: true,
          website: cliente.website,
        }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) {
        setErro(corpo?.message ?? "Não foi possível concluir o agendamento.");
        return;
      }

      setSucesso({ token: corpo.token, inicio: corpo.inicio, fim: corpo.fim, status: corpo.status });
    } catch {
      setErro("Não foi possível concluir o agendamento.");
    } finally {
      setEnviando(false);
    }
  }

  if (sucesso) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-lg rounded-3xl bg-white p-7 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
            {sucesso.status === "pending" ? "Pedido enviado" : "Agendamento confirmado"}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {sucesso.status === "pending" ? "Aguarde a confirmação" : "Tudo certo!"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {cliente.nome}, seu horário em {loja.nome} está reservado para {dataLonga(data)} às {hora}.
          </p>

          <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">{escolhidos.map((item) => item.nome).join(" + ")}</p>
            <p className="mt-1">{profissionais.find((item) => item.id === profissional)?.nome}</p>
            <p className="mt-1">{duracaoTexto(duracao)} · {moeda(total)}</p>
          </div>

          <div className="mt-5 grid gap-2">
            <a
              href={linkGoogle(sucesso.inicio, sucesso.fim, `${escolhidos.map((item) => item.nome).join(" + ")} - ${loja.nome}`, loja.endereco)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-slate-700"
            >
              Adicionar ao Google Agenda
            </a>
            <a href={`/agendamento/${sucesso.token}`} className="rounded-xl border border-slate-300 px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Gerenciar meu agendamento
            </a>
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Guarde o link de gerenciamento. Por ele você remarca ou cancela dentro do prazo permitido.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            {loja.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={loja.logo} alt={loja.nome} className="h-12 w-12 rounded-xl object-cover" />
            ) : null}
            <div>
              <h1 className="text-xl font-bold text-slate-900">{loja.nome}</h1>
              <p className="text-xs text-slate-500">{loja.endereco || "Agendamento online"}</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-600">{loja.boasVindas || "Escolha o serviço e o melhor horário para você."}</p>
        </header>

        {erro ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}

        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">1. Escolha o serviço</h2>
          <div className="mt-3 space-y-4">
            {categorias.map((categoria) => {
              const lista = servicos.filter((item) => item.categoryId === categoria.id);

              if (lista.length === 0) return null;

              return (
                <div key={categoria.id}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{categoria.name}</p>
                  <div className="mt-2 grid gap-2">
                    {lista.map((servico) => {
                      const marcado = selecionados.includes(servico.id);

                      return (
                        <button
                          key={servico.id}
                          type="button"
                          onClick={() => alternarServico(servico.id)}
                          className={
                            "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition " +
                            (marcado ? "border-purple-500 bg-purple-50" : "border-slate-200 hover:border-purple-300")
                          }
                        >
                          <span>
                            <span className="block text-sm font-semibold text-slate-900">{servico.nome}</span>
                            <span className="block text-xs text-slate-500">
                              {duracaoTexto(servico.duracao)}
                              {servico.modalidade === "online" ? " · online" : servico.modalidade === "home" ? " · no seu endereço" : ""}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-bold text-slate-900">{moeda(servico.preco)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {servicos.filter((item) => !item.categoryId).length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Outros serviços</p>
                <div className="mt-2 grid gap-2">
                  {servicos
                    .filter((item) => !item.categoryId)
                    .map((servico) => {
                      const marcado = selecionados.includes(servico.id);

                      return (
                        <button
                          key={servico.id}
                          type="button"
                          onClick={() => alternarServico(servico.id)}
                          className={
                            "flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition " +
                            (marcado ? "border-purple-500 bg-purple-50" : "border-slate-200 hover:border-purple-300")
                          }
                        >
                          <span>
                            <span className="block text-sm font-semibold text-slate-900">{servico.nome}</span>
                            <span className="block text-xs text-slate-500">{duracaoTexto(servico.duracao)}</span>
                          </span>
                          <span className="shrink-0 text-sm font-bold text-slate-900">{moeda(servico.preco)}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : null}

            {servicos.length === 0 ? <p className="text-sm text-slate-500">Nenhum serviço disponível para agendamento online.</p> : null}
          </div>

          {escolhidos.length > 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Selecionado: {escolhidos.map((item) => item.nome).join(" + ")} · {duracaoTexto(duracao)} · {moeda(total)}
            </p>
          ) : null}
        </section>

        {selecionados.length > 0 ? (
          <section className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">2. Escolha o profissional</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {disponiveis.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setProfissional(item.id)}
                  className={
                    "flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition " +
                    (profissional === item.id ? "border-purple-500 bg-purple-50" : "border-slate-200 hover:border-purple-300")
                  }
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: item.cor }}>
                    {item.nome.slice(0, 1).toUpperCase()}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{item.nome}</span>
                    <span className="block text-xs text-slate-500">{item.cargo || "Profissional"}</span>
                  </span>
                </button>
              ))}
            </div>
            {disponiveis.length === 0 ? <p className="mt-2 text-sm text-amber-700">Nenhum profissional disponível para esta combinação.</p> : null}
          </section>
        ) : null}

        {profissional ? (
          <section className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">3. Escolha o dia e o horário</h2>
            <input
              type="date"
              min={hoje()}
              max={somarDias(hoje(), 90)}
              value={data}
              onChange={(evento) => setData(evento.target.value)}
              className={campo + " mt-3 max-w-xs"}
            />
            <p className="mt-2 text-xs capitalize text-slate-500">{dataLonga(data)}</p>

            <div className="mt-3">
              {horarios === null ? (
                <p className="text-sm text-slate-500">Conferindo horários…</p>
              ) : horarios.length === 0 ? (
                <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Nenhum horário livre neste dia. Tente outra data.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {horarios.map((horario) => (
                    <button
                      key={horario}
                      type="button"
                      onClick={() => setHora(horario)}
                      className={
                        "rounded-xl px-4 py-2 text-sm font-semibold " +
                        (hora === horario ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                      }
                    >
                      {horario}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {hora ? (
          <section className="rounded-3xl bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">4. Seus dados</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Nome completo *
                <input value={cliente.nome} onChange={(evento) => setCliente({ ...cliente, nome: evento.target.value })} className={campo} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                WhatsApp com DDD *
                <input inputMode="tel" value={cliente.telefone} onChange={(evento) => setCliente({ ...cliente, telefone: evento.target.value })} className={campo} placeholder="(00) 00000-0000" />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700">
                E-mail (opcional)
                <input type="email" value={cliente.email} onChange={(evento) => setCliente({ ...cliente, email: evento.target.value })} className={campo} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
                Observações
                <textarea rows={2} value={cliente.observacoes} onChange={(evento) => setCliente({ ...cliente, observacoes: evento.target.value })} className={campo} />
              </label>
              <input
                tabIndex={-1}
                autoComplete="off"
                value={cliente.website}
                onChange={(evento) => setCliente({ ...cliente, website: evento.target.value })}
                className="hidden"
                aria-hidden="true"
              />
            </div>

            <label className="mt-4 flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={cliente.consent}
                onChange={(evento) => setCliente({ ...cliente, consent: evento.target.checked })}
                className="mt-0.5 h-4 w-4 accent-purple-600"
              />
              Autorizo o uso dos meus dados para este agendamento e para receber avisos por WhatsApp e e-mail, conforme a LGPD.
            </label>

            <button
              type="button"
              disabled={enviando}
              onClick={confirmar}
              className="mt-5 w-full rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
            >
              {enviando ? "Agendando…" : "Confirmar agendamento"}
            </button>
          </section>
        ) : null}

        <p className="pb-6 text-center text-xs text-slate-400">Agendamento online · {loja.nome}</p>
      </div>
    </main>
  );
}
