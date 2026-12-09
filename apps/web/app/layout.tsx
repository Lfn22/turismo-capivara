import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Suspense } from 'react'
import { Providers } from './providers'
import { PostHogProvider } from '@/src/components/providers/PostHogProvider'
import { UtmCapture } from '@/src/components/tracking/UtmCapture'
import { MetaPixel } from '@/src/components/tracking/MetaPixel'
import { ConsentBanner } from '@/src/components/providers/ConsentBanner'
import { ToastProvider } from '@/src/components/providers/ToastProvider'
import { estadoLancamento, parseLancamento } from '@/src/lib/lancamento'
import { LancamentoProvider } from '@/src/components/providers/LancamentoProvider'

// Interface: Plus Jakarta Sans. Momentos de marca (hero, nome de destino): Playfair Display.
// Arquivos locais (subset latin, fontes variáveis do Google Fonts): o build não depende de baixar do Google.
const jakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin.woff2',
  weight: '200 800',
  variable: '--font-jakarta',
  display: 'swap',
})

const playfair = localFont({
  src: './fonts/playfair-display-latin.woff2',
  weight: '600 700',
  variable: '--font-playfair',
  display: 'swap',
})

// URL pública usada nos links absolutos de Open Graph/Twitter (imagem de prévia ao compartilhar).
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  process.env.NEXTAUTH_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3000')

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { template: '%s | CAPI', default: 'CAPI' },
  description: 'Encontre guias certificados, compare roteiros e reserve com PIX.',
  manifest: '/manifest.json',
  openGraph: {
    type: 'website',
    siteName: 'CAPI',
    title: 'CAPI — Guias de Turismo',
    description: 'caminho entre quem explora e quem opera',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'CAPI — Guias de Turismo' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CAPI — Guias de Turismo',
    description: 'caminho entre quem explora e quem opera',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#f7f5f2',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="light" className={`${jakarta.variable} ${playfair.variable}`}>
      <body className="antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[9999] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-base focus:font-semibold focus:shadow-lg focus:ring-2 focus:ring-[var(--ochre)]"
        >
          Ir para o conteúdo principal
        </a>
        <Providers>
          <LancamentoProvider
            iso={process.env.LANCAMENTO ?? null}
            preLancamentoInicial={
              estadoLancamento(parseLancamento(process.env.LANCAMENTO)).preLancamento
            }
          >
            <ToastProvider>
              <Suspense fallback={null}>
                <UtmCapture />
                <MetaPixel />
                <PostHogProvider>
                  <div id="main-content" tabIndex={-1} className="outline-none">
                    {children}
                  </div>
                </PostHogProvider>
              </Suspense>
            </ToastProvider>
          </LancamentoProvider>
        </Providers>
        <ConsentBanner />
      </body>
    </html>
  )
}
