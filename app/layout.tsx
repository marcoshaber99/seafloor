import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { YEARS, DEFAULT_YEAR, SOURCE } from '@/lib/constants'
import './globals.css'

const SITE_URL = 'https://seafloor.pages.dev'

const description = `Explore EU shipping emissions from ${YEARS[0]} to ${DEFAULT_YEAR} using THETIS-MRV reports. Search ships by IMO and compare emissions by ship type and inferred registry.`

const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  weight: '100 800',
  variable: '--font-jetbrains',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Seafloor — EU Shipping Emissions Globe',
  description,
  applicationName: 'Seafloor',
  authors: [{ name: 'Marco Haber' }],
  creator: 'Marco Haber',
  keywords: [
    'shipping emissions',
    'EU MRV',
    'THETIS-MRV',
    'maritime emissions',
    'EU ETS',
    'data visualization',
    '3D globe',
  ],
  openGraph: {
    title: 'Seafloor — EU Shipping Emissions Globe',
    description,
    url: SITE_URL,
    siteName: 'Seafloor',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Seafloor — EU shipping emissions globe' }],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/og.png'],
    title: 'Seafloor — EU Shipping Emissions Globe',
    description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
  manifest: '/manifest.webmanifest',
  alternates: {
    canonical: '/',
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  appleWebApp: {
    title: 'Seafloor',
    statusBarStyle: 'black-translucent',
    capable: true,
  },
  category: 'Data Visualization',
}

export const viewport: Viewport = {
  themeColor: '#000000',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Seafloor',
    url: SITE_URL,
    description,
    applicationCategory: 'DataVisualization',
    operatingSystem: 'All',
    browserRequirements: 'JavaScript for interactions and WebGL 2 for the globe',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    author: {
      '@type': 'Person',
      name: 'Marco Haber',
    },
    about: {
      '@type': 'Dataset',
      name: 'THETIS-MRV EU Shipping Emissions',
      description,
      temporalCoverage: `${YEARS[0]}/${DEFAULT_YEAR}`,
      url: SOURCE,
      creator: {
        '@type': 'Organization',
        name: 'European Maritime Safety Agency (EMSA)',
      },
    },
  }

  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  )
}
