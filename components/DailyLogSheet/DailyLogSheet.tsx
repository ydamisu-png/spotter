'use client'

import { Fragment, useRef, useState } from 'react'
import type { DailyLog, LogSegment } from '@/types'
import { downloadLogPdf, type LogPageSize } from '@/utils/downloadLogPdf'
import './DailyLogSheet.css'

const STATUS_ROWS: { key: LogSegment['status']; label: string }[] = [
  { key: 'off_duty', label: 'Off Duty' },
  { key: 'sleeper', label: 'Sleeper Berth' },
  { key: 'driving', label: 'Driving' },
  { key: 'on_duty', label: 'On Duty (not driving)' },
]

const HOUR_LABELS = [
  'Mid',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  'Noon',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
]

function formatHourTotal(hours: number): string {
  return hours.toFixed(2)
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function timeToPercent(time: string): number {
  return (timeToMinutes(time) / (24 * 60)) * 100
}

function rowCenterY(rowIndex: number): number {
  return ((rowIndex + 0.5) / STATUS_ROWS.length) * 100
}

interface Props {
  log: DailyLog
}

export default function DailyLogSheet({ log }: Props) {
  const sheetRef = useRef<HTMLElement>(null)
  const [downloading, setDownloading] = useState<LogPageSize | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const date = new Date(log.date + 'T12:00:00')
  const month = date.toLocaleDateString(undefined, { month: 'long' })
  const day = date.getDate()
  const year = date.getFullYear()

  const remarks = log.segments.filter((s) => s.remark && s.remark !== 'Off duty')

  const totalsByStatus: Record<LogSegment['status'], number> = {
    off_duty: log.totals.off_duty,
    sleeper: log.totals.sleeper,
    driving: log.totals.driving,
    on_duty: log.totals.on_duty,
  }

  const dutySegments = [...log.segments]
    .filter((s) => STATUS_ROWS.some((r) => r.key === s.status))
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
    .flatMap((seg) => {
      const rowIndex = STATUS_ROWS.findIndex((r) => r.key === seg.status)
      if (rowIndex < 0) return []
      const x1 = timeToPercent(seg.start)
      const x2 = timeToPercent(seg.end)
      if (x2 <= x1) return []
      return [{ x1, x2, y: rowCenterY(rowIndex), key: `${seg.start}-${seg.status}` }]
    })

  const handleDownload = async (pageSize: LogPageSize) => {
    if (!sheetRef.current) return
    setDownloading(pageSize)
    setDownloadError(null)
    try {
      await downloadLogPdf(sheetRef.current, pageSize, `driver-log-${log.date}-${pageSize}.pdf`)
    } catch {
      setDownloadError('Failed to generate PDF. Please try again.')
    } finally {
      setDownloading(null)
    }
  }

  const downloadBtnClass =
    'cursor-pointer rounded-default border border-border bg-surface px-3.5 py-2 text-[0.85rem] font-medium text-text transition-colors hover:border-accent hover:text-accent disabled:cursor-wait disabled:opacity-65'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          className={downloadBtnClass}
          disabled={downloading !== null}
          onClick={() => handleDownload('a4')}
        >
          {downloading === 'a4' ? 'Generating…' : 'Download A4 PDF'}
        </button>
        <button
          type="button"
          className={downloadBtnClass}
          disabled={downloading !== null}
          onClick={() => handleDownload('b5')}
        >
          {downloading === 'b5' ? 'Generating…' : 'Download B5 PDF'}
        </button>
        {downloadError && <span className="text-[0.85rem] text-red-600">{downloadError}</span>}
      </div>

      <article ref={sheetRef} className="log-sheet">
        <header className="log-sheet-top">
          <div className="log-sheet-title-block">
            <h3 className="log-sheet-title">Drivers Daily Log</h3>
            <p className="log-sheet-subtitle">(24 hours)</p>
          </div>

          <div className="log-sheet-date-block">
            <div className="log-sheet-date-row">
              <span className="log-sheet-date-value">{month}</span>
              <span className="log-sheet-date-sep">/</span>
              <span className="log-sheet-date-value">{day}</span>
              <span className="log-sheet-date-sep">/</span>
              <span className="log-sheet-date-value">{year}</span>
            </div>
            <div className="log-sheet-date-labels">
              <span>(month)</span>
              <span>(day)</span>
              <span>(year)</span>
            </div>
          </div>

          <p className="log-sheet-filing-note">
            Original — File at home terminal. Duplicate — Driver retains in his/her possession for 8 days.
          </p>
        </header>

        <div className="log-sheet-route">
          <div className="log-sheet-field-line">
            <span className="log-sheet-field-label">From:</span>
            <span className="log-sheet-field-value">{log.from_location}</span>
          </div>
          <div className="log-sheet-field-line">
            <span className="log-sheet-field-label">To:</span>
            <span className="log-sheet-field-value">{log.to_location}</span>
          </div>
        </div>

        <div className="log-sheet-meta">
          <div className="log-sheet-meta-left">
            <div className="log-sheet-miles-row">
              <div className="log-sheet-box">
                <span className="log-sheet-box-label">Total Miles Driving Today</span>
                <span className="log-sheet-box-value">{log.total_miles}</span>
              </div>
              <div className="log-sheet-box">
                <span className="log-sheet-box-label">Total Mileage Today</span>
                <span className="log-sheet-box-value">—</span>
              </div>
            </div>
            <div className="log-sheet-box log-sheet-box-wide">
              <span className="log-sheet-box-label">
                Truck/Tractor and Trailer Numbers or License Plate(s)/State (show each unit)
              </span>
              <span className="log-sheet-box-value">&nbsp;</span>
            </div>
          </div>

          <div className="log-sheet-meta-right">
            <div className="log-sheet-field-line">
              <span className="log-sheet-field-value">{log.carrier_name}</span>
              <span className="log-sheet-field-caption">Name of Carrier or Carriers</span>
            </div>
            <div className="log-sheet-field-line">
              <span className="log-sheet-field-value">{log.carrier_address}</span>
              <span className="log-sheet-field-caption">Main Office Address</span>
            </div>
            <div className="log-sheet-field-line">
              <span className="log-sheet-field-value">{log.home_terminal}</span>
              <span className="log-sheet-field-caption">Home Terminal Address</span>
            </div>
          </div>
        </div>

        <div className="log-duty-grid">
          <div className="log-duty-labels-header log-duty-grid-header" aria-hidden="true" />
          <div className="log-duty-hour-header log-duty-grid-header">
            {HOUR_LABELS.map((label, i) => (
              <span key={`${label}-${i}`} className="log-duty-hour-label">
                {label}
              </span>
            ))}
          </div>
          <div className="log-duty-totals-header log-duty-grid-header">Total Hours</div>

          {STATUS_ROWS.map((row, i) => {
            const isLast = i === STATUS_ROWS.length - 1
            const rowClass = isLast ? ' log-duty-grid-row-last' : ''
            return (
              <Fragment key={row.key}>
                <div className={`log-duty-row-label${rowClass}`} style={{ gridRow: i + 2 }}>
                  <span className="log-duty-row-num">{i + 1}.</span>
                  {row.label}
                </div>
                <div className={`log-duty-row${rowClass}`} style={{ gridRow: i + 2 }}>
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div key={hour} className="log-duty-hour-cell">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                  ))}
                </div>
                <div className={`log-duty-total-cell${rowClass}`} style={{ gridRow: i + 2 }}>
                  {formatHourTotal(totalsByStatus[row.key])}
                </div>
              </Fragment>
            )
          })}

          <div className="log-duty-graph-overlay" aria-hidden="true">
            <svg className="log-duty-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
              {dutySegments.map((seg) => (
                <line
                  key={seg.key}
                  x1={seg.x1}
                  y1={seg.y}
                  x2={seg.x2}
                  y2={seg.y}
                  stroke="#111"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>
          </div>
        </div>

        <section className="log-sheet-remarks">
          <h4 className="log-sheet-section-title">Remarks</h4>
          <div className="log-sheet-remarks-body">
            {remarks.length > 0 ? (
              <ul className="log-sheet-remarks-list">
                {remarks.map((s, i) => (
                  <li key={i}>
                    {s.start}–{s.end} {s.location}: {s.remark}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="log-sheet-remarks-empty">&nbsp;</p>
            )}
          </div>
          <div className="log-sheet-shipping">
            <strong>Shipping Documents:</strong>
            <div className="log-sheet-shipping-row">
              <span>DVL or Manifest No. or</span>
              <span className="log-sheet-shipping-line" />
            </div>
            <div className="log-sheet-shipping-row">
              <span>Shipper &amp; Commodity</span>
              <span className="log-sheet-shipping-line" />
            </div>
          </div>
          <p className="log-sheet-remarks-note">
            Enter name of place you reported and where released from work and when and where each change of duty
            occurred. Use time standard of home terminal.
          </p>
        </section>

        <section className="log-sheet-recap">
          <div className="log-sheet-recap-title">Recap: Complete at end of day</div>
          <table className="log-sheet-recap-table">
            <thead>
              <tr>
                <th rowSpan={2}>On duty hours today, Total lines 3 &amp; 4</th>
                <th colSpan={3}>70 Hour / 8 Day Drivers</th>
                <th colSpan={3}>60 Hour / 7 Day Drivers</th>
              </tr>
              <tr>
                <th>A</th>
                <th>B</th>
                <th>C</th>
                <th>A</th>
                <th>B</th>
                <th>C</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{formatHourTotal(log.recap.on_duty_today)}</td>
                <td>{formatHourTotal(log.recap.last_7_days)}</td>
                <td>{formatHourTotal(log.recap.available_tomorrow)}</td>
                <td>{formatHourTotal(log.recap.last_8_days)}</td>
                <td>—</td>
                <td>—</td>
                <td>—</td>
              </tr>
            </tbody>
          </table>
          <div className="log-sheet-recap-labels">
            <span />
            <span>A. Total hours on duty last 7 days including today.</span>
            <span>B. Total hours available tomorrow 70 hr. minus A*</span>
            <span>C. Total hours on duty last 8 days including today.</span>
            <span>A. Total hours on duty last 6 days including today.</span>
            <span>B. Total hours available tomorrow 60 hr. minus A*</span>
            <span>C. Total hours on duty last 7 days including today.</span>
          </div>
          <p className="log-sheet-recap-footnote">
            *If you took 34 consecutive hours off duty you have 60/70 hours available
          </p>
        </section>
      </article>
    </div>
  )
}
