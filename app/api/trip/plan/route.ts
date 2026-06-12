import { NextRequest, NextResponse } from 'next/server'
import { planTrip, TripPlannerError } from '@/lib/server/tripPlanner'
import type { TripPlanRequest } from '@/types'

export const maxDuration = 120

function validateBody(body: unknown): TripPlanRequest | null {
  if (!body || typeof body !== 'object') return null
  const data = body as Record<string, unknown>
  const current_location = data.current_location
  const pickup_location = data.pickup_location
  const dropoff_location = data.dropoff_location
  const current_cycle_used_hrs = data.current_cycle_used_hrs

  if (
    typeof current_location !== 'string' ||
    typeof pickup_location !== 'string' ||
    typeof dropoff_location !== 'string' ||
    typeof current_cycle_used_hrs !== 'number' ||
    current_location.length > 255 ||
    pickup_location.length > 255 ||
    dropoff_location.length > 255 ||
    current_cycle_used_hrs < 0 ||
    current_cycle_used_hrs > 70
  ) {
    return null
  }

  return {
    current_location,
    pickup_location,
    dropoff_location,
    current_cycle_used_hrs: Math.round(current_cycle_used_hrs * 100) / 100,
  }
}

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const validated = validateBody(body)
  if (!validated) {
    return NextResponse.json({ error: 'Invalid trip plan request' }, { status: 400 })
  }

  try {
    const result = await planTrip(
      validated.current_location,
      validated.pickup_location,
      validated.dropoff_location,
      validated.current_cycle_used_hrs,
    )
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof TripPlannerError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    console.error('Trip plan failed:', err)
    return NextResponse.json({ error: 'Failed to plan trip' }, { status: 500 })
  }
}
