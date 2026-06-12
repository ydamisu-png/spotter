import axios from 'axios'
import type { TripPlanRequest, TripPlanResponse } from '@/types'

export async function planTrip(data: TripPlanRequest): Promise<TripPlanResponse> {
  const response = await axios.post<TripPlanResponse>('/api/trip/plan/', data, {
    timeout: 120_000,
  })
  return response.data
}
