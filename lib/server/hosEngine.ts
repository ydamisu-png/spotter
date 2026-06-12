import { locationAtMile, type MileMarkers } from './routing'
import {
  addDaysToDate,
  addDuration,
  calendarDate,
  diffHours,
  formatTime,
  midnightAfter,
  parseDayIso,
  startOfCalendarDay,
  tripStartTime,
} from './time'

const AVG_SPEED_MPH = 55
const MAX_DRIVE_HRS = 11
const MAX_WINDOW_HRS = 14
const BREAK_AFTER_DRIVE_HRS = 8
const BREAK_DURATION_MIN = 30
const REST_HRS = 10
const FUEL_INTERVAL_MI = 1000
const PICKUP_HRS = 1
const DROPOFF_HRS = 1
const PRETRIP_MIN = 30
const POSTTRIP_MIN = 30
const FUEL_MIN = 30
const MAX_CYCLE_HRS = 70
const CYCLE_DAYS = 8

export type DutyStatus = 'off_duty' | 'sleeper' | 'driving' | 'on_duty'

export interface DutySegment {
  status: DutyStatus
  start: Date
  end: Date
  location: string
  remark: string
  miles: number
  start_mile: number
  end_mile: number
}

export interface Stop {
  type: string
  location: string
  lat: number
  lng: number
  time: Date
  description: string
}

interface ShiftState {
  active: boolean
  window_start: Date | null
  driving_hrs: number
  driving_since_break: number
}

export interface DailyLogTotals {
  off_duty: number
  sleeper: number
  driving: number
  on_duty: number
}

export interface DailyLogRecap {
  on_duty_today: number
  last_7_days: number
  available_tomorrow: number
  last_8_days: number
}

export interface DailyLogSegment {
  status: DutyStatus
  start: string
  end: string
  location: string
  remark: string
}

export interface DailyLogEntry {
  date: string
  from_location: string
  to_location: string
  total_miles: number
  route_start_mile: number | null
  route_end_mile: number | null
  segments: DailyLogSegment[]
  totals: DailyLogTotals
  recap: DailyLogRecap
}

export interface HOSResult {
  segments: DutySegment[]
  stops: Stop[]
  daily_logs: DailyLogEntry[]
}

function calendarDaysDiff(earlierDayIso: string, laterDayIso: string): number {
  const earlier = parseDayIso(earlierDayIso)
  const later = parseDayIso(laterDayIso)
  return Math.round((later.getTime() - earlier.getTime()) / 86_400_000)
}

function createDutySegment(
  status: DutyStatus,
  start: Date,
  end: Date,
  location: string,
  remark = '',
  miles = 0,
  start_mile = 0,
  end_mile = 0,
): DutySegment {
  return { status, start, end, location, remark, miles, start_mile, end_mile }
}

export class HOSSimulator {
  mile_markers: MileMarkers
  pickup_mile: number
  dropoff_mile: number
  pickup_location: string
  dropoff_location: string
  cycle_used_hrs: number

  segments: DutySegment[] = []
  stops: Stop[] = []
  shift: ShiftState = {
    active: false,
    window_start: null,
    driving_hrs: 0,
    driving_since_break: 0,
  }
  current_time: Date
  miles_completed = 0
  miles_since_fuel = 0
  pickup_done = false
  dropoff_done = false
  daily_on_duty: Record<string, number> = {}

  constructor(params: {
    mile_markers: MileMarkers
    pickup_mile: number
    dropoff_mile: number
    pickup_location: string
    dropoff_location: string
    cycle_used_hrs: number
  }) {
    this.mile_markers = params.mile_markers
    this.pickup_mile = params.pickup_mile
    this.dropoff_mile = params.dropoff_mile
    this.pickup_location = params.pickup_location
    this.dropoff_location = params.dropoff_location
    this.cycle_used_hrs = params.cycle_used_hrs
    this.current_time = tripStartTime()
    this.addInitialOffDuty()
  }

