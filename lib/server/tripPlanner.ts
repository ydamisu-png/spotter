import type { TripPlanResponse } from '../../types'
import { CARRIER_ADDRESS, CARRIER_NAME, HOME_TERMINAL } from './config'
import { GeocodingError, geocode, reverseGeocode } from './geocoding'
import { HOSSimulator, type DailyLogEntry } from './hosEngine'
import {
  RoutingError,
  getRoute,
  locationAtMile,
  sliceGeometryByMiles,
  type MileMarkers,
} from './routing'

export class TripPlannerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TripPlannerError'
  }
}

async function labelAtMile(
  mile_markers: MileMarkers,
  mile: number,
  known_points: [number, string][],
): Promise<string> {
  for (const [point_mile, label] of known_points) {
    if (Math.abs(mile - point_mile) <= 2) {
      return label
    }
  }

  const point = locationAtMile(mile_markers, mile)
  try {
    const place = await reverseGeocode(point.lat, point.lng)
    return place.label
  } catch {
    return `Mile ${mile.toFixed(0)}`
  }
}

async function enrichLogLocations(
  log: DailyLogEntry,
  mile_markers: MileMarkers,
  known_points: [number, string][],
): Promise<DailyLogEntry> {
  const enriched = { ...log }
  if (enriched.route_start_mile != null) {
    enriched.from_location = await labelAtMile(
      mile_markers,
      enriched.route_start_mile,
      known_points,
    )
  }
  if (enriched.route_end_mile != null) {
    enriched.to_location = await labelAtMile(mile_markers, enriched.route_end_mile, known_points)
  }
  return enriched
}

export async function planTrip(
  current_location: string,
  pickup_location: string,
  dropoff_location: string,
  current_cycle_used_hrs: number,
): Promise<TripPlanResponse> {
  let current
  let pickup
  let dropoff
  try {
    current = await geocode(current_location)
    pickup = await geocode(pickup_location)
    dropoff = await geocode(dropoff_location)
  } catch (err) {
    if (err instanceof GeocodingError) {
      throw new TripPlannerError(err.message)
    }
    throw err
  }

  const waypoints = [current, pickup, dropoff]
  let route
  try {
    route = await getRoute(waypoints)
  } catch (err) {
    if (err instanceof RoutingError) {
      throw new TripPlannerError(err.message)
    }
    throw err
  }

  const simulator = new HOSSimulator({
    mile_markers: route.mile_markers,
    pickup_mile: route.pickup_mile,
    dropoff_mile: route.dropoff_mile,
    pickup_location: pickup.short_name,
    dropoff_location: dropoff.short_name,
    cycle_used_hrs: current_cycle_used_hrs,
  })
  const hos_result = simulator.run()

  const known_mile_labels: [number, string][] = [
    [0, current.short_name],
    [route.pickup_mile, pickup.short_name],
    [route.dropoff_mile, dropoff.short_name],
  ]

  const stops = hos_result.stops.map((s) => ({
    type: s.type,
    location: s.location,
    lat: s.lat,
    lng: s.lng,
    time: s.time.toISOString(),
    description: s.description,
  }))

  const daily_logs = []
  for (const log of hos_result.daily_logs) {
    const enriched = await enrichLogLocations(log, route.mile_markers, known_mile_labels)
    let route_geometry: [number, number][] = []
    if (enriched.route_start_mile != null && enriched.route_end_mile != null) {
      route_geometry = sliceGeometryByMiles(
        route.geometry,
        route.mile_markers,
        enriched.route_start_mile,
        enriched.route_end_mile,
      )
    }
    daily_logs.push({
      ...enriched,
      route_geometry,
      carrier_name: CARRIER_NAME,
      carrier_address: CARRIER_ADDRESS,
      home_terminal: HOME_TERMINAL,
    })
  }

  return {
    route: {
      distance_miles: route.distance_miles,
      duration_driving_hours: route.duration_hours,
      geometry: route.geometry,
      legs: route.legs,
    },
    locations: {
      current: { name: current.short_name, lat: current.lat, lng: current.lng },
      pickup: { name: pickup.short_name, lat: pickup.lat, lng: pickup.lng },
      dropoff: { name: dropoff.short_name, lat: dropoff.lat, lng: dropoff.lng },
    },
    stops,
    daily_logs,
    summary: {
      total_trip_days: daily_logs.length,
      total_on_duty_hours: Math.round(
        daily_logs.reduce((sum, log) => sum + log.recap.on_duty_today, 0) * 100,
      ) / 100,
    },
  }
}
