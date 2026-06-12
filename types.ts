export interface TripPlanRequest {
  current_location: string
  pickup_location: string
  dropoff_location: string
  current_cycle_used_hrs: number
}

export interface PlaceSuggestion {
  label: string
  lat: number
  lng: number
  display_name: string
}

export interface Stop {
  type: string
  location: string
  lat: number
  lng: number
  time: string
  description: string
}

export interface LogSegment {
  status: 'off_duty' | 'sleeper' | 'driving' | 'on_duty'
  start: string
  end: string
  location: string
  remark: string
}

export interface DailyLog {
  date: string
  from_location: string
  to_location: string
  total_miles: number
  route_start_mile: number | null
  route_end_mile: number | null
  route_geometry: [number, number][]
  segments: LogSegment[]
  totals: {
    off_duty: number
    sleeper: number
    driving: number
    on_duty: number
  }
  recap: {
    on_duty_today: number
    last_7_days: number
    available_tomorrow: number
    last_8_days: number
  }
  carrier_name: string
  carrier_address: string
  home_terminal: string
}

export interface TripPlanResponse {
  route: {
    distance_miles: number
    duration_driving_hours: number
    geometry: [number, number][]
    legs: { from: string; to: string; distance_miles: number; duration_hours: number }[]
  }
  locations: {
    current: { name: string; lat: number; lng: number }
    pickup: { name: string; lat: number; lng: number }
    dropoff: { name: string; lat: number; lng: number }
  }
  stops: Stop[]
  daily_logs: DailyLog[]
  summary: {
    total_trip_days: number
    total_on_duty_hours: number
  }
}
