import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Termos e Condições',
  description: 'Termos e condições de uso da plataforma CAPI',
}

export default function TermosPage() {
  return (
    <main
      className="capi-container"
      style={{ paddingTop: 'var(--space-12)', paddingBottom: 'var(--space-12)' }}
    >
      <article style={{ maxWidth: 720, margin: '0 auto' }}>
        <h1
          style={{
            fontFamily: 'var(--font-playfair)',
            fontSize: 'var(--text-3xl)',
            marginBottom: 'var(--space-6)',
          }}
        >
          Termos e Condições de Uso
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-8)' }}>
          Última atualização: 17 de dezembro de 2026 · É guia ou agência? Veja os{' '}
          <Link href="/termos/prestadores" style={{ textDecoration: 'underline' }}>
            termos para prestadores
          </Link>
          .
        </p>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            1. Aceitação dos Termos
          </h2>
          <p>
            Ao utilizar a plataforma CAPI, você concorda com estes Termos e Condições. Se não
            concordar, não utilize nossos serviços.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            2. Descrição do Serviço
          </h2>
          <p>
            A CAPI é uma plataforma de marketplace que conecta turistas a guias de turismo
            certificados. A CAPI facilita a descoberta, comparação e reserva de roteiros turísticos
            com pagamento integrado via PIX.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            3. Política de Cancelamento e Reembolso
          </h2>
          <p>
            Em conformidade com o Código de Defesa do Consumidor (Art. 49), você pode cancelar sua
            reserva em até <strong>7 (sete) dias corridos</strong> após a confirmação do pagamento,
            a qualquer momento antes da partida, com <strong>reembolso integral</strong>.
          </p>
          <p style={{ marginTop: 'var(--space-3)' }}>
            Após o período de 7 dias, o reembolso depende da antecedência em relação ao início do
            passeio:
          </p>
          <ul style={{ paddingLeft: 'var(--space-6)', marginTop: 'var(--space-2)' }}>
            <li>
              7 dias ou mais antes do início: <strong>reembolso de 100%</strong> do valor pago
            </li>
            <li>
              Menos de 7 dias e até 48h antes do início: <strong>reembolso de 50%</strong>
            </li>
            <li>
              Menos de 48h antes do início, após o início do passeio ou em caso de não
              comparecimento: <strong>reembolso de 30%</strong>
            </li>
          </ul>
          <p style={{ marginTop: 'var(--space-3)' }}>
            O valor não reembolsado é destinado ao guia ou à agência responsável pelo passeio. Se o
            passeio for cancelado pelo guia ou pela agência, você recebe o{' '}
            <strong>reembolso integral</strong> automaticamente. O reembolso é feito pelo mesmo meio
            de pagamento (PIX) e o prazo de crédito depende da instituição financeira.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            4. Responsabilidades
          </h2>
          <p>
            A CAPI atua como intermediária entre turistas e guias. A execução do roteiro é
            responsabilidade do guia/agência contratada. A CAPI não se responsabiliza por condições
            climáticas, cancelamentos por força maior ou qualidade dos serviços prestados pelo guia.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            5. Proteção de Dados (LGPD)
          </h2>
          <p>
            Seus dados pessoais são tratados conforme a Lei Geral de Proteção de Dados (Lei
            13.709/2018). O CPF não é guardado em texto legível: armazenamos apenas um código
            derivado dele, e o número é enviado somente ao Mercado Pago, para emitir a cobrança PIX.
            Você pode solicitar a exportação ou exclusão dos seus dados a qualquer momento.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            6. Pagamentos
          </h2>
          <p>
            Todos os pagamentos são processados via Mercado Pago utilizando PIX. A CAPI não armazena
            dados de cartão de crédito ou dados bancários.
          </p>
        </section>

        <section style={{ marginBottom: 'var(--space-8)' }}>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>
            7. Alterações nos Termos
          </h2>
          <p>
            A CAPI reserva-se o direito de alterar estes termos a qualquer momento. Alterações
            significativas serão comunicadas por e-mail aos usuários cadastrados.
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: 'var(--text-xl)', marginBottom: 'var(--space-3)' }}>8. Contato</h2>
          <p>
            Para dúvidas sobre estes termos, entre em contato pelo e-mail: suportecapitur@gmail.com
          </p>
        </section>
      </article>
    </main>
  )
}
