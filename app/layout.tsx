import type { Metadata } from 'next'
import './globals.css'
import './map.css'

export const metadata: Metadata = {
  title: 'Spotter — Trip & ELD Planner',
  description: 'FMCSA trip planner with route mapping and daily ELD log sheets',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
