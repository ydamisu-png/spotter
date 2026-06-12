import type { PlaceResult } from './geocoding'

const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving'

export class RoutingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RoutingError'
  }
}

export interface MilePoint {
  mile: number
  lat: number
  lng: number
}

export interface MileMarkers {
  points: MilePoint[]
  total_miles: number
  leg_end_miles: number[]
  waypoints: PlaceResult[]
}

export interface RouteLeg {
  from: string
  to: string
  distance_miles: number
  duration_hours: number
}

export interface RouteResult {
  distance_miles: number
  duration_hours: number
  geometry: [number, number][]
  legs: RouteLeg[]
  mile_markers: MileMarkers
  pickup_mile: number
  dropoff_mile: number
}

interface OsrmLeg {
  distance: number
  duration: number
}

function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 3958.8
  const p1 = (lat1 * Math.PI) / 180
  const p2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dl = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dphi / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

function buildMileMarkers(
  geometry: [number, number][],
  legs: OsrmLeg[],
  waypoints: PlaceResult[],
): MileMarkers {
  const segMiles: MilePoint[] = []
  let total = 0
  for (let i = 0; i < geometry.length - 1; i++) {
    const [lng1, lat1] = geometry[i]
    const [lng2, lat2] = geometry[i + 1]
    const d = haversineMiles(lat1, lng1, lat2, lng2)
    total += d
    segMiles.push({ mile: total, lat: lat2, lng: lng2 })
  }

  const legEndMiles: number[] = []
  let running = 0
  for (const leg of legs) {
    running += leg.distance / 1609.344
    legEndMiles.push(Math.round(running * 100) / 100)
  }

  return {
    points: segMiles,
    total_miles: Math.round(total * 100) / 100,
    leg_end_miles: legEndMiles,
    waypoints,
  }
}

export async function getRoute(waypoints: PlaceResult[]): Promise<RouteResult> {
  const points = [...waypoints]
  if (points.length < 2) {
    throw new RoutingError('At least two waypoints are required')
  }

  const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(';')
  const params = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'true',
  })
  const response = await fetch(`${OSRM_URL}/${coordStr}?${params}`, {
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    throw new RoutingError('Routing request failed')
  }
  const payload = (await response.json()) as {
    code?: string
    message?: string
    routes?: {
      distance: number
      duration: number
      geometry: { coordinates: [number, number][] }
      legs: OsrmLeg[]
    }[]
  }
  if (payload.code !== 'Ok' || !payload.routes?.length) {
    throw new RoutingError(payload.message ?? 'Routing failed')
  }

  const route = payload.routes[0]
  const geometry = route.geometry.coordinates
  const legs = route.legs ?? []
  const cumulative = buildMileMarkers(geometry, legs, points)
  const distanceMiles = route.distance / 1609.344
  const durationHours = route.duration / 3600

  return {
    distance_miles: Math.round(distanceMiles * 10) / 10,
    duration_hours: Math.round(durationHours * 100) / 100,
    geometry,
    legs: legs.map((leg, i) => ({
      from: points[i].short_name,
      to: points[i + 1].short_name,
      distance_miles: Math.round((leg.distance / 1609.344) * 10) / 10,
      duration_hours: Math.round((leg.duration / 3600) * 100) / 100,
    })),
    mile_markers: cumulative,
    pickup_mile: cumulative.leg_end_miles[0],
    dropoff_mile: cumulative.leg_end_miles[cumulative.leg_end_miles.length - 1],
  }
}

export function locationAtMile(
  mileMarkers: MileMarkers,
  targetMile: number,
): { lat: number; lng: number; location: string } {
  const points = mileMarkers.points
  if (!points.length) {
    return { lat: 0, lng: 0, location: 'Unknown' }
  }

  let prevMile = 0
  let prev = points[0]
  for (const pt of points) {
    if (pt.mile >= targetMile) {
      const span = pt.mile - prevMile || 1
      const ratio = (targetMile - prevMile) / span
      const lat = prev.lat + (pt.lat - prev.lat) * ratio
      const lng = prev.lng + (pt.lng - prev.lng) * ratio
      return { lat, lng, location: `Mile ${targetMile.toFixed(0)}` }
    }
    prevMile = pt.mile
    prev = pt
  }

  const last = points[points.length - 1]
  return { lat: last.lat, lng: last.lng, location: 'En route' }
}

export function sliceGeometryByMiles(
  geometry: [number, number][],
  mileMarkers: MileMarkers,
  startMile: number,
  endMile: number,
): [number, number][] {
  if (!geometry.length || startMile >= endMile) {
    return []
  }

  const startPt = locationAtMile(mileMarkers, startMile)
  const endPt = locationAtMile(mileMarkers, endMile)
  const result: [number, number][] = [[startPt.lng, startPt.lat]]

  for (const pt of mileMarkers.points) {
    if (startMile < pt.mile && pt.mile < endMile) {
      result.push([pt.lng, pt.lat])
    }
  }

  const last = result[result.length - 1]
  const endCoord: [number, number] = [endPt.lng, endPt.lat]
  if (last[0] !== endCoord[0] || last[1] !== endCoord[1]) {
    result.push(endCoord)
  }

  return result
}
