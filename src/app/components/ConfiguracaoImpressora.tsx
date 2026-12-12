"use client";

import { useEffect, useState } from "react";
import {
  abrirGaveta,
  carregarImpressora,
  conectarSerial,
  conectarUsb,
  imprimirTeste,
  impressoraPadrao,
  salvarImpressora,
  suportaImpressaoDireta,
} from "../lib/impressora";
import type { ConfigImpressora } from "../lib/impressora";
import { Campo, Caixa } from "./ui";
import CampoNumero from "./CampoNumero";
import { classeInput } from "../lib/dominio";

export default function ConfiguracaoImpressora() {
  const [config, setConfig] = useState<ConfigImpressora>(impressoraPadrao);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");

  useEffect(() => {
    setConfig(carregarImpressora());
  }, []);

  function atualizar(parcial: Partial<ConfigImpressora>) {
    const proximo = { ...config, ...parcial };

    setConfig(proximo);
    salvarImpressora(proximo);
    setMensagem("Configuração salva neste terminal.");
    setErro("");
  }

  async function executar(rotulo: string, acao: () => Promise<unknown>) {
    setOcupado(rotulo);
    setErro("");
    setMensagem("");

    try {
      const resultado = await acao();

      setMensagem(typeof resultado === "string" ? resultado : "Comando enviado.");
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Falha ao falar com a impressora.");
    } finally {
      setOcupado("");
    }
  }

  const suportado = suportaImpressaoDireta();

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Impressora térmica</h2>
        <p className="mt-1 text-xs text-slate-500">
          A configuração vale para este computador. Cada caixa pode usar uma impressora
          diferente.
        </p>

        <div className="mt-5 grid gap-4">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Conexão</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Caixa
                rotulo="USB"
                marcado={config.conexao === "usb"}
                aoAlterar={() => atualizar({ conexao: "usb" })}
              />
              <Caixa
                rotulo="Serial"
                marcado={config.conexao === "serial"}
                aoAlterar={() => atualizar({ conexao: "serial" })}
              />
            </div>
          </div>

          {config.conexao === "usb" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Vendor ID">
                <input
                  value={config.vendorId}
                  onChange={(evento) => atualizar({ vendorId: evento.target.value })}
                  className={classeInput}
                  placeholder="0x0416"
                />
              </Campo>
              <Campo rotulo="Product ID">
                <input
                  value={config.productId}
                  onChange={(evento) => atualizar({ productId: evento.target.value })}
                  className={classeInput}
                  placeholder="0x5011"
                />
              </Campo>
            </div>
          ) : (
            <Campo rotulo="Velocidade (baud rate)">
              <CampoNumero
                valor={config.baudRate}
                aoAlterar={(valor) => atualizar({ baudRate: valor || 9600 })}
                decimais={0}
                className={classeInput}
              />
            </Campo>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Largura do papel">
              <select
                value={config.largura}
                onChange={(evento) =>
                  atualizar({ largura: Number(evento.target.value) === 58 ? 58 : 80 })
                }
                className={classeInput}
              >
                <option value={80}>80 mm</option>
                <option value={58}>58 mm</option>
              </select>
            </Campo>

            <Campo rotulo="Pino da gaveta">
              <select
                value={config.pinoGaveta}
                onChange={(evento) =>
                  atualizar({ pinoGaveta: Number(evento.target.value) === 1 ? 1 : 0 })
                }
                className={classeInput}
              >
                <option value={0}>Pino 2 (padrão)</option>
                <option value={1}>Pino 5</option>
              </select>
            </Campo>
          </div>

          {!suportado ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Este navegador não suporta comunicação direta. Use Chrome ou Edge no computador do
              caixa.
            </p>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Testes</h2>
        <p className="mt-1 text-xs text-slate-500">
          Conecte a impressora antes de testar. O navegador vai pedir permissão na primeira vez.
        </p>

        <div className="mt-5 grid gap-2">
          <button
            type="button"
            onClick={() =>
              executar("conectar", () =>
                config.conexao === "usb" ? conectarUsb(config) : conectarSerial(config),
              )
            }
            disabled={Boolean(ocupado)}
            className="rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
          >
            {ocupado === "conectar" ? "Conectando..." : "Conectar impressora"}
          </button>

          <button
            type="button"
            onClick={() => executar("teste", () => imprimirTeste(config))}
            disabled={Boolean(ocupado)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {ocupado === "teste" ? "Imprimindo..." : "Testar impressão"}
          </button>

          <button
            type="button"
            onClick={() => executar("gaveta", () => abrirGaveta(config))}
            disabled={Boolean(ocupado)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {ocupado === "gaveta" ? "Enviando..." : "Abrir gaveta"}
          </button>
        </div>

        {mensagem ? (
          <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
            {mensagem}
          </p>
        ) : null}

        {erro ? (
          <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            {erro}
          </p>
        ) : null}

        <div className="mt-5 space-y-2 text-xs text-slate-500">
          <p>Impressoras ESC/POS comuns: Elgin i9, Epson TM-T20, Bematech MP-4200, Daruma DR800, Tanca e Xprinter.</p>
          <p>A gaveta precisa estar ligada na saída RJ11 da impressora. O comando é o ESC/POS padrão.</p>
          <p>Impressora de rede (Wi-Fi ou Ethernet) não é acessível direto pelo navegador.</p>
        </div>
      </div>
    </div>
  );
}
