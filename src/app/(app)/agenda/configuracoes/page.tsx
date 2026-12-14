"use client";

import { useEffect, useState } from "react";
import { classeInput } from "../../../lib/dominio";
import { SEGMENTOS, termosDoSegmento } from "../../../lib/agendaSegmentos";
import type { TermosAgenda } from "../../../lib/agendaSegmentos";
import { confirmar } from "../../../lib/dialogo";

type Configuracao = {
  segment: string;
  terms: TermosAgenda;
  slotStepMin: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  cancelWindowHours: number;
  autoConfirm: boolean;
  depositMethod: "none" | "pix" | "card";
  reminderWhatsapp: boolean;
  reminderEmail: boolean;
  reminderHours: number[];
  address: string;
  addressPlaceId: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  publicEnabled: boolean;
  publicSlug: string | null;
  welcomeText: string;
};

const secao = "min-w-0 rounded-3xl bg-white p-6 shadow-sm";
const rotuloCampo = "grid gap-1 text-sm font-medium text-slate-700";

function gerarSlug(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40);
}

const lerNumero = (valor: string, padrao: number) => {
  const numero = Number(valor);

  return valor.trim() === "" || Number.isNaN(numero) ? padrao : numero;
};

export default function ConfiguracoesAgenda() {
  const [form, setForm] = useState<Configuracao | null>(null);
  const [versao, setVersao] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/v1/agenda/settings", { cache: "no-store" })
      .then(async (resposta) => {
        const corpo = await resposta.json().catch(() => null);

        if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível carregar as configurações.");
        if (!cancelado) setForm(corpo.settings as Configuracao);
      })
      .catch((falha) => {
        if (!cancelado) setErro(falha instanceof Error ? falha.message : "Falha ao carregar.");
      });

    return () => {
      cancelado = true;
    };
  }, [versao]);

  if (!form) {
    return (
      <div className={secao}>
        {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : <p className="text-sm text-slate-500">Carregando…</p>}
      </div>
    );
  }

  const dados = form;
  const termos = dados.terms;

  function alterar<K extends keyof Configuracao>(chave: K, valor: Configuracao[K]) {
    setMensagem("");
    setForm((atual) => (atual ? { ...atual, [chave]: valor } : atual));
  }

  function alterarTermo(chave: keyof TermosAgenda, valor: string) {
    alterar("terms", { ...dados.terms, [chave]: valor });
  }

  function alterarHora(indice: number, valor: string) {
    const lista = [...dados.reminderHours];

    if (valor.trim() === "") lista.splice(indice, 1);
    else lista[indice] = Math.max(1, Math.min(168, lerNumero(valor, 24)));

    alterar("reminderHours", lista.slice(0, 2));
  }

  async function aplicarModelo() {
    const modelo = SEGMENTOS.find((item) => item.valor === dados.segment);

    if (!modelo) return;

    const confirmado = await confirmar(
      `Aplicar o modelo "${modelo.rotulo}"? Os nomes (${modelo.termos.profissional}, ${modelo.termos.cliente}, ${modelo.termos.atendimento}) serão trocados e serviços de exemplo serão criados com preço zero. Nada do que você já cadastrou é apagado.`,
    );

    if (!confirmado) return;

    setErro("");
    setSalvando(true);

    try {
      const resposta = await fetch("/api/v1/agenda/template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segment: dados.segment, applyTerms: true, applyServices: true }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível aplicar o modelo.");

      setMensagem(`Modelo aplicado: ${corpo.categoriasCriadas} categoria(s) e ${corpo.servicosCriados} serviço(s) criados.`);
      setVersao((atual) => atual + 1);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao aplicar o modelo.");
    } finally {
      setSalvando(false);
    }
  }

  async function salvar() {
    setErro("");
    setMensagem("");
    setSalvando(true);

    try {
      const resposta = await fetch("/api/v1/agenda/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...dados, publicSlug: dados.publicSlug ? dados.publicSlug : null }),
      });
      const corpo = await resposta.json().catch(() => null);

      if (!resposta.ok) throw new Error(corpo?.message ?? "Não foi possível salvar.");

      setMensagem("Configurações salvas.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-5">
      {erro ? <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{erro}</p> : null}
      {mensagem ? <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{mensagem}</p> : null}

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Segmento e nomes</h2>
        <p className="mt-1 text-xs text-slate-500">
          O segmento define os nomes usados na tela e os serviços de exemplo. Tudo pode ser editado depois.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className={rotuloCampo + " min-w-64"}>
            Segmento
            <select
              value={dados.segment}
              onChange={(evento) => alterar("segment", evento.target.value)}
              className={classeInput}
            >
              {SEGMENTOS.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.rotulo}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={salvando}
            onClick={aplicarModelo}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Aplicar modelo do segmento
          </button>
          <button
            type="button"
            onClick={() => alterar("terms", termosDoSegmento(dados.segment))}
            className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Restaurar nomes do segmento
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["profissional", "Quem atende (singular)"],
              ["profissionais", "Quem atende (plural)"],
              ["cliente", "Quem é atendido (singular)"],
              ["clientes", "Quem é atendido (plural)"],
              ["atendimento", "Atendimento (singular)"],
              ["atendimentos", "Atendimento (plural)"],
            ] as [keyof TermosAgenda, string][]
          ).map(([chave, rotulo]) => (
            <label key={chave} className={rotuloCampo}>
              {rotulo}
              <input value={termos[chave]} onChange={(evento) => alterarTermo(chave, evento.target.value)} className={classeInput} />
            </label>
          ))}
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Regras de agendamento</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={rotuloCampo}>
            Intervalo da grade
            <select
              value={dados.slotStepMin}
              onChange={(evento) => alterar("slotStepMin", Number(evento.target.value))}
              className={classeInput}
            >
              {[5, 10, 15, 20, 30, 60].map((minutos) => (
                <option key={minutos} value={minutos}>
                  {minutos} minutos
                </option>
              ))}
            </select>
          </label>
          <label className={rotuloCampo}>
            Antecedência mínima (horas)
            <input
              type="number"
              min={0}
              value={dados.minNoticeHours}
              onChange={(evento) => alterar("minNoticeHours", Math.max(0, lerNumero(evento.target.value, 0)))}
              className={classeInput}
            />
          </label>
          <label className={rotuloCampo}>
            Agendar até (dias à frente)
            <input
              type="number"
              min={1}
              value={dados.maxDaysAhead}
              onChange={(evento) => alterar("maxDaysAhead", Math.max(1, lerNumero(evento.target.value, 60)))}
              className={classeInput}
            />
          </label>
          <label className={rotuloCampo}>
            Cancelar sem custo até (horas antes)
            <input
              type="number"
              min={0}
              value={dados.cancelWindowHours}
              onChange={(evento) => alterar("cancelWindowHours", Math.max(0, lerNumero(evento.target.value, 12)))}
              className={classeInput}
            />
          </label>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={dados.autoConfirm}
            onChange={(evento) => alterar("autoConfirm", evento.target.checked)}
            className="h-4 w-4 accent-purple-600"
          />
          Confirmar automaticamente os agendamentos feitos pelo {termos.cliente.toLowerCase()}
        </label>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Sinal (pagamento antecipado)</h2>
        <p className="mt-1 text-xs text-slate-500">
          Escolha uma forma. Pix e cartão não funcionam ao mesmo tempo. O valor do sinal é definido em cada serviço.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["none", "Sem sinal"],
              ["pix", "Pix"],
              ["card", "Cartão"],
            ] as ["none" | "pix" | "card", string][]
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => alterar("depositMethod", valor)}
              className={
                "rounded-xl px-4 py-2 text-sm font-semibold transition " +
                (dados.depositMethod === valor ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")
              }
            >
              {rotulo}
            </button>
          ))}
        </div>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Lembretes</h2>
        <p className="mt-1 text-xs text-slate-500">Podem ficar ligados os dois canais ao mesmo tempo.</p>
        <div className="mt-4 flex flex-wrap items-end gap-6">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={dados.reminderWhatsapp}
              onChange={(evento) => alterar("reminderWhatsapp", evento.target.checked)}
              className="h-4 w-4 accent-purple-600"
            />
            WhatsApp
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={dados.reminderEmail}
              onChange={(evento) => alterar("reminderEmail", evento.target.checked)}
              className="h-4 w-4 accent-purple-600"
            />
            E-mail
          </label>
          {[0, 1].map((indice) => (
            <label key={indice} className={rotuloCampo + " w-44"}>
              {indice === 0 ? "Primeiro lembrete (h antes)" : "Segundo lembrete (h antes)"}
              <input
                type="number"
                min={1}
                max={168}
                placeholder="Sem lembrete"
                value={dados.reminderHours[indice] ?? ""}
                onChange={(evento) => alterarHora(indice, evento.target.value)}
                className={classeInput}
              />
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          O envio real dos lembretes entra junto com a página pública. Aqui você já deixa a regra definida.
        </p>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Endereço da unidade</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={rotuloCampo + " sm:col-span-2"}>
            Endereço completo
            <input value={dados.address} onChange={(evento) => alterar("address", evento.target.value)} className={classeInput} placeholder="Rua, número, bairro, cidade" />
          </label>
          <label className={rotuloCampo}>
            Telefone
            <input value={dados.phone} onChange={(evento) => alterar("phone", evento.target.value)} className={classeInput} placeholder="(00) 00000-0000" />
          </label>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Na etapa do Google Maps o endereço ganha busca automática e mapa na página pública.
        </p>
      </section>

      <section className={secao}>
        <h2 className="text-lg font-bold text-slate-900">Página pública de agendamento</h2>
        <p className="mt-1 text-xs text-slate-500">
          Com o endereço definido e a opção marcada, sua página de agendamento já funciona. Divulgue o link no Instagram, no WhatsApp e no balcão.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={rotuloCampo}>
            Endereço da página
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-sm text-slate-500">/agendar/</span>
              <input
                value={dados.publicSlug ?? ""}
                onChange={(evento) => alterar("publicSlug", gerarSlug(evento.target.value) || null)}
                className={classeInput}
                placeholder="minha-loja"
              />
            </div>
          </label>
          <label className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={dados.publicEnabled}
              onChange={(evento) => alterar("publicEnabled", evento.target.checked)}
              className="h-4 w-4 accent-purple-600"
            />
            Aceitar agendamentos online
          </label>

          {dados.publicEnabled && dados.publicSlug ? (
            <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 sm:col-span-2">
              <p className="font-semibold">Sua página está no ar:</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="rounded-lg bg-white px-3 py-2 text-xs">{typeof window !== "undefined" ? window.location.origin : ""}/agendar/{dados.publicSlug}</code>
                <a
                  href={`/agendar/${dados.publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Abrir página
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/agendar/${dados.publicSlug}`);
                    setMensagem("Link copiado.");
                  }}
                  className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Copiar link
                </button>
              </div>
            </div>
          ) : null}
          <label className={rotuloCampo + " sm:col-span-2"}>
            Texto de boas-vindas
            <textarea
              rows={2}
              value={dados.welcomeText}
              onChange={(evento) => alterar("welcomeText", evento.target.value)}
              className={classeInput}
              placeholder="Ex.: Escolha o serviço e o melhor horário para você."
            />
          </label>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={salvando}
          onClick={salvar}
          className="rounded-xl bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
        >
          {salvando ? "Salvando…" : "Salvar configurações"}
        </button>
      </div>
    </div>
  );
}
