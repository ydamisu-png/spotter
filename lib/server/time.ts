import { addDays, addHours, addMilliseconds, addMinutes, addSeconds } from 'date-fns'
import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { TIME_ZONE } from './config'

export { TIME_ZONE }

export function nowInTimeZone(): Date {
  return toZonedTime(new Date(), TIME_ZONE)
}

export function tripStartTime(): Date {
  const now = nowInTimeZone()
  return fromZonedTime(
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0, 0),
    TIME_ZONE,
  )
}

export function calendarDate(d: Date): string {
  const z = toZonedTime(d, TIME_ZONE)
  const y = z.getFullYear()
  const m = String(z.getMonth() + 1).padStart(2, '0')
  const day = String(z.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function startOfCalendarDay(dayIso: string): Date {
  const [y, m, d] = dayIso.split('-').map(Number)
  return fromZonedTime(new Date(y, m - 1, d, 0, 0, 0, 0), TIME_ZONE)
}

export function addHoursToDate(d: Date, hours: number): Date {
  return addHours(d, hours)
}

export function addDaysToDate(d: Date, days: number): Date {
  return addDays(d, days)
}

export function diffHours(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / 3_600_000
}

export function midnightAfter(d: Date): Date {
  const z = toZonedTime(d, TIME_ZONE)
  const next = new Date(z.getFullYear(), z.getMonth(), z.getDate() + 1, 0, 0, 0, 0)
  return fromZonedTime(next, TIME_ZONE)
}

export function formatTime(d: Date): string {
  const z = toZonedTime(d, TIME_ZONE)
  return `${String(z.getHours()).padStart(2, '0')}:${String(z.getMinutes()).padStart(2, '0')}`
}

export function parseDayIso(dayIso: string): Date {
  return startOfCalendarDay(dayIso)
}

export function addDuration(d: Date, hours: number): Date {
  return addMilliseconds(d, hours * 3_600_000)
}

export function addMinutesToDate(d: Date, minutes: number): Date {
  return addMinutes(d, minutes)
}

export function addSecondsToDate(d: Date, seconds: number): Date {
  return addSeconds(d, seconds)
}
