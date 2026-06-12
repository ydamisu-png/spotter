import type { Stop } from '@/types'

const typeLabels: Record<string, string> = {
  pickup: 'Pickup',
  dropoff: 'Dropoff',
  fuel: 'Fuel',
  break: 'Rest Break',
  rest: '10-Hr Reset',
}

interface Props {
  stops: Stop[]
}

export default function StopsList({ stops }: Props) {
  if (!stops.length) return null

  return (
    <div className="mt-6">
      <h3 className="mb-3 text-[0.95rem]">Stops & Rests</h3>
      <ol className="m-0 list-none p-0">
        {stops.map((stop, i) => (
          <li key={i} className="grid grid-cols-1 gap-0.5 border-b border-border py-2.5 text-[0.85rem] last:border-b-0">
            <span className="font-semibold text-accent">{typeLabels[stop.type] || stop.type}</span>
            <span>{stop.location}</span>
            <span className="text-[0.8rem] text-muted">{new Date(stop.time).toLocaleString()}</span>
            <span>{stop.description}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