  run(): HOSResult {
    while (this.miles_completed < this.dropoff_mile - 0.01) {
      if (!this.shift.active) {
        if (!this.canDriveCycle()) {
          this.waitForCycleCapacity()
        }
        this.startShift()
      }

      let chunk_miles: number
      if (
        !this.pickup_done &&
        this.miles_completed < this.pickup_mile - 0.01 &&
        Math.abs(this.miles_completed - this.pickup_mile) >= 0.01
      ) {
        chunk_miles = this.nextDriveChunkMiles(
          Math.min(
            this.pickup_mile - this.miles_completed,
            this.dropoff_mile - this.miles_completed,
          ),
        )
      } else {
        chunk_miles = this.nextDriveChunkMiles(this.dropoff_mile - this.miles_completed)
      }

      if (chunk_miles <= 0.01) {
        if (this.tryMandatoryStops()) {
          continue
        }
        if (!this.canDriveCycle()) {
          this.waitForCycleCapacity()
          continue
        }
        this.endShift()
        continue
      }

      this.driveMiles(chunk_miles)

      if (!this.pickup_done && this.miles_completed >= this.pickup_mile - 0.5) {
        this.pickupStop()
      }

      if (
        this.shift.driving_hrs >= MAX_DRIVE_HRS - 0.01 ||
        this.windowElapsed() >= MAX_WINDOW_HRS - 0.01
      ) {
        this.endShift()
      }
    }

    if (!this.dropoff_done) {
      this.dropoffStop()
    }

    return this.buildResult()
  }

  private addInitialOffDuty(): void {
    const start = addDuration(this.current_time, -10)
    this.segments.push(
      createDutySegment(
        'off_duty',
        start,
        this.current_time,
        this.pickup_location,
        '10-hour off-duty rest before trip',
      ),
    )
  }

  private startShift(): void {
    const loc = this.locAt(this.miles_completed)
    this.shift = {
      active: true,
      window_start: this.current_time,
      driving_hrs: 0,
      driving_since_break: 0,
    }
    this.addSegment('on_duty', PRETRIP_MIN / 60, loc.location, 'Pre-trip inspection')
  }

  private endShift(): void {
    if (!this.shift.active) {
      return
    }
    const loc = this.locAt(this.miles_completed)
    this.addSegment('on_duty', POSTTRIP_MIN / 60, loc.location, 'Post-trip inspection')
    this.shift.active = false
    this.tenHourRest(loc)
  }

  private tenHourRest(loc: { lat: number; lng: number; location: string }): void {
    const off_hrs = 1.5
    const sleep_hrs = REST_HRS - off_hrs
    const rest_start = this.current_time
    this.addSegment('off_duty', off_hrs, loc.location, 'Off duty — end of shift')
    this.addSegment('sleeper', sleep_hrs, loc.location, 'Sleeper berth rest (10-hr reset)')
    this.stops.push({
      type: 'rest',
      location: loc.location,
      lat: loc.lat,
      lng: loc.lng,
      time: rest_start,
      description: `${REST_HRS}-hour off-duty/sleeper reset`,
    })
    this.shift = {
      active: false,
      window_start: null,
      driving_hrs: 0,
      driving_since_break: 0,
    }
  }

  private pickupStop(): void {
    if (this.pickup_done) {
      return
    }
    const loc = this.locAt(this.pickup_mile)
    this.pickup_done = true
    this.addSegment(
      'on_duty',
      PICKUP_HRS,
      this.pickup_location,
      `Pickup / loading — ${this.pickup_location}`,
    )
    if (PICKUP_HRS * 60 >= BREAK_DURATION_MIN) {
      this.shift.driving_since_break = 0
    }
    this.stops.push({
      type: 'pickup',
      location: this.pickup_location,
      lat: loc.lat,
      lng: loc.lng,
      time: this.current_time,
      description: '1-hour pickup and loading',
    })
  }

  private dropoffStop(): void {
    if (this.dropoff_done) {
      return
    }
    const loc = this.locAt(this.dropoff_mile)
    this.dropoff_done = true
    this.addSegment(
      'on_duty',
      DROPOFF_HRS,
      this.dropoff_location,
      `Dropoff / unloading — ${this.dropoff_location}`,
    )
    this.stops.push({
      type: 'dropoff',
      location: this.dropoff_location,
      lat: loc.lat,
      lng: loc.lng,
      time: this.current_time,
      description: '1-hour dropoff and unloading',
    })
  }

  private driveMiles(chunk_miles: number): void {
    const start_mile = this.miles_completed
    const end_mile = start_mile + chunk_miles
    const loc = this.locAt(start_mile + chunk_miles / 2)
    const drive_hrs = chunk_miles / AVG_SPEED_MPH
    this.addSegment('driving', drive_hrs, loc.location, 'Driving', chunk_miles, start_mile, end_mile)
  }

