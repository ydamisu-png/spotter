'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import TripForm from '@/components/TripForm'
import StopsList from '@/components/StopsList'
import DailyLogSheet from '@/components/DailyLogSheet/DailyLogSheet'
import { planTrip } from '@/api/tripApi'
import type { TripPlanRequest, TripPlanResponse } from '@/types'

const RouteMap = dynamic(() => import('@/components/RouteMap'), {
  ssr: false,
  loading: () => (
    <div className="mb-6 flex h-[420px] items-center justify-center rounded-default border border-border bg-surface text-muted">
      Loading map…
    </div>
  ),
})

export default function SpotterApp() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<TripPlanResponse | null>(null)
  const [activeLog, setActiveLog] = useState<number | null>(null)

  const handleSubmit = async (data: TripPlanRequest) => {
    setLoading(true)
    setError(null)
    setResult(null)
    setActiveLog(null)
    try {
      const response = await planTrip(data)
      setResult(response)
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : null
      setError(msg || 'Failed to plan trip. Check locations and try again.')
      setResult(null)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-gradient-to-br from-slate-800 to-slate-900 px-8 py-5">
        <div>
          <h1 className="m-0 text-[1.75rem] tracking-tight">Spotter</h1>
          <p className="mt-1 text-[0.95rem] text-muted">Trip planner with FMCSA-compliant ELD daily logs</p>
        </div>
      </header>

      <main className="grid flex-1 grid-cols-1 lg:grid-cols-[340px_1fr]">
        <aside className="overflow-y-auto border-border bg-surface p-6 max-lg:border-b lg:border-r">
          <TripForm onSubmit={handleSubmit} loading={loading} />
          {error && (
            <div className="mt-4 rounded-lg border border-danger bg-red-500/15 px-3 py-3 text-sm text-red-300">
              {error}
            </div>
          )}
          {result && <StopsList stops={result.stops} />}
        </aside>

        <section className="overflow-y-auto px-8 py-6 pb-8">
          {!result && !loading && (
            <div className="flex min-h-[400px] flex-col items-center justify-center text-center text-muted">
              <h2 className="mb-2 text-text">Plan your route</h2>
              <p>
                Enter trip locations and your current 70/8 cycle hours. Spotter will compute the route,
                schedule fuel and rest stops, and generate filled driver daily log sheets.
              </p>
            </div>
          )}

          {loading && (
            <div className="flex min-h-[400px] flex-col items-center justify-center text-center text-muted">
              Calculating route and HOS logs…
            </div>
          )}

          {result && !loading && (
            <>
              <RouteMap
                data={result}
                selectedLog={activeLog !== null ? (result.daily_logs[activeLog] ?? null) : null}
              />
              <div className="rounded-default border border-border bg-surface p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                  <h2 className="m-0 text-[1.1rem]">Daily Log Sheets</h2>
                  <div className="flex flex-wrap gap-2">
                    {result.daily_logs.map((log, i) => (
                      <button
                        key={log.date}
                        type="button"
                        className={
                          activeLog === i
                            ? 'cursor-pointer rounded-full border border-accent bg-accent px-3.5 py-1.5 text-white'
                            : 'cursor-pointer rounded-full border border-border bg-transparent px-3.5 py-1.5 text-muted'
                        }
                        onClick={() => setActiveLog((current) => (current === i ? null : i))}
                      >
                        {new Date(log.date + 'T12:00:00').toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </button>
                    ))}
                  </div>
                </div>
                {activeLog !== null ? (
                  <DailyLogSheet log={result.daily_logs[activeLog]} />
                ) : (
                  <p className="my-8 text-center text-[0.95rem] text-muted">
                    Select a date to view that day&apos;s log sheet.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
