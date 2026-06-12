import { NOMINATIM_USER_AGENT } from './config'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse'
const MIN_REQUEST_INTERVAL_MS = 1100
const CACHE_TTL_MS = 300_000

export class GeocodingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeocodingError'
  }
}

export interface PlaceResult {
  lat: number
  lng: number
  display_name: string
  short_name: string
  label: string
}

const searchCache = new Map<string, { at: number; results: NominatimItem[] }>()
const reverseCache = new Map<string, { at: number; place: PlaceResult }>()
let lastNominatimRequestAt = 0

interface NominatimItem {
  lat: string
  lon: string
  display_name?: string
  class?: string
  type?: string
  address?: Record<string, string>
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function throttleNominatim(): Promise<void> {
  const elapsed = Date.now() - lastNominatimRequestAt
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await sleep(MIN_REQUEST_INTERVAL_MS - elapsed)
  }
}

function markNominatimRequest(): void {
  lastNominatimRequestAt = Date.now()
}

function isPlaceResult(item: NominatimItem): boolean {
  const placeClass = item.class
  const placeType = item.type ?? ''
  if (placeClass === 'place') return true
  if (placeClass === 'boundary' && placeType === 'administrative') return true
  return false
}

const STATE_ABBR: Record<string, string> = {
  Alabama: 'AL',
  Alaska: 'AK',
  Arizona: 'AZ',
  Arkansas: 'AR',
  California: 'CA',
  Colorado: 'CO',
  Connecticut: 'CT',
  Delaware: 'DE',
  Florida: 'FL',
  Georgia: 'GA',
  Illinois: 'IL',
  Indiana: 'IN',
  Iowa: 'IA',
  Kansas: 'KS',
  Kentucky: 'KY',
  Louisiana: 'LA',
  Maine: 'ME',
  Maryland: 'MD',
  Massachusetts: 'MA',
  Michigan: 'MI',
  Minnesota: 'MN',
  Mississippi: 'MS',
  Missouri: 'MO',
  Montana: 'MT',
  Nebraska: 'NE',
  Nevada: 'NV',
  'New Hampshire': 'NH',
  'New Jersey': 'NJ',
  'New Mexico': 'NM',
  'New York': 'NY',
  'North Carolina': 'NC',
  'North Dakota': 'ND',
  Ohio: 'OH',
  Oklahoma: 'OK',
  Oregon: 'OR',
  Pennsylvania: 'PA',
  'Rhode Island': 'RI',
  'South Carolina': 'SC',
  'South Dakota': 'SD',
  Tennessee: 'TN',
  Texas: 'TX',
  Utah: 'UT',
  Vermont: 'VT',
  Virginia: 'VA',
  Washington: 'WA',
  'West Virginia': 'WV',
  Wisconsin: 'WI',
  Wyoming: 'WY',
  'District of Columbia': 'DC',
}

function stateAbbr(state: string): string {
  return STATE_ABBR[state] ?? state.slice(0, 2).toUpperCase()
}

function shortName(item: NominatimItem, fallback: string): string {
  const address = item.address ?? {}
  const city =
    address.city ??
    address.town ??
    address.village ??
    address.hamlet ??
    address.county ??
    fallback
  let state = address.state ?? ''
  if (state && state.length > 2) {
    state = stateAbbr(state)
  }
  return state ? `${city}, ${state}` : city
}

function formatPlace(item: NominatimItem, fallback: string): PlaceResult {
  const short = shortName(item, fallback)
  return {
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    display_name: item.display_name ?? fallback,
    short_name: short,
    label: short,
  }
}

async function nominatimSearch(query: string, limit: number): Promise<NominatimItem[]> {
  const cacheKey = `${query.trim().toLowerCase()}:${limit}`
  const now = Date.now()
  const cached = searchCache.get(cacheKey)
  if (cached && now - cached.at < CACHE_TTL_MS) {
    return cached.results
  }

  await throttleNominatim()
  const params = new URLSearchParams({
    q: query,
    format: 'json',
    limit: String(limit),
    countrycodes: 'us',
    addressdetails: '1',
  })
  const response = await fetch(`${NOMINATIM_URL}?${params}`, {
    headers: { 'User-Agent': NOMINATIM_USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  markNominatimRequest()
  if (!response.ok) {
    throw new GeocodingError('Nominatim search failed')
  }
  const results = (await response.json()) as NominatimItem[]
  searchCache.set(cacheKey, { at: lastNominatimRequestAt, results })
  return results
}

export async function geocode(address: string): Promise<PlaceResult> {
  const results = await nominatimSearch(address, 1)
  if (!results.length) {
    throw new GeocodingError(`Could not geocode address: ${address}`)
  }
  return formatPlace(results[0], address)
}

export async function searchPlaces(query: string, limit = 5): Promise<PlaceResult[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const results = await nominatimSearch(trimmed, limit * 3)
  return results.filter(isPlaceResult).map((item) => formatPlace(item, trimmed)).slice(0, limit)
}

export async function reverseGeocode(lat: number, lng: number): Promise<PlaceResult> {
  const cacheKey = `${Math.round(lat * 10_000) / 10_000}:${Math.round(lng * 10_000) / 10_000}`
  const now = Date.now()
  const cached = reverseCache.get(cacheKey)
  if (cached && now - cached.at < CACHE_TTL_MS) {
    return cached.place
  }

  await throttleNominatim()
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: 'json',
    addressdetails: '1',
    zoom: '10',
  })
  const response = await fetch(`${NOMINATIM_REVERSE_URL}?${params}`, {
    headers: { 'User-Agent': NOMINATIM_USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  markNominatimRequest()
  if (!response.ok) {
    throw new GeocodingError('Reverse geocoding failed')
  }
  const payload = (await response.json()) as NominatimItem & { error?: string }
  if (payload.error) {
    throw new GeocodingError(payload.display_name ?? 'Reverse geocoding failed')
  }

  const formatted = formatPlace(
    {
      lat: String(lat),
      lon: String(lng),
      display_name: payload.display_name ?? 'En route',
      address: payload.address,
    },
    'En route',
  )
  reverseCache.set(cacheKey, { at: lastNominatimRequestAt, place: formatted })
  return formatted
}
