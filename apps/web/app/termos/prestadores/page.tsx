import type { CSSProperties, ReactNode } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Termos para Guias e Agências',
  description:
    'Termos de Uso e Política de Privacidade aplicáveis a guias de turismo, condutores de visitantes e agências cadastrados na plataforma CAPI',
}

const SUPORTE = 'suportecapitur@gmail.com'

const SUMARIO: { capitulo: string; clausulas: [number, string][] }[] = [
  {
    capitulo: 'Capítulo I. Disposições gerais',
    clausulas: [
      [1, 'Partes e definições'],
      [2, 'Objeto e natureza da intermediação'],
    ],
  },
  {
    capitulo: 'Capítulo II. Cadastro e reservas',
    clausulas: [
      [3, 'Cadastro e habilitação do Prestador'],
      [4, 'Reserva, preço e pagamento'],
    ],
  },
  {
    capitulo: 'Capítulo III. Cancelamento e reembolso',
    clausulas: [
      [5, 'Direito de arrependimento'],
      [6, 'Cancelamento pelo Turista'],
      [7, 'Fechamento do parque, clima e imprevistos'],
      [8, 'Forma do reembolso'],
    ],
  },
  {
    capitulo: 'Capítulo IV. Responsabilidades e conduta',
    clausulas: [
      [9, 'Responsabilidades'],
      [10, 'Participantes, saúde e acessibilidade'],
      [11, 'Condutas vedadas e sanções'],
      [12, 'Avaliações'],
    ],
  },
  {
    capitulo: 'Capítulo V. Proteção de dados pessoais',
    clausulas: [
      [13, 'Dados do Prestador'],
      [14, 'Dados de Turistas recebidos pelo Prestador'],
    ],
  },
  {
    capitulo: 'Capítulo VI. Disposições finais',
    clausulas: [
      [15, 'Alterações'],
      [16, 'Lei aplicável e foro'],
      [17, 'Atendimento'],
    ],
  },
]

const linkStyle: CSSProperties = { color: 'var(--text-primary)', textDecoration: 'underline' }

const cellStyle: CSSProperties = {
  padding: 'var(--space-3)',
  borderTop: '1px solid var(--border)',
  textAlign: 'left',
  verticalAlign: 'top',
}

