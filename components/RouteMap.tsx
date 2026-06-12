'use client'

import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import type { DailyLog, TripPlanResponse } from '@/types'
import 'leaflet/dist/leaflet.css'

const waypointStyles = {
  current: { label: 'Current', emoji: '📍', color: '#22c55e' },
  pickup: { label: 'Pickup', emoji: '📦', color: '#f59e0b' },
  dropoff: { label: 'Dropoff', emoji: '🏁', color: '#ef4444' },
} as const

function createWaypointIcon(label: string, emoji: string, color: string) {
  return L.divIcon({
    className: 'map-waypoint-marker',
    html: `
      <div class="waypoint-marker" style="--marker-color: ${color}">
        <span class="waypoint-badge">${emoji}</span>
        <span class="waypoint-label">${label}</span>
      </div>
    `,
    iconSize: [96, 72],
    iconAnchor: [48, 36],
    popupAnchor: [0, -36],
  })
}

const stopIcons: Record<string, L.DivIcon> = {
  fuel: L.divIcon({ className: 'map-stop-marker', html: '⛽', iconSize: [22, 22] }),
  break: L.divIcon({ className: 'map-stop-marker', html: '☕', iconSize: [22, 22] }),
  rest: L.divIcon({ className: 'map-stop-marker', html: '🛏️', iconSize: [22, 22] }),
}

function FitBounds({ positions }: { positions: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (positions.length > 0) {
      map.fitBounds(L.latLngBounds(positions), { padding: [56, 56], maxZoom: 8 })
    }
  }, [map, positions])
  return null
}

function stopOnDate(isoTime: string, date: string): boolean {
  return isoTime.slice(0, 10) === date
}

interface Props {
  data: TripPlanResponse
  selectedLog: DailyLog | null
}

export default function RouteMap({ data, selectedLog }: Props) {
  const fullRoute = useMemo(
    () => data.route.geometry.map(([lng, lat]) => [lat, lng] as [number, number]),
    [data.route.geometry],
  )
  const dayRoute: [number, number][] = (selectedLog?.route_geometry ?? []).map(([lng, lat]) => [lat, lng])

  const waypoints = useMemo(
    () =>
      (['current', 'pickup', 'dropoff'] as const).map((key) => ({
        key,
        ...waypointStyles[key],
        ...data.locations[key],
      })),
    [data.locations],
  )

  const center = fullRoute[Math.floor(fullRoute.length / 2)] || [39.8, -98.5]

  const secondaryStops = data.stops.filter((stop) => stop.type !== 'pickup' && stop.type !== 'dropoff')
  const dayStops = selectedLog
    ? secondaryStops.filter((s) => stopOnDate(s.time, selectedLog.date))
    : secondaryStops

  const selectedLabel = selectedLog
    ? new Date(selectedLog.date + 'T12:00:00').toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
    : null

  return (
    <div className="mb-6 overflow-hidden rounded-default border border-border bg-surface">
      <div className="grid grid-cols-2 gap-4 border-b border-border px-5 py-4 md:grid-cols-4">
        <div>
          <span className="block text-[0.75rem] tracking-wide text-muted uppercase">Distance</span>
          <strong className="text-xl">{data.route.distance_miles} mi</strong>
        </div>
        <div>
          <span className="block text-[0.75rem] tracking-wide text-muted uppercase">Drive Time</span>
          <strong className="text-xl">{data.route.duration_driving_hours} hrs</strong>
        </div>
        <div>
          <span className="block text-[0.75rem] tracking-wide text-muted uppercase">Log Days</span>
          <strong className="text-xl">{data.summary.total_trip_days}</strong>
        </div>
        <div>
          <span className="block text-[0.75rem] tracking-wide text-muted uppercase">Selected Day</span>
          <strong className="text-xl">{selectedLog ? `${selectedLog.total_miles} mi` : '—'}</strong>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 border-b border-border bg-bg/35 px-5 py-3 sm:grid-cols-3">
        {waypoints.map((wp) => (
          <span key={wp.key} className="flex flex-col gap-0.5 text-[0.78rem] text-muted">
            <span
              className="mb-0.5 h-3 w-3 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,0.85)]"
              style={{ background: wp.color }}
            />
            <strong className="text-[0.82rem] tracking-wide text-text uppercase">{wp.label}</strong>
            <span>{wp.name}</span>
          </span>
        ))}
      </div>
      <div className="flex gap-5 border-b border-border px-5 py-2 text-[0.85rem] text-muted">
        <span className="flex items-center gap-2">
          <span className="inline-block h-1 w-7 rounded-sm bg-slate-500" />
          Full trip
        </span>
        <span className="flex items-center gap-2">
          <span className="inline-block h-1 w-7 rounded-sm bg-red-600" />
          {selectedLog ? `${selectedLabel} (${selectedLog.total_miles} mi)` : 'Selected day —'}
        </span>
      </div>
      <MapContainer center={center} zoom={5} className="leaflet-map h-[420px] w-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={fullRoute} color="#64748b" weight={4} opacity={0.55} />
        {dayRoute.length > 1 && <Polyline positions={dayRoute} color="#dc2626" weight={6} opacity={0.95} />}
        <FitBounds positions={fullRoute} />
        {dayStops.map((stop, i) => (
          <Marker
            key={`${stop.type}-${stop.time}-${i}`}
            position={[stop.lat, stop.lng]}
            icon={stopIcons[stop.type] || stopIcons.rest}
            zIndexOffset={100}
          >
            <Popup>
              <strong>{stop.type}</strong>
              <br />
              {stop.location}
              <br />
              {new Date(stop.time).toLocaleString()}
              <br />
              {stop.description}
            </Popup>
          </Marker>
        ))}
        {waypoints.map((wp) => (
          <Marker
            key={wp.key}
            position={[wp.lat, wp.lng]}
            icon={createWaypointIcon(wp.label, wp.emoji, wp.color)}
            zIndexOffset={1000}
          >
            <Popup>
              <strong>{wp.label}</strong>
              <br />
              {wp.name}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