  private nextDriveChunkMiles(miles_left: number): number {
    if (miles_left <= 0) {
      return 0
    }

    const max_by_drive = Math.max(0, (MAX_DRIVE_HRS - this.shift.driving_hrs) * AVG_SPEED_MPH)
    const max_by_window = Math.max(0, (MAX_WINDOW_HRS - this.windowElapsed()) * AVG_SPEED_MPH)
    const max_by_fuel = Math.max(0, FUEL_INTERVAL_MI - this.miles_since_fuel)
    const max_by_break = Math.max(
      0,
      (BREAK_AFTER_DRIVE_HRS - this.shift.driving_since_break) * AVG_SPEED_MPH,
    )

    if (this.shift.driving_since_break >= BREAK_AFTER_DRIVE_HRS - 0.01) {
      return 0
    }

    return Math.min(miles_left, max_by_drive, max_by_window, max_by_fuel, max_by_break)
  }

  private tryMandatoryStops(): boolean {
    if (this.shift.driving_since_break >= BREAK_AFTER_DRIVE_HRS - 0.01) {
      this.thirtyMinBreak()
      return true
    }
    if (this.miles_since_fuel >= FUEL_INTERVAL_MI - 0.01) {
      this.fuelStop()
      return true
    }
    return false
  }

  private thirtyMinBreak(): void {
    const loc = this.locAt(this.miles_completed)
    this.addSegment(
      'off_duty',
      BREAK_DURATION_MIN / 60,
      loc.location,
      '30-minute rest break (after 8 hr driving)',
    )
    this.shift.driving_since_break = 0
    this.stops.push({
      type: 'break',
      location: loc.location,
      lat: loc.lat,
      lng: loc.lng,
      time: this.current_time,
      description: '30-minute mandatory rest break',
    })
  }

  private fuelStop(): void {
    const loc = this.locAt(this.miles_completed)
    this.addSegment('on_duty', FUEL_MIN / 60, loc.location, 'Fueling (required every 1,000 miles)')
    this.miles_since_fuel = 0
    if (FUEL_MIN >= BREAK_DURATION_MIN) {
      this.shift.driving_since_break = 0
    }
    this.stops.push({
      type: 'fuel',
      location: loc.location,
      lat: loc.lat,
      lng: loc.lng,
      time: this.current_time,
      description: 'Fuel stop',
    })
  }

  private windowElapsed(): number {
    if (!this.shift.window_start) {
      return 0
    }
    return diffHours(this.shift.window_start, this.current_time)
  }

  private canDriveCycle(): boolean {
    const projected = this.rollingCycleTotal() + 0.5
    return projected < MAX_CYCLE_HRS
  }

  private waitForCycleCapacity(): void {
    const loc = this.locAt(this.miles_completed)
    this.addSegment(
      'off_duty',
      24,
      loc.location,
      'Off duty — 70/8 cycle limit; waiting for hours to roll off',
    )
  }

  private rollingCycleTotal(): number {
    const today = calendarDate(this.current_time)
    let total = 0
    const pre_trip_daily = this.cycle_used_hrs / CYCLE_DAYS || 0
    for (let i = 1; i <= CYCLE_DAYS; i++) {
      const d = calendarDate(addDaysToDate(parseDayIso(today), -i))
      if (calendarDaysDiff(d, today) < CYCLE_DAYS) {
        total += pre_trip_daily
      }
    }
    for (const [d, hrs] of Object.entries(this.daily_on_duty)) {
      if (calendarDaysDiff(d, today) < CYCLE_DAYS) {
        total += hrs
      }
    }
    return total
  }

  private recordOnDuty(hrs: number): void {
    const day = calendarDate(this.current_time)
    this.daily_on_duty[day] = (this.daily_on_duty[day] ?? 0) + hrs
  }

  private addSegment(
    status: DutyStatus,
    duration_hrs: number,
    location: string,
    remark: string,
    miles = 0,
    start_mile = 0,
    end_mile = 0,
  ): void {
    const start = this.current_time
    const end = addDuration(start, duration_hrs)
    this.segments.push(
      createDutySegment(status, start, end, location, remark, miles, start_mile, end_mile),
    )
    this.current_time = end
    if (status === 'driving' || status === 'on_duty') {
      this.recordOnDuty(duration_hrs)
    }
    if (status === 'driving') {
      this.miles_completed += miles
      this.miles_since_fuel += miles
      this.shift.driving_hrs += duration_hrs
      this.shift.driving_since_break += duration_hrs
    }
  }

