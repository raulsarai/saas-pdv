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

export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <article className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Política de Privacidade</h1>
        <p className="mt-1 text-xs text-slate-500">Versão {TERMOS_VERSAO}</p>

        <Secao titulo="1. Quem trata seus dados">
          <p>
            {EMPRESA.razaoSocial} (CNPJ {EMPRESA.cnpj}), responsável pelo {EMPRESA.nome}. Contato para assuntos de
            privacidade: {EMPRESA.email}.
          </p>
        </Secao>

        <Secao titulo="2. Papéis: loja e plataforma">
          <p>
            Sobre os dados do seu cadastro e da cobrança, somos controladores. Sobre os dados dos clientes finais da
            sua loja, como nome, telefone, e-mail, aniversário e compras, a loja é a controladora e nós atuamos como
            operadores, tratando esses dados apenas para prestar o serviço.
          </p>
        </Secao>

        <Secao titulo="3. Quais dados coletamos">
          <p>
            Cadastro (nome, e-mail, celular, nome, ramo e endereço da loja, e como você conheceu o serviço), dados da loja e de seus clientes, vendas, estoque e
            agenda, dados de cobrança (CPF ou CNPJ e histórico de pagamentos), registros de acesso e de auditoria, e a
            origem do cadastro, como campanhas de divulgação.
          </p>
        </Secao>

        <Secao titulo="4. Para que usamos">
          <p>
            Para criar e manter sua conta, prestar o serviço, cobrar a assinatura, dar suporte, garantir a segurança,
            cumprir obrigações legais e, quando você autorizar, enviar comunicações. As bases legais incluem a execução
            do contrato, o cumprimento de obrigação legal, o legítimo interesse e o consentimento, conforme o caso.
          </p>
        </Secao>

        <Secao titulo="5. Com quem compartilhamos">
          <p>
            Com provedores necessários ao serviço: hospedagem e banco de dados, processamento de pagamentos (PIX e
            cartão) e, quando você ativar, integrações como WhatsApp e Google Agenda. Não vendemos dados pessoais.
          </p>
        </Secao>

        <Secao titulo="6. Por quanto tempo guardamos">
          <p>
            Enquanto a conta estiver ativa. Sem contratação após o teste, os dados são mantidos por{" "}
            {RETENCAO_DIAS_APOS_TRIAL} dias. Dados de cobrança e de segurança podem ser guardados pelo prazo exigido
            em lei.
          </p>
        </Secao>

        <Secao titulo="7. Seus direitos">
          <p>
            Você pode pedir confirmação do tratamento, acesso, correção, anonimização, portabilidade, eliminação,
            informações sobre compartilhamento e a revogação do consentimento, escrevendo para {EMPRESA.email}.
            Titulares que são clientes de uma loja devem falar primeiro com a própria loja.
          </p>
        </Secao>

        <Secao titulo="8. Segurança">
          <p>
            Usamos controle de acesso por loja, conexão criptografada, registros de auditoria e outras medidas
            técnicas e organizacionais para proteger os dados. Nenhum sistema é totalmente imune a incidentes, e
            comunicaremos os envolvidos conforme a lei.
          </p>
        </Secao>

        <Secao titulo="9. Cookies">
          <p>Usamos cookies essenciais para manter você conectado e a loja ativa. Não usamos cookies de publicidade no sistema.</p>
        </Secao>

        <p className="mt-8 text-sm text-slate-600">
          Veja também os{" "}
          <Link href="/termos" className="font-semibold text-purple-700 underline">
            Termos de Uso
          </Link>
          .
        </p>
      </article>
    </main>
  );
}