function Capitulo({ numero, titulo }: { numero: string; titulo: string }) {
  return (
    <div
      style={{
        borderTop: '2px solid var(--primary)',
        paddingTop: 'var(--space-4)',
        marginTop: 'var(--space-12)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <p
        style={{
          fontSize: 'var(--text-xs)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--text-secondary)',
        }}
      >
        {numero}
      </p>
      <h2 style={{ fontFamily: 'var(--font-playfair)', fontSize: 'var(--text-2xl)' }}>{titulo}</h2>
    </div>
  )
}

function Clausula({
  numero,
  titulo,
  children,
}: {
  numero: number
  titulo: string
  children: ReactNode
}) {
  return (
    <section
      id={`clausula-${numero}`}
      style={{ marginBottom: 'var(--space-8)', scrollMarginTop: 'var(--space-12)' }}
    >
      <h3
        style={{
          fontSize: 'var(--text-lg)',
          marginBottom: 'var(--space-3)',
          paddingBottom: 'var(--space-2)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span style={{ color: 'var(--text-primary)' }}>Cláusula {numero}.</span> {titulo}
      </h3>
      {children}
    </section>
  )
}

function Item({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
      <span
        style={{
          flex: '0 0 2.5rem',
          fontWeight: 700,
          fontSize: 'var(--text-sm)',
          color: 'var(--text-primary)',
          lineHeight: 1.8,
        }}
      >
        {n}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  )
}

function Alineas({ children }: { children: ReactNode }) {
  return (
    <ol
      type="a"
      style={{
        paddingLeft: 'var(--space-6)',
        marginTop: 'var(--space-2)',
        display: 'grid',
        gap: 'var(--space-2)',
      }}
    >
      {children}
    </ol>
  )
}

function Quadro({
  titulo,
  colunas,
  linhas,
}: {
  titulo: string
  colunas: string[]
  linhas: string[][]
}) {
  return (
    <div
      style={{
        margin: 'var(--space-3) 0',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-sm)',
        overflowX: 'auto',
      }}
    >
      <table
        style={{
          width: '100%',
          minWidth: 480,
          borderCollapse: 'collapse',
          fontSize: 'var(--text-sm)',
        }}
      >
        <caption
          style={{
            captionSide: 'top',
            textAlign: 'left',
            padding: 'var(--space-3)',
            background: 'var(--bg-subtle)',
            fontSize: 'var(--text-xs)',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--text-secondary)',
          }}
        >
          {titulo}
        </caption>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c} scope="col" style={cellStyle}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={linha[0]}>
              {linha.map((celula, i) => (
                <td key={i} style={cellStyle}>
                  {celula}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function TermosPrestadoresPage() {
  return (
    <main
      className="capi-container"
      style={{ paddingTop: 'var(--space-12)', paddingBottom: 'var(--space-12)' }}
    >
      <article style={{ maxWidth: 720, margin: '0 auto', lineHeight: 1.7 }}>
        <p
          style={{
            fontSize: 'var(--text-xs)',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'var(--text-primary)',
            marginBottom: 'var(--space-2)',
          }}
        >
          Instrumento de adesão · Prestadores
        </p>
        <h1
          style={{
            fontFamily: 'var(--font-playfair)',
            fontSize: 'clamp(1.5rem, 6vw, var(--text-3xl))',
            lineHeight: 1.2,
            marginBottom: 'var(--space-3)',
          }}
        >
          Termos de Uso e Política de Privacidade
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-2)' }}>
          Condições aplicáveis a guias de turismo, condutores de visitantes e agências cadastrados
          na plataforma CAPI.
        </p>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: 'var(--text-sm)',
            marginBottom: 'var(--space-6)',
          }}
        >
          Versão 1.2, de 17 de dezembro de 2026 · Abrangência: Serra da Capivara e Serra das
          Confusões (PI)
        </p>

        <p
          style={{
            padding: 'var(--space-4)',
            background: 'var(--primary-subtle)',
            border: '1px solid var(--primary-subtle-border)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--text-sm)',
          }}
        >
          <strong>Nota preliminar.</strong> Este instrumento consolida, para os Prestadores, as
          disposições dos Termos de Uso e da Política de Privacidade da CAPI. Os textos integrais
          são publicados em{' '}
          <Link href="/termos" style={linkStyle}>
            Termos de Uso
          </Link>{' '}
          e{' '}
          <Link href="/politica-privacidade" style={linkStyle}>
            Política de Privacidade
          </Link>{' '}
          e prevalecem em caso de divergência.
        </p>

        <nav aria-label="Sumário" style={{ marginTop: 'var(--space-8)' }}>
          <h2
            style={{
              fontSize: 'var(--text-xs)',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--text-secondary)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Sumário
          </h2>
          {SUMARIO.map(({ capitulo, clausulas }) => (
            <div key={capitulo} style={{ marginBottom: 'var(--space-4)' }}>
              <p style={{ fontWeight: 700, marginBottom: 'var(--space-2)' }}>{capitulo}</p>
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 'var(--space-2) var(--space-4)',
                }}
              >
                {clausulas.map(([numero, titulo]) => (
                  <li key={numero}>
                    <a
                      href={`#clausula-${numero}`}
                      style={{ display: 'block', padding: 'var(--space-2) 0', color: 'inherit' }}
                    >
                      <strong style={{ color: 'var(--text-primary)' }}>{numero}</strong> {titulo}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <Capitulo numero="Capítulo I" titulo="Disposições gerais" />

        <Clausula numero={1} titulo="Partes e definições">
          <Item n="1.1">
            A plataforma CAPI, disponível em capiturismo.com.br, é operada a partir de São Raimundo
            Nonato (PI) e é doravante denominada CAPI.
          </Item>
          <Item n="1.2">
            Para os fins deste instrumento, consideram-se:
            <Alineas>
              <li>
                <strong>Plataforma:</strong> o site capiturismo.com.br e os serviços nele
                oferecidos;
              </li>
              <li>
                <strong>Prestador:</strong> o guia de turismo, o condutor de visitantes ou a agência
                com cadastro aprovado na Plataforma;
              </li>
              <li>
                <strong>Turista:</strong> a pessoa que contrata um Passeio por meio da Plataforma;
              </li>
              <li>
                <strong>Roteiro:</strong> a oferta publicada pelo Prestador, com descrição, preço,
                datas e ponto de encontro;
              </li>
              <li>
                <strong>Reserva:</strong> a contratação de um Roteiro pelo Turista, confirmada com a
                aprovação do pagamento;
              </li>
              <li>
                <strong>Passeio:</strong> a execução do Roteiro reservado, na data e no horário
                contratados;
              </li>
              <li>
                <strong>Valor Retido:</strong> a parcela do valor pago que não é devolvida ao
                Turista em razão das multas previstas na Cláusula 6;
              </li>
              <li>
                <strong>Contrato de Intermediação:</strong> o instrumento próprio firmado entre a
                CAPI e cada Prestador.
              </li>
            </Alineas>
          </Item>
        </Clausula>

        <Clausula numero={2} titulo="Objeto e natureza da intermediação">
          <Item n="2.1">
            A CAPI atua como intermediadora: divulga os Roteiros, recebe as Reservas, processa os
            pagamentos e viabiliza a comunicação entre Turista e Prestador.
          </Item>
          <Item n="2.2">
            A execução do Passeio cabe exclusivamente ao Prestador, que conduz o grupo, define o
            roteiro em campo e responde pela condução segura.
          </Item>
          <Item n="2.3">
            O nome do Prestador responsável por cada Passeio é informado na página do Roteiro e no
            e-mail de confirmação da Reserva.
          </Item>
          <Item n="2.4">A CAPI não comercializa passagens aéreas, hospedagem nem transporte.</Item>
          <Item n="2.5">
            O preço de cada Roteiro é definido pelo Prestador. O cadastro e a manutenção do perfil
            na Plataforma não estão sujeitos a taxa ou mensalidade, observado o disposto no Contrato
            de Intermediação.
          </Item>
        </Clausula>

        <Capitulo numero="Capítulo II" titulo="Cadastro e reservas" />

        <Clausula numero={3} titulo="Cadastro e habilitação do Prestador">
          <Item n="3.1">
            O cadastro é permitido a maiores de 18 (dezoito) anos. O Prestador declara que os dados
            informados são verdadeiros, obriga-se a mantê-los atualizados e responde pelo sigilo de
            sua senha.
          </Item>
          <Item n="3.2">
            O guia ou condutor deve possuir credencial válida, emitida pelo Cadastur ou pelo ICMBio,
            conforme o Roteiro, e enviar o respectivo comprovante. O perfil é liberado somente após
            a conferência do comprovante pela equipe da CAPI.
          </Item>
          <Item n="3.3">A agência deve informar o CNPJ e manter situação cadastral regular.</Item>
          <Item n="3.4">
            O Prestador obriga-se a manter a credencial válida durante todo o período em que
            permanecer na Plataforma.
          </Item>
          <Item n="3.5">
            A relação entre a CAPI e o Prestador é regida pelo Contrato de Intermediação, que dispõe
            sobre comissão, repasse, cancelamento e responsabilidades. Havendo conflito, o Contrato
            de Intermediação prevalece sobre este instrumento na relação entre CAPI e Prestador, sem
            reduzir direito algum do Turista.
          </Item>
          <Item n="3.6">
            As fotos e os textos enviados pelo Prestador permanecem de sua titularidade. Ao
            publicá-los, o Prestador autoriza a CAPI a exibi-los na Plataforma e na divulgação dos
            Roteiros.
          </Item>
          <Item n="3.7">
            O aceite deste instrumento é registrado eletronicamente, com data, hora e versão do
            documento aceita.
          </Item>
        </Clausula>

        <Clausula numero={4} titulo="Reserva, preço e pagamento">
          <Item n="4.1">
            O valor exibido ao Turista antes do pagamento é o valor final da Reserva para o número
            de participantes escolhido, vedada a cobrança de taxa posterior. Cabe ao Prestador
            informar, na página do Roteiro, os custos não incluídos, tais como ingresso do parque,
            alimentação e transporte até o ponto de encontro.
          </Item>
          <Item n="4.2">
            As Reservas são aceitas até 24 (vinte e quatro) horas antes do início do Passeio.
          </Item>
          <Item n="4.3">
            O pagamento é realizado por PIX, processado pelo Mercado Pago. O código de pagamento tem
            validade aproximada de 30 (trinta) minutos; não havendo pagamento nesse prazo, a Reserva
            expira e a vaga é liberada.
          </Item>
          <Item n="4.4">
            A Reserva considera-se confirmada com a aprovação do pagamento. O Turista recebe, por
            e-mail, o código da Reserva, a data, o horário, o ponto de encontro e os dados do
            Prestador. O Prestador recebe o nome, o telefone, o e-mail e o número de participantes.
          </Item>
          <Item n="4.5">
            Nos Roteiros que exigem número mínimo de participantes, o Passeio é cancelado se o
            mínimo não for atingido, com reembolso integral ao Turista, na forma do item 7.3.
          </Item>
          <Item n="4.6">
            O prazo e a forma de repasse dos valores ao Prestador são os fixados no Contrato de
            Intermediação.
          </Item>
        </Clausula>

        <Capitulo numero="Capítulo III" titulo="Cancelamento e reembolso" />

        <Clausula numero={5} titulo="Direito de arrependimento">
          <Item n="5.1">
            Por se tratar de contratação realizada fora do estabelecimento comercial, o Turista pode
            desistir da Reserva no prazo de 7 (sete) dias corridos, contados da data da Reserva, com
            reembolso integral e sem necessidade de justificativa, desde que o Passeio ainda não
            tenha sido iniciado, nos termos do art. 49 do Código de Defesa do Consumidor.
          </Item>
          <Item n="5.2">
            O direito de arrependimento prevalece sobre as multas previstas na Cláusula 6.
          </Item>
        </Clausula>

        <Clausula numero={6} titulo="Cancelamento por iniciativa do Turista">
          <Item n="6.1">
            Decorrido o prazo da Cláusula 5, o cancelamento por iniciativa do Turista sujeita-se à
            seguinte política progressiva:
            <Quadro
              titulo="Quadro 1. Multa e reembolso conforme a antecedência"
              colunas={['Momento do cancelamento', 'Multa', 'Reembolso']}
              linhas={[
                ['a) 7 dias ou mais antes do início do Passeio', 'Não há', '100%'],
                ['b) Menos de 7 dias e até 48 horas antes do início', '50%', '50%'],
                [
                  'c) Menos de 48 horas antes do início, após o início do Passeio ou em caso de não comparecimento',
                  '70%',
                  '30%',
                ],
              ]}
            />
          </Item>
          <Item n="6.2">Os percentuais incidem sobre o valor efetivamente pago pelo Turista.</Item>
          <Item n="6.3">
            A antecedência é contada a partir do horário de início do Passeio informado na Reserva.
          </Item>
          <Item n="6.4">
            Situações excepcionais ocorridas a menos de 48 horas do início, tais como doença,
            acidente ou emergência familiar, podem ser analisadas pelo atendimento da CAPI, caso a
            caso.
          </Item>
          <Item n="6.5">O Valor Retido é destinado ao Prestador responsável pelo Passeio.</Item>
          <Item n="6.6">
            A título exemplificativo, para uma Reserva de R$ 400,00 feita no dia 1º para um Passeio
            no dia 20, com prazo de arrependimento encerrado no dia 8:
            <Quadro
              titulo="Quadro 2. Exemplo de aplicação"
              colunas={['Data do cancelamento', 'Regra aplicável', 'Reembolso', 'Valor Retido']}
              linhas={[
                ['Dia 5', 'Cláusula 5 (arrependimento)', 'R$ 400,00', 'R$ 0,00'],
                ['Dia 10', 'Item 6.1, a', 'R$ 400,00', 'R$ 0,00'],
                ['Dia 15', 'Item 6.1, b', 'R$ 200,00', 'R$ 200,00'],
                ['Dia 19, à noite', 'Item 6.1, c', 'R$ 120,00', 'R$ 280,00'],
                ['Dia 20, sem comparecer', 'Item 6.1, c', 'R$ 120,00', 'R$ 280,00'],
              ]}
            />
          </Item>
          <Item n="6.7">
            Em razão do item 5.2, a Reserva feita com 7 dias ou menos de antecedência em relação ao
            Passeio permanece sujeita ao reembolso integral enquanto não iniciado o Passeio.
          </Item>
        </Clausula>

        <Clausula
          numero={7}
          titulo="Fechamento do parque, condições climáticas e outros imprevistos"
        >
          <Item n="7.1">
            <strong>Fechamento oficial do parque ou risco climático severo.</strong> Não sendo
            possível realizar o Passeio com segurança:
            <Alineas>
              <li>
                busca-se, em primeiro lugar, o reagendamento sem custo ou a adaptação para outro
                Roteiro aberto e seguro, mediante concordância do Turista e do Prestador;
              </li>
              <li>
                não sendo possível, o Turista recebe reembolso integral ou, se preferir, crédito
                para Reserva futura;
              </li>
              <li>
                não há Valor Retido. O mesmo tratamento aplica-se à interdição de estrada e a outros
                eventos alheios à vontade das partes.
              </li>
            </Alineas>
          </Item>
          <Item n="7.2">
            <strong>Chuva leve ou imprevisto pessoal do Turista.</strong> Estando o parque aberto e
            o Passeio em condições seguras, aplica-se a Cláusula 6, salvo se o Prestador optar por
            liberar o reagendamento.
          </Item>
          <Item n="7.3">
            <strong>Imprevisto do Prestador.</strong> Tenta-se a substituição por outro Prestador
            credenciado ou o reagendamento, mediante concordância do Turista. Não sendo possível, o
            Turista recebe reembolso integral, de forma automática, com aviso por e-mail. O mesmo se
            aplica quando o grupo mínimo não é atingido, quando o Prestador deixa a Plataforma e
            quando o cancelamento parte da CAPI.
          </Item>
          <Item n="7.4">
            O fechamento oficial é o determinado pelo órgão gestor da unidade visitada. Em campo, a
            avaliação das condições de segurança cabe ao Prestador, que não deve realizar o Passeio
            se elas não estiverem presentes.
          </Item>
          <Item n="7.5">
            O Prestador deve comunicar a ocorrência à CAPI assim que dela tiver conhecimento, pelo
            canal de atendimento, com o comunicado do parque ou registro fotográfico das condições
            do local.
          </Item>
          <Item n="7.6">
            Entre as alternativas de nova data, outro Roteiro, outro Prestador ou reembolso,
            prevalece sempre a escolha do Turista.
          </Item>
        </Clausula>

        <Clausula numero={8} titulo="Forma do reembolso">
          <Item n="8.1">
            O reembolso é feito pelo mesmo PIX utilizado no pagamento, para a conta de origem.
          </Item>
          <Item n="8.2">
            A CAPI solicita o estorno no mesmo dia do cancelamento. O prazo de crédito depende do
            processador de pagamento e da instituição do Turista.
          </Item>
        </Clausula>

        <Capitulo numero="Capítulo IV" titulo="Responsabilidades e conduta" />

        <Clausula numero={9} titulo="Responsabilidades">
          <Item n="9.1">
            Compete à CAPI:
            <Alineas>
              <li>o funcionamento da Plataforma e do processo de reserva e pagamento;</li>
              <li>
                a exatidão das informações que ela própria publica, tais como preço, data, horário e
                ponto de encontro;
              </li>
              <li>
                a verificação da credencial dos guias e condutores antes da liberação do perfil;
              </li>
              <li>o processamento dos reembolsos previstos neste instrumento;</li>
              <li>o atendimento e a mediação de reclamações entre Turista e Prestador.</li>
            </Alineas>
          </Item>
          <Item n="9.2">
            Compete ao Prestador:
            <Alineas>
              <li>executar o Passeio conforme anunciado;</li>
              <li>
                conduzir o grupo com segurança e observar as normas do local visitado, inclusive as
                regras do parque nacional;
              </li>
              <li>manter a credencial válida.</li>
            </Alineas>
          </Item>
          <Item n="9.3">
            Compete ao Turista:
            <Alineas>
              <li>comparecer ao ponto de encontro no horário;</li>
              <li>informar ao Prestador, antes do Passeio, condições que exijam cuidado;</li>
              <li>seguir as orientações do Prestador e as regras do local.</li>
            </Alineas>
          </Item>
          <Item n="9.4">
            A repartição de atribuições desta Cláusula não afasta nem limita os direitos assegurados
            ao Turista pelo Código de Defesa do Consumidor.
          </Item>
          <Item n="9.5">
            As reclamações relativas a um Passeio são recebidas pelo atendimento da CAPI, que
            intermedeia a solução junto ao Prestador.
          </Item>
        </Clausula>

        <Clausula numero={10} titulo="Participantes, saúde e acessibilidade">
          <Item n="10.1">
            Menores de idade somente participam de Passeios acompanhados do responsável ou de adulto
            por ele autorizado. O Prestador pode recusar o embarque se essa condição não for
            cumprida.
          </Item>
          <Item n="10.2">
            Informações de saúde, mobilidade ou acessibilidade são comunicadas ao Prestador somente
            na medida necessária à preparação e à segurança do Passeio. É vedado ao Prestador exigir
            laudos, exames ou documentos médicos.
          </Item>
        </Clausula>

        <Clausula numero={11} titulo="Condutas vedadas e sanções">
          <Item n="11.1">
            É vedado ao usuário da Plataforma:
            <Alineas>
              <li>utilizar dados falsos ou de terceiros sem autorização;</li>
              <li>
                burlar o pagamento, ajustar pagamento fora da Plataforma para Passeios nela
                anunciados ou revender Reservas;
              </li>
              <li>
                publicar avaliações falsas, ofensivas ou que contenham dados pessoais de terceiros;
              </li>
              <li>tentar acessar áreas ou dados para os quais não tenha permissão.</li>
            </Alineas>
          </Item>
          <Item n="11.2">
            O descumprimento sujeita a conta à suspensão ou ao encerramento, mediante aviso ao
            titular com a indicação do motivo.
          </Item>
          <Item n="11.3">
            As Reservas já pagas por Turistas afetados pela suspensão de um Prestador são
            reembolsadas integralmente.
          </Item>
        </Clausula>

        <Clausula numero={12} titulo="Avaliações">
          <Item n="12.1">
            Após o Passeio, o Turista pode avaliar o Prestador. A avaliação é pública e identificada
            pelo primeiro nome do Turista.
          </Item>
          <Item n="12.2">
            A CAPI pode remover avaliações que violem a Cláusula 11 ou que contenham dados pessoais
            sensíveis. Avaliações não são removidas pelo simples fato de serem negativas.
          </Item>
        </Clausula>

        <Capitulo numero="Capítulo V" titulo="Proteção de dados pessoais" />

        <Clausula numero={13} titulo="Dados do Prestador tratados pela CAPI">
          <Item n="13.1">
            A CAPI é a controladora dos dados pessoais do Prestador, tratados nos termos da Lei nº
            13.709/2018 (LGPD), conforme o quadro a seguir:
            <Quadro
              titulo="Quadro 3. Tratamento dos dados do Prestador"
              colunas={['Dados', 'Finalidade e base legal', 'Prazo de guarda']}
              linhas={[
                [
                  'Nome, e-mail, CPF, foto, biografia, regiões e especialidades',
                  'Acesso à conta e exibição do perfil público. Execução de contrato (art. 7º, V)',
                  'Enquanto o Prestador estiver ativo na Plataforma',
                ],
                [
                  'Tipo, número e comprovante da credencial',
                  'Verificação da habilitação. Obrigação legal (art. 7º, II; Leis nº 8.623/1993 e nº 11.771/2008)',
                  'Comprovante eliminado em até 30 dias após o encerramento do cadastro',
                ],
                [
                  'Registros dos Passeios realizados',
                  'Obrigações fiscais e contábeis e exercício regular de direitos (art. 7º, II e VI)',
                  '5 anos, com anonimização ao final',
                ],
                [
                  'Agência: razão social, CNPJ, WhatsApp, logo e dados do responsável',
                  'Verificação da agência e exibição do perfil. Execução de contrato (art. 7º, V)',
                  'Enquanto a agência estiver ativa na Plataforma',
                ],
              ]}
            />
          </Item>
          <Item n="13.2">
            O CPF não é armazenado em formato legível: a CAPI mantém apenas um código derivado (
            <em>hash</em>), que não permite recuperar o número.
          </Item>
          <Item n="13.3">
            Os comprovantes de credencial são mantidos em área de armazenamento privada, acessível
            somente à equipe responsável pela verificação.
          </Item>
          <Item n="13.4">
            A CAPI não comercializa dados pessoais. O compartilhamento restringe-se ao necessário
            com fornecedores de hospedagem, armazenamento, envio de e-mails, processamento de
            pagamentos e monitoramento, e com autoridades públicas, quando exigido por lei ou ordem
            judicial.
          </Item>
          <Item n="13.5">
            Parte desses fornecedores mantém dados fora do Brasil, sobretudo nos Estados Unidos e na
            União Europeia. As transferências observam o art. 33 da LGPD e a Resolução CD/ANPD nº
            19/2024.
          </Item>
          <Item n="13.6">
            O Prestador pode exercer os direitos do art. 18 da LGPD, entre eles confirmação, acesso,
            correção, portabilidade e eliminação, pelo canal{' '}
            <a href={`mailto:${SUPORTE}`} style={linkStyle}>
              {SUPORTE}
            </a>
            . A CAPI responde em até 15 (quinze) dias.
          </Item>
          <Item n="13.7">
            Não ficando satisfeito com a resposta, o Prestador pode apresentar reclamação à
            Autoridade Nacional de Proteção de Dados (ANPD).
          </Item>
        </Clausula>

        <Clausula numero={14} titulo="Dados de Turistas recebidos pelo Prestador">
          <Item n="14.1">
            Para a execução do Passeio, o Prestador recebe o nome, o telefone, o e-mail e o número
            de participantes da Reserva e, quando necessário, informação de saúde ou acessibilidade.
          </Item>
          <Item n="14.2">
            Ao receber esses dados, o Prestador passa a responder pelo uso que deles fizer, nos
            termos da LGPD, e obriga-se a:
            <Alineas>
              <li>utilizá-los exclusivamente para a execução do Passeio;</li>
              <li>
                não os incluir em listas de transmissão nem enviar ofertas sem autorização do
                Turista;
              </li>
              <li>não os repassar a terceiros;</li>
              <li>
                utilizar informação de saúde ou acessibilidade apenas para a segurança do Passeio e
                eliminá-la após a sua realização;
              </li>
              <li>não divulgar nome ou imagem de Turista sem autorização;</li>
              <li>
                comunicar imediatamente à CAPI a perda de aparelho ou a suspeita de acesso indevido
                aos dados.
              </li>
            </Alineas>
          </Item>
        </Clausula>

        <Capitulo numero="Capítulo VI" titulo="Disposições finais" />

        <Clausula numero={15} titulo="Alterações">
          <Item n="15.1">
            A CAPI pode atualizar este instrumento. As alterações relevantes são comunicadas por
            e-mail com antecedência mínima de 15 (quinze) dias.
          </Item>
          <Item n="15.2">
            As Reservas já efetuadas permanecem regidas pela versão vigente na data em que foram
            feitas.
          </Item>
        </Clausula>

        <Clausula numero={16} titulo="Lei aplicável e foro">
          <Item n="16.1">Este instrumento é regido pela legislação brasileira.</Item>
          <Item n="16.2">
            Nas relações com Turistas, as ações podem ser propostas no foro do domicílio do
            consumidor, nos termos do art. 101, I, do Código de Defesa do Consumidor.
          </Item>
          <Item n="16.3">
            Na relação entre a CAPI e o Prestador, observa-se o disposto no Contrato de
            Intermediação.
          </Item>
        </Clausula>

        <Clausula numero={17} titulo="Atendimento">
          <Item n="17.1">
            Canal de atendimento da CAPI: e-mail{' '}
            <a href={`mailto:${SUPORTE}`} style={linkStyle}>
              {SUPORTE}
            </a>
            .
          </Item>
        </Clausula>

        <Capitulo numero="Anexo" titulo="Referências normativas" />
        <ul style={{ paddingLeft: 'var(--space-6)', display: 'grid', gap: 'var(--space-2)' }}>
          <li>Lei nº 8.078/1990 (Código de Defesa do Consumidor): arts. 49, 51, IV, e 101, I.</li>
          <li>Lei nº 10.406/2002 (Código Civil): arts. 393 e 413.</li>
          <li>
            Lei nº 11.771/2008 (Lei Geral do Turismo), com as alterações da Lei nº 14.978/2024.
          </li>
          <li>Lei nº 8.623/1993 (profissão de guia de turismo).</li>
          <li>Lei nº 13.709/2018 (LGPD): arts. 7º, 18 e 33; Resolução CD/ANPD nº 19/2024.</li>
          <li>Superior Tribunal de Justiça, REsp 1.580.278, 3ª Turma, 2018.</li>
        </ul>
      </article>
    </main>
  )
}