  private locAt(mile: number): { lat: number; lng: number; location: string } {
    return locationAtMile(this.mile_markers, mile)
  }

  private buildResult(): HOSResult {
    const daily_logs = splitIntoDailyLogs(this.segments, this.cycle_used_hrs)
    return { segments: this.segments, stops: this.stops, daily_logs }
  }
}

function splitSegmentAtMidnight(seg: DutySegment): DutySegment[] {
  const pieces: DutySegment[] = []
  let start = seg.start
  const end = seg.end
  const total_secs = (end.getTime() - start.getTime()) / 1000
  const mile_span = seg.end_mile > seg.start_mile ? seg.end_mile - seg.start_mile : 0
  let mile_cursor = seg.start_mile

  while (calendarDate(start) < calendarDate(end)) {
    const midnight = midnightAfter(start)
    const piece_secs = (midnight.getTime() - start.getTime()) / 1000
    const ratio = total_secs ? piece_secs / total_secs : 0
    const piece_miles = seg.miles ? Math.round(seg.miles * ratio * 100) / 100 : 0
    const piece_end_mile = mile_span ? mile_cursor + mile_span * ratio : 0
    pieces.push(
      createDutySegment(
        seg.status,
        start,
        midnight,
        seg.location,
        seg.remark,
        piece_miles,
        mile_cursor,
        piece_end_mile,
      ),
    )
    mile_cursor = piece_end_mile
    start = midnight
  }

  if (start.getTime() < end.getTime()) {
    const assigned = pieces.reduce((sum, p) => sum + p.miles, 0)
    pieces.push(
      createDutySegment(
        seg.status,
        start,
        end,
        seg.location,
        seg.remark,
        Math.round((seg.miles - assigned) * 100) / 100,
        mile_cursor,
        seg.end_mile,
      ),
    )
  }

  return pieces
}

function fillOffDutyGaps(segments: DutySegment[], dayIso: string): DutySegment[] {
  const day_start = startOfCalendarDay(dayIso)
  const day_end = addDaysToDate(day_start, 1)
  const sorted_segs = [...segments].sort((a, b) => a.start.getTime() - b.start.getTime())
  const filled: DutySegment[] = []
  let cursor = day_start

  for (const seg of sorted_segs) {
    const seg_start = seg.start.getTime() > day_start.getTime() ? seg.start : day_start
    const seg_end = seg.end.getTime() < day_end.getTime() ? seg.end : day_end
    if (seg_end.getTime() <= seg_start.getTime()) {
      continue
    }
    if (seg_start.getTime() > cursor.getTime()) {
      filled.push(createDutySegment('off_duty', cursor, seg_start, seg.location, 'Off duty'))
    }

    const orig_secs = (seg.end.getTime() - seg.start.getTime()) / 1000
    const piece_secs = (seg_end.getTime() - seg_start.getTime()) / 1000
    const ratio = orig_secs ? piece_secs / orig_secs : 1
    const offset_ratio = orig_secs ? (seg_start.getTime() - seg.start.getTime()) / 1000 / orig_secs : 0
    const mile_span = seg.end_mile > seg.start_mile ? seg.end_mile - seg.start_mile : 0
    const piece_start_mile = mile_span ? seg.start_mile + mile_span * offset_ratio : seg.start_mile
    const piece_end_mile = mile_span
      ? seg.start_mile + mile_span * (offset_ratio + ratio)
      : seg.end_mile
    const piece_miles = seg.miles ? Math.round(seg.miles * ratio * 100) / 100 : 0

    filled.push(
      createDutySegment(
        seg.status,
        seg_start,
        seg_end,
        seg.location,
        seg.remark,
        piece_miles,
        piece_start_mile,
        piece_end_mile,
      ),
    )
    cursor = seg_end
  }

  if (cursor.getTime() < day_end.getTime()) {
    const loc = sorted_segs.length ? sorted_segs[sorted_segs.length - 1].location : 'Unknown'
    filled.push(createDutySegment('off_duty', cursor, day_end, loc, 'Off duty'))
  }

  return filled
}

