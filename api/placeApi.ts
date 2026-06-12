import axios from 'axios'
import type { PlaceSuggestion } from '@/types'

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const response = await axios.get<{ results: PlaceSuggestion[] }>('/api/places/search/', {
    params: { q: query },
    signal,
  })
  return response.data.results
}
