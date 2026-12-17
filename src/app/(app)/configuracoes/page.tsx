"use client";

import Link from "next/link";

import {
  FormaPagamento,
  Venda,
  Cupom,
  formasPagamento,
  brl,
  classeInput,
  familiasCor,
  rotuloTom,
  presetsCor,
  formatarDocumento,
  cupomExemplo,
  formatarTelefone,
  formatarCep,
} from "../../lib/dominio";
import { Campo, Caixa, ImagemUpload, CupomVisual } from "../../components/ui";
import CampoNumero from "../../components/CampoNumero";
import ConfiguracaoLogin from "../../components/ConfiguracaoLogin";
import ConfiguracaoImpressora from "../../components/ConfiguracaoImpressora";
import { useDados } from "../../dados/DadosProvider";
import { salvarSecaoConfig, useEstadoConfig } from "../../lib/useConfigSecoes";
import { usePlano } from "../../lib/usePlano";

export default function PaginaConfiguracoes() {
  const { permite } = usePlano();
  const {
    produtos,
    vendas,
    cupons,
    categorias,
    fornecedores,
    config,
    secaoConfig,
    setSecaoConfig,
    mensagemDados,
    salvoEm,
    erroArmazenamento,
    produto,
    cliente,
    varejoAtivo,
    atacadoAtivo,
    ativo,
    marcarSalvo,
    atualizarConfig,
    campoEmpresa,
    alternarModalidadeVenda,
    alternarFormaPagamento,
    corAtual,
    definirCor,
    restaurarCor,
    aplicarEscala,
    restaurarFamilia,
    aplicarPreset,
    exportarBackup,
    importarBackup,
    apagarDados
  } = useDados();
  const estadoConfig = useEstadoConfig();

  return (
      <section className="space-y-6">
        <Link
          href="/configuracoes/catalogo"
          className="flex items-center justify-between rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-semibold text-purple-800 transition hover:bg-purple-100"
        >
          <span>Catálogo online: personalize a vitrine pública dos produtos</span>
          <span>Abrir →</span>
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-slate-200">
          <div className="flex flex-wrap gap-x-6">
            {(
              [
                ["empresa", "Empresa"],
                ["comercial", "Regras comerciais"],
                ["cupom", "Cupom"],
                ["login", "Tela de login"],
                ["impressora", "Impressora"],
                ["aparencia", "Aparência"],
                ["dados", "Dados e backup"],
              ] as const
            )
              .filter(([valor]) => valor !== "impressora" || permite("pdv.impressao_termica"))
              .filter(([valor]) => valor !== "login" || permite("equipe.login"))
              .map(([valor, rotulo]) => (
              <button
                key={valor}
                onClick={() => setSecaoConfig(valor)}
                className={`-mb-px border-b-2 px-1 pb-3 pt-1 text-sm font-semibold transition ${
                  secaoConfig === valor
                    ? "border-purple-600 text-purple-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {rotulo}
                {estadoConfig.sujas.includes(valor) ? (
                  <span
                    title="Alterações não salvas"
                    className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500"
                  />
                ) : null}
              </button>
            ))}
          </div>

          {secaoConfig !== "dados" ? (
            <div className="flex flex-wrap items-center gap-3 pb-3">
              <p
                role="status"
                className={
                  "text-xs font-medium " +
                  (estadoConfig.erro
                    ? "text-rose-600"
                    : estadoConfig.sujas.includes(secaoConfig)
                      ? "text-amber-700"
                      : "text-emerald-700")
                }
              >
                {estadoConfig.erro
                  ? estadoConfig.erro
                  : estadoConfig.sujas.includes(secaoConfig)
                    ? "Alterações não salvas nesta aba"
                    : salvoEm
                      ? "✓ Tudo salvo • " + salvoEm
                      : "✓ Nada para salvar"}
              </p>
              <button
                type="button"
                onClick={() => salvarSecaoConfig(secaoConfig)}
                disabled={
                  !estadoConfig.sujas.includes(secaoConfig) ||
                  estadoConfig.salvando !== null
                }
                className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                {estadoConfig.salvando === secaoConfig
                  ? "Salvando..."
                  : "Salvar alterações"}
              </button>
            </div>
          ) : null}
        </div>

        {permite("pdv.impressao_termica") && secaoConfig === "impressora" ? (
          <ConfiguracaoImpressora />
        ) : null}

        {secaoConfig === "empresa" ? (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Identidade
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Nome, logo e slogan aparecem no cabeçalho do sistema e no
                cupom.
              </p>

              <div className="mt-5 grid gap-4">
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">
                    Logo da empresa
                  </p>
                  <ImagemUpload
                    valor={config.empresa.logo}
                    aoAlterar={(logo) =>
                      atualizarConfig("empresa", { logo })
                    }
                    tamanho="h-24 w-24"
                  />
                </div>

                {campoEmpresa("nome", "Nome da empresa", {
                  placeholder: "Ex.: Bella Acessórios",
                })}
                {campoEmpresa("razaoSocial", "Razão social")}
                {campoEmpresa("documento", "CNPJ ou CPF", {
                  placeholder: "00.000.000/0000-00",
                  inputMode: "numeric",
                  formatar: formatarDocumento,
                })}
                {campoEmpresa("slogan", "Slogan ou descrição curta", {
                  placeholder: "Ex.: Beleza que cabe no seu bolso",
                })}
              </div>
            </div>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Contato e endereço
              </h2>

              <div className="mt-5 grid gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {campoEmpresa("telefone", "Telefone / WhatsApp", {
                    placeholder: "(11) 99999-9999",
                    inputMode: "tel",
                    formatar: formatarTelefone,
                  })}
                  {campoEmpresa("email", "E-mail", {
                    placeholder: "contato@suaempresa.com",
                    inputMode: "email",
                  })}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {campoEmpresa("site", "Site", {
                    placeholder: "www.suaempresa.com",
                    inputMode: "url",
                  })}
                  {campoEmpresa("instagram", "Instagram", {
                    placeholder: "@suaempresa",
                  })}
                </div>

                <p className="text-sm font-semibold text-slate-700">
                  Endereço
                </p>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)]">
                  {campoEmpresa("cep", "CEP", {
                    placeholder: "00000-000",
                    inputMode: "numeric",
                    formatar: formatarCep,
                  })}
                  {campoEmpresa("rua", "Rua")}
                </div>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,110px)_minmax(0,1fr)]">
                  {campoEmpresa("numero", "Número")}
                  {campoEmpresa("bairro", "Bairro")}
                </div>

                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,100px)]">
                  {campoEmpresa("cidade", "Cidade")}
                  {campoEmpresa("uf", "UF", {
                    placeholder: "SP",
                    maxLength: 2,
                    maiusculo: true,
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {secaoConfig === "comercial" ? (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Padrões de precificação
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Valores iniciais de todo produto novo. Você ainda pode
                ajustar produto por produto.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Taxa de cartão (%)">
                  <CampoNumero
                    valor={config.comercial.taxaCartao}
                    aoAlterar={(valor) =>
                      atualizarConfig("comercial", { taxaCartao: valor })
                    }
                    className={classeInput}
                  />
                </Campo>
                <Campo rotulo="Impostos sobre venda (%)">
                  <CampoNumero
                    valor={config.comercial.impostos}
                    aoAlterar={(valor) =>
                      atualizarConfig("comercial", { impostos: valor })
                    }
                    className={classeInput}
                  />
                </Campo>
                <Campo rotulo="Custo fixo rateado (%)">
                  <CampoNumero
                    valor={config.comercial.custoFixoRateado}
                    aoAlterar={(valor) =>
                      atualizarConfig("comercial", {
                        custoFixoRateado: valor,
                      })
                    }
                    className={classeInput}
                  />
                </Campo>

                {varejoAtivo ? (
                  <Campo rotulo="Margem desejada no varejo (%)">
                    <CampoNumero
                      valor={config.comercial.margemVarejo}
                      aoAlterar={(valor) =>
                        atualizarConfig("comercial", {
                          margemVarejo: valor,
                        })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}

                {atacadoAtivo ? (
                  <Campo rotulo="Margem desejada no atacado (%)">
                    <CampoNumero
                      valor={config.comercial.margemAtacado}
                      aoAlterar={(valor) =>
                        atualizarConfig("comercial", {
                          margemAtacado: valor,
                        })
                      }
                      className={classeInput}
                    />
                  </Campo>
                ) : null}
              </div>
            </div>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Vendas, estoque e metas
              </h2>

              <div className="mt-5 grid gap-4">
                <div>
                  <p className="mb-1 text-sm font-medium text-slate-700">
                    Tipos de venda
                  </p>
                  <p className="mb-2 text-xs text-slate-500">
                    Ative o que a loja pratica. Pelo menos um tipo precisa
                    ficar ativo. Para desativar um, ative o outro antes.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Caixa
                      rotulo="Venda no varejo"
                      marcado={varejoAtivo}
                      aoAlterar={(valor) =>
                        alternarModalidadeVenda("varejo", valor)
                      }
                    />
                    <Caixa
                      rotulo="Venda no atacado"
                      marcado={atacadoAtivo}
                      aoAlterar={(valor) =>
                        alternarModalidadeVenda("atacado", valor)
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Alerta de estoque baixo (unidades)">
                    <CampoNumero
                      valor={config.comercial.estoqueBaixo}
                      aoAlterar={(valor) =>
                        atualizarConfig("comercial", {
                          estoqueBaixo: valor,
                        })
                      }
                      decimais={0}
                      className={classeInput}
                    />
                  </Campo>
                  <Campo rotulo="Desconto máximo no PDV (%)">
                    <CampoNumero
                      valor={config.comercial.descontoMaximo}
                      aoAlterar={(valor) =>
                        atualizarConfig("comercial", {
                          descontoMaximo: Math.min(100, valor),
                        })
                      }
                      className={classeInput}
                    />
                  </Campo>
                </div>

                <Campo rotulo="Meta de faturamento mensal (R$)">
                  <CampoNumero
                    valor={config.comercial.metaMensal}
                    aoAlterar={(valor) =>
                      atualizarConfig("comercial", { metaMensal: valor })
                    }
                    className={classeInput}
                  />
                </Campo>

                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700">
                    Formas de pagamento aceitas
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {formasPagamento.map((forma) => (
                      <Caixa
                        key={forma}
                        rotulo={forma}
                        marcado={
                          config.comercial.formasAtivas[forma] !== false
                        }
                        aoAlterar={(valor) =>
                          alternarFormaPagamento(forma, valor)
                        }
                      />
                    ))}
                  </div>
                </div>

                <Campo rotulo="Forma de pagamento padrão">
                  <select
                    value={config.comercial.formaPagamentoPadrao}
                    onChange={(evento) =>
                      atualizarConfig("comercial", {
                        formaPagamentoPadrao: evento.target
                          .value as FormaPagamento,
                      })
                    }
                    className={classeInput}
                  >
                    {formasPagamento
                      .filter(
                        (forma) =>
                          config.comercial.formasAtivas[forma] !== false,
                      )
                      .map((forma) => (
                        <option key={forma} value={forma}>
                          {forma}
                        </option>
                      ))}
                  </select>
                </Campo>

                {permite("pdv.exigir_nome") ? (
                <Caixa
                  rotulo="Exigir nome do cliente para finalizar a venda"
                  marcado={config.comercial.exigirCliente}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { exigirCliente: valor })
                  }
                />
                ) : null}

                <Caixa
                  rotulo="Gerentes podem configurar o desconto de funcionário"
                  marcado={config.comercial.gerenteConfiguraDescontoFuncionario === true}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { gerenteConfiguraDescontoFuncionario: valor })
                  }
                />

                <Caixa
                  rotulo="Gerentes podem dar baixa de estoque como perda"
                  marcado={config.comercial.gerentePodeBaixarPerdas !== false}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { gerentePodeBaixarPerdas: valor })
                  }
                />

                <Caixa
                  rotulo="Gerentes podem cancelar vendas (com a própria senha e motivo)"
                  marcado={config.comercial.gerentePodeCancelarVenda !== false}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { gerentePodeCancelarVenda: valor })
                  }
                />

                <Caixa
                  rotulo="Funcionários podem cancelar vendas (com a própria senha e motivo)"
                  marcado={config.comercial.funcionarioPodeCancelarVenda === true}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { funcionarioPodeCancelarVenda: valor })
                  }
                />

                <Caixa
                  rotulo="Funcionários podem fechar o caixa (conferindo o valor contado de cada forma de pagamento)"
                  marcado={config.comercial.funcionarioPodeFecharCaixa !== false}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { funcionarioPodeFecharCaixa: valor })
                  }
                />

                <Caixa
                  rotulo="Gerentes podem autorizar uso interno / cortesia com a própria senha"
                  marcado={config.comercial.gerenteAutorizaCortesia !== false}
                  aoAlterar={(valor) =>
                    atualizarConfig("comercial", { gerenteAutorizaCortesia: valor })
                  }
                />

                <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">
                    Desconto para funcionário
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    Limite máximo de desconto por papel. O PDV sempre exige a senha
                    de um proprietário ou gerente para autorizar. Zero desativa a
                    faixa.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Campo rotulo="Funcionário (%)">
                      <CampoNumero
                        valor={config.comercial.descontoFuncionario?.funcionario ?? 30}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", {
                            descontoFuncionario: {
                              ...config.comercial.descontoFuncionario,
                              funcionario: Math.min(100, valor),
                            },
                          })
                        }
                        maximo={100}
                        className={classeInput}
                      />
                    </Campo>
                    <Campo rotulo="Gerente (%)">
                      <CampoNumero
                        valor={config.comercial.descontoFuncionario?.gerente ?? 50}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", {
                            descontoFuncionario: {
                              ...config.comercial.descontoFuncionario,
                              gerente: Math.min(100, valor),
                            },
                          })
                        }
                        maximo={100}
                        className={classeInput}
                      />
                    </Campo>
                    <Campo rotulo="Proprietário (%)">
                      <CampoNumero
                        valor={config.comercial.descontoFuncionario?.owner ?? 100}
                        aoAlterar={(valor) =>
                          atualizarConfig("comercial", {
                            descontoFuncionario: {
                              ...config.comercial.descontoFuncionario,
                              owner: Math.min(100, valor),
                            },
                          })
                        }
                        maximo={100}
                        className={classeInput}
                      />
                    </Campo>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {secaoConfig === "cupom" ? (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Modelo do cupom
              </h2>

              <div className="mt-5 grid gap-4">
                <Campo rotulo="Título do cupom">
                  <input
                    value={config.cupom.titulo}
                    onChange={(evento) =>
                      atualizarConfig("cupom", {
                        titulo: evento.target.value,
                      })
                    }
                    className={classeInput}
                  />
                </Campo>

                <Campo rotulo="Mensagem de rodapé">
                  <textarea
                    value={config.cupom.rodape}
                    onChange={(evento) =>
                      atualizarConfig("cupom", {
                        rodape: evento.target.value,
                      })
                    }
                    className={`${classeInput} min-h-[88px] resize-y`}
                  />
                </Campo>

                <Caixa
                  rotulo="Mostrar logo da empresa"
                  marcado={config.cupom.mostrarLogo}
                  aoAlterar={(valor) =>
                    atualizarConfig("cupom", { mostrarLogo: valor })
                  }
                />
                <Caixa
                  rotulo="Mostrar dados da empresa (nome, CNPJ, endereço, telefone)"
                  marcado={config.cupom.mostrarEmpresa}
                  aoAlterar={(valor) =>
                    atualizarConfig("cupom", { mostrarEmpresa: valor })
                  }
                />
                <Caixa
                  rotulo="Mostrar aviso “sem valor fiscal”"
                  marcado={config.cupom.mostrarAvisoFiscal}
                  aoAlterar={(valor) =>
                    atualizarConfig("cupom", { mostrarAvisoFiscal: valor })
                  }
                />
              </div>
            </div>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Pré-visualização
              </h2>
              <div className="mt-4 overflow-auto rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <CupomVisual cupom={cupomExemplo} config={config} semId />
              </div>
            </div>
          </div>
        ) : null}

        {secaoConfig === "aparencia" ? (
          <div className="space-y-6">
            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Paletas rápidas
              </h2>
              <div className="mt-4 flex flex-wrap gap-3">
                {presetsCor.map((preset) => (
                  <button
                    key={preset.nome}
                    onClick={() => aplicarPreset(preset)}
                    className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <span className="flex h-7 w-12 overflow-hidden rounded-full">
                      <span
                        className="h-full flex-1"
                        style={{
                          backgroundColor: preset.primaria || "#9333ea",
                        }}
                      />
                      <span
                        className="h-full flex-1"
                        style={{
                          backgroundColor: preset.secundaria || "#c026d3",
                        }}
                      />
                    </span>
                    {preset.nome}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Cores por função
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Escolha a cor principal de cada função. O sistema gera os
                tons claros e escuros automaticamente. Para controlar cada
                tom, use o ajuste fino abaixo.
              </p>

              <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {familiasCor
                  .filter((familia) => familia.id !== "slate")
                  .map((familia) => (
                    <div
                      key={familia.id}
                      className="min-w-0 rounded-2xl border border-slate-200 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800">
                            {familia.nome}
                          </p>
                          <p className="text-xs text-slate-500">
                            {familia.descricao}
                          </p>
                        </div>
                        <input
                          type="color"
                          value={corAtual(`${familia.id}-600`)}
                          onChange={(evento) =>
                            aplicarEscala(familia.id, evento.target.value)
                          }
                          className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                        />
                      </div>

                      <div className="mt-3 flex h-6 overflow-hidden rounded-lg">
                        {familia.tons.map((tom) => (
                          <span
                            key={tom}
                            title={`${familia.id}-${tom}`}
                            className="h-full flex-1"
                            style={{
                              backgroundColor: corAtual(
                                `${familia.id}-${tom}`,
                              ),
                            }}
                          />
                        ))}
                      </div>

                      <button
                        onClick={() => restaurarFamilia(familia.id)}
                        className="mt-3 text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Restaurar padrão
                      </button>
                    </div>
                  ))}
              </div>
            </div>

            <div className="grid items-start gap-6 xl:grid-cols-2">
              <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Layout e campos
                </h2>

                <div className="mt-5 grid gap-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Cor do texto digitado nos campos
                      </p>
                      <p className="text-xs text-slate-500">
                        Não altera a cor dos placeholders.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config.aparencia.corTextoCampos || "#5e6278"}
                        onChange={(evento) =>
                          atualizarConfig("aparencia", {
                            corTextoCampos: evento.target.value,
                          })
                        }
                        className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                      />
                      <button
                        onClick={() =>
                          atualizarConfig("aparencia", {
                            corTextoCampos: "#5e6278",
                          })
                        }
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Padrão
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        Cor de fundo da página
                      </p>
                      <p className="text-xs text-slate-500">
                        Sem escolha, usa o neutro claro.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={
                          config.aparencia.corFundo || corAtual("slate-100")
                        }
                        onChange={(evento) =>
                          atualizarConfig("aparencia", {
                            corFundo: evento.target.value,
                          })
                        }
                        className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                      />
                      <button
                        onClick={() =>
                          atualizarConfig("aparencia", { corFundo: "" })
                        }
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Padrão
                      </button>
                    </div>
                  </div>

                  <Caixa
                    rotulo="Cabeçalho com degradê (primária + secundária)"
                    marcado={config.aparencia.cabecalhoGradiente}
                    aoAlterar={(valor) =>
                      atualizarConfig("aparencia", {
                        cabecalhoGradiente: valor,
                      })
                    }
                  />

                  <div>
                    <p className="mb-2 text-sm font-medium text-slate-700">
                      Estilo dos cantos
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          ["reto", "Retos"],
                          ["padrao", "Padrão"],
                          ["arredondado", "Bem arredondados"],
                        ] as const
                      ).map(([valor, rotulo]) => (
                        <button
                          key={valor}
                          onClick={() =>
                            atualizarConfig("aparencia", { cantos: valor })
                          }
                          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                            config.aparencia.cantos === valor
                              ? "bg-purple-600 text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {rotulo}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Pré-visualização
                </h2>

                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white">
                      Primária
                    </span>
                    <span className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
                      Finalizar venda
                    </span>
                    <span className="rounded-xl bg-rose-100 px-4 py-2 text-sm font-semibold text-rose-700">
                      Excluir
                    </span>
                    <span className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-800">
                      Estoque baixo
                    </span>
                  </div>

                  <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm font-medium text-sky-800">
                    Bloco de compra
                  </div>

                  <div className="rounded-2xl bg-purple-50 p-3 text-sm font-medium text-purple-800">
                    Preço sugerido: {brl.format(129.9)}
                  </div>

                  <div className="h-3 rounded-full bg-slate-100">
                    <div className="h-3 w-2/3 rounded-full bg-gradient-to-r from-fuchsia-500 to-purple-600" />
                  </div>

                  <input
                    readOnly
                    value="Texto digitado"
                    className={`${classeInput} w-full`}
                  />
                  <input
                    readOnly
                    placeholder="Placeholder"
                    className={`${classeInput} w-full`}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Ajuste fino de cada cor
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Cada tom abaixo é usado em um ponto do sistema. As
                    alterações aparecem na hora.
                  </p>
                </div>
                <button
                  onClick={() =>
                    atualizarConfig("aparencia", {
                      cores: {},
                      corFundo: "",
                      corTextoCampos: "#5e6278",
                      cantos: "padrao",
                      cabecalhoGradiente: true,
                    })
                  }
                  className="rounded-xl bg-rose-100 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-200"
                >
                  Restaurar tudo
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {familiasCor.map((familia) => (
                  <details
                    key={familia.id}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <summary className="flex cursor-pointer items-center justify-between gap-3">
                      <span className="font-semibold text-slate-800">
                        {familia.nome}
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          {familia.descricao}
                        </span>
                      </span>
                      <span className="flex h-5 w-32 shrink-0 overflow-hidden rounded-md">
                        {familia.tons.map((tom) => (
                          <span
                            key={tom}
                            className="h-full flex-1"
                            style={{
                              backgroundColor: corAtual(
                                `${familia.id}-${tom}`,
                              ),
                            }}
                          />
                        ))}
                      </span>
                    </summary>

                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {familia.tons.map((tom) => {
                        const token = `${familia.id}-${tom}`;
                        const alterada =
                          config.aparencia.cores[token] !== undefined;

                        return (
                          <div
                            key={token}
                            className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-700">
                                {familia.nome} {tom}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {rotuloTom[tom]}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span className="text-xs font-mono text-slate-500">
                                {corAtual(token)}
                              </span>
                              <input
                                type="color"
                                value={corAtual(token)}
                                onChange={(evento) =>
                                  definirCor(token, evento.target.value)
                                }
                                className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                              />
                              {alterada ? (
                                <button
                                  onClick={() => restaurarCor(token)}
                                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                                >
                                  Padrão
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {permite("equipe.login") && secaoConfig === "login" ? (
          <ConfiguracaoLogin config={config} aoSalvar={marcarSalvo} />
        ) : null}

        {secaoConfig === "dados" ? (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Backup e restauração
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Os dados ficam salvos neste navegador. Exporte um backup com
                frequência e antes de trocar de computador ou limpar o
                navegador.
              </p>

              <div className="mt-5 grid gap-3">
                <button
                  onClick={exportarBackup}
                  className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white transition hover:bg-purple-700"
                >
                  Exportar backup (JSON)
                </button>

                <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-3 text-center font-semibold text-slate-700 transition hover:bg-slate-50">
                  Importar backup
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={importarBackup}
                    className="hidden"
                  />
                </label>

                <button
                  onClick={apagarDados}
                  className="rounded-xl bg-rose-100 px-5 py-3 font-semibold text-rose-700 transition hover:bg-rose-200"
                >
                  Apagar produtos, vendas, cupons e fornecedores
                </button>

                {mensagemDados ? (
                  <p className="rounded-xl bg-slate-100 px-4 py-2 text-center text-sm font-medium text-slate-700">
                    {mensagemDados}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                Resumo dos dados
              </h2>

              <div className="mt-5 grid grid-cols-2 gap-3">
                {[
                  ["Produtos", produtos.length],
                  [
                    "Variações",
                    produtos.reduce(
                      (soma, item) => soma + item.variacoes.length,
                      0,
                    ),
                  ],
                  ["Vendas (itens)", vendas.length],
                  ["Cupons", cupons.filter((cupom) => !cupom.cancelada).length],
                  ["Fornecedores", fornecedores.length],
                  ["Categorias", categorias.length],
                ].map(([rotulo, valor]) => (
                  <div key={rotulo} className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{rotulo}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {valor}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>
  );
}