function computeTotals(segments: DutySegment[]): DailyLogTotals {
  const totals: DailyLogTotals = { off_duty: 0, sleeper: 0, driving: 0, on_duty: 0 }
  const key_map: Record<DutyStatus, keyof DailyLogTotals> = {
    off_duty: 'off_duty',
    sleeper: 'sleeper',
    driving: 'driving',
    on_duty: 'on_duty',
  }
  for (const seg of segments) {
    const hrs = diffHours(seg.start, seg.end)
    totals[key_map[seg.status]] += hrs
  }
  for (const key of Object.keys(totals) as (keyof DailyLogTotals)[]) {
    totals[key] = Math.round(totals[key] * 100) / 100
  }
  return totals
}

function splitIntoDailyLogs(
  segments: DutySegment[],
  cycle_used_hrs: number,
): DailyLogEntry[] {
  const by_date: Record<string, DutySegment[]> = {}
  for (const seg of segments) {
    for (const piece of splitSegmentAtMidnight(seg)) {
      const day = calendarDate(piece.start)
      if (!by_date[day]) {
        by_date[day] = []
      }
      by_date[day].push(piece)
    }
  }

  if (!Object.keys(by_date).length) {
    return []
  }

  const sorted_days = Object.keys(by_date).sort()
  const history: [string, number][] = []
  const logs: DailyLogEntry[] = []

  let trip_start = sorted_days[0]
  for (const d of sorted_days) {
    const day_totals = computeTotals(fillOffDutyGaps(by_date[d], d))
    if (day_totals.driving + day_totals.on_duty > 0) {
      trip_start = d
      break
    }
  }

  const pre_trip_daily = cycle_used_hrs / CYCLE_DAYS || 0
  const pre_trip_buckets: Record<string, number> = {}
  for (let i = 1; i <= CYCLE_DAYS; i++) {
    const bucketDay = calendarDate(addDaysToDate(parseDayIso(trip_start), -i))
    pre_trip_buckets[bucketDay] = pre_trip_daily
  }

  for (const day of sorted_days) {
    const day_segments = fillOffDutyGaps(by_date[day], day)
    const totals = computeTotals(day_segments)
    const on_duty_today = Math.round((totals.driving + totals.on_duty) * 100) / 100

    if (day < trip_start && on_duty_today === 0) {
      continue
    }

    history.push([day, on_duty_today])

    let rolling_7 = history
      .filter(([d]) => calendarDaysDiff(d, day) < 7)
      .reduce((sum, [, h]) => sum + h, 0)
    rolling_7 += Object.entries(pre_trip_buckets)
      .filter(([d]) => calendarDaysDiff(d, day) < 7 && d < trip_start)
      .reduce((sum, [, h]) => sum + h, 0)

    let rolling_8 = history
      .filter(([d]) => calendarDaysDiff(d, day) < CYCLE_DAYS)
      .reduce((sum, [, h]) => sum + h, 0)
    rolling_8 += Object.entries(pre_trip_buckets)
      .filter(([d]) => calendarDaysDiff(d, day) < CYCLE_DAYS && d < trip_start)
      .reduce((sum, [, h]) => sum + h, 0)

    const driving_miles = Math.round(
      day_segments.filter((s) => s.status === 'driving').reduce((sum, s) => sum + s.miles, 0) * 10,
    ) / 10
    const driving_segs = day_segments.filter(
      (s) => s.status === 'driving' && s.end_mile > s.start_mile,
    )
    const route_start_mile = driving_segs.length
      ? Math.min(...driving_segs.map((s) => s.start_mile))
      : null
    const route_end_mile = driving_segs.length
      ? Math.max(...driving_segs.map((s) => s.end_mile))
      : null

    logs.push({
      date: day,
      from_location: day_segments.length ? day_segments[0].location : '',
      to_location: day_segments.length ? day_segments[day_segments.length - 1].location : '',
      total_miles: driving_miles,
      route_start_mile,
      route_end_mile,
      segments: day_segments.map((s) => ({
        status: s.status,
        start: formatTime(s.start),
        end: formatTime(s.end),
        location: s.location,
        remark: s.remark,
      })),
      totals,
      recap: {
        on_duty_today,
        last_7_days: Math.round(rolling_7 * 100) / 100,
        available_tomorrow: Math.round(Math.max(0, MAX_CYCLE_HRS - rolling_7) * 100) / 100,
        last_8_days: Math.round(rolling_8 * 100) / 100,
      },
    })
  }

  return logs
}
