import Link from "next/link";
import { EMPRESA, RETENCAO_DIAS_APOS_TRIAL, TERMOS_VERSAO, TOLERANCIA_DIAS } from "../lib/legal";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

export default function TermosPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <article className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Termos de Uso</h1>
        <p className="mt-1 text-xs text-slate-500">Versão {TERMOS_VERSAO}</p>

        <Secao titulo="1. Quem somos e o que oferecemos">
          <p>
            O {EMPRESA.nome} é um sistema online de ponto de venda, estoque, precificação, clientes e agenda,
            oferecido por {EMPRESA.razaoSocial}, CNPJ {EMPRESA.cnpj}. Ao criar uma conta, você aceita estes Termos.
          </p>
        </Secao>

        <Secao titulo="2. Cadastro e conta">
          <p>
            Você deve informar dados verdadeiros e manter a senha em sigilo. Quem cria a conta é o proprietário da
            loja e responde pelos usuários que convidar e pelo uso feito com as credenciais da loja.
          </p>
        </Secao>

        <Secao titulo="3. Período de teste">
          <p>
            Todo cadastro novo tem 14 dias de teste gratuito, sem cartão de crédito e sem cobrança automática. Ao fim
            do teste, é preciso contratar um plano para continuar usando o sistema. Sem contratação, mantemos seus
            dados por {RETENCAO_DIAS_APOS_TRIAL} dias e, depois disso, eles podem ser excluídos.
          </p>
        </Secao>

        <Secao titulo="4. Planos, preços e pagamento">
          <p>
            Os planos, os recursos de cada um e os preços ficam na tela de escolha de plano e podem ser alterados para
            novas contratações. As formas de pagamento aceitas são PIX e cartão de crédito.
          </p>
          <p>
            No plano mensal, a cobrança é recorrente e não há fidelidade. No plano anual, o desconto é de cerca de
            20% sobre o preço mensal e pode ser pago de duas formas: à vista no PIX, ou em doze mensalidades no
            cartão de crédito, que cobram apenas o valor de cada mês e não comprometem o limite total do cartão.
          </p>
        </Secao>

        <Secao titulo="5. Fidelidade, arrependimento e cancelamento">
          <p>
            Você pode cancelar a assinatura a qualquer momento pelo próprio sistema. O acesso continua até o fim do
            período já pago.
          </p>
          <p>
            Arrependimento: em até 7 dias após o primeiro pagamento, você pode desistir da contratação e recebe de
            volta todo o valor pago.
          </p>
          <p>
            Plano anual no cartão (fidelidade de 12 meses): se o cancelamento ocorrer antes de completar 12
            mensalidades, devolve-se o desconto recebido nos meses já utilizados, isto é, a diferença entre o preço
            mensal sem fidelidade e o preço com desconto, multiplicada pelo número de mensalidades pagas. Não há outra
            multa e as mensalidades futuras deixam de ser cobradas.
          </p>
          <p>
            Plano anual no PIX: se o cancelamento ocorrer antes do fim do período, devolvemos o valor pago menos o
            preço mensal sem desconto de cada mês utilizado.
          </p>
          <p>
            Antes de contratar o plano anual, a tela de pagamento mostra a regra aplicável e pede seu aceite
            específico.
          </p>
        </Secao>

        <Secao titulo="6. Atraso no pagamento">
          <p>
            Se o pagamento não for identificado, damos {TOLERANCIA_DIAS} dias de tolerância. Depois disso, o acesso
            pode ser limitado ou suspenso até a regularização. Seus dados não são apagados por atraso.
          </p>
        </Secao>

        <Secao titulo="7. Uso permitido e responsabilidades">
          <p>
            Você se compromete a usar o sistema de forma lícita, sem tentar acessar dados de outras lojas e sem
            sobrecarregar a plataforma. Os dados cadastrados, como produtos, clientes e vendas, são de sua
            responsabilidade. O sistema não emite documento fiscal e os comprovantes impressos não têm valor fiscal.
          </p>
          <p>
            Trabalhamos para manter o serviço disponível, mas ele pode sofrer interrupções para manutenção ou por
            falhas de terceiros, como provedores de hospedagem e pagamento.
          </p>
        </Secao>

        <Secao titulo="8. Dados pessoais">
          <p>
            O tratamento de dados pessoais segue a nossa{" "}
            <Link href="/privacidade" className="font-semibold text-purple-700 underline">
              Política de Privacidade
            </Link>
            .
          </p>
        </Secao>

        <Secao titulo="9. Alterações e foro">
          <p>
            Podemos atualizar estes Termos e avisaremos pelo sistema ou por e-mail. Fica eleito o foro de{" "}
            {EMPRESA.foro}, sem prejuízo dos direitos do consumidor previstos em lei. Contato: {EMPRESA.email}.
          </p>
        </Secao>
      </article>
    </main>
  );
}
