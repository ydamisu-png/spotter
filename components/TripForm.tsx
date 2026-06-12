'use client'

import { useState } from 'react'
import PlaceInput from '@/components/PlaceInput'
import type { TripPlanRequest } from '@/types'
import { fieldLabelClass, textInputClass } from '@/lib/formClasses'

interface Props {
  onSubmit: (data: TripPlanRequest) => void
  loading: boolean
}

export default function TripForm({ onSubmit, loading }: Props) {
  const [form, setForm] = useState<TripPlanRequest>({
    current_location: '',
    pickup_location: '',
    dropoff_location: '',
    current_cycle_used_hrs: 0,
  })

  const handleChange = (field: keyof TripPlanRequest, value: string) => {
    setForm((prev) => ({
      ...prev,
      [field]: field === 'current_cycle_used_hrs' ? parseFloat(value) || 0 : value,
    }))
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(form)
      }}
    >
      <h2 className="mb-4 text-[1.1rem]">Trip Details</h2>
      <PlaceInput
        label="Current Location"
        value={form.current_location}
        onChange={(value) => handleChange('current_location', value)}
        placeholder="Start typing a US city…"
        required
      />
      <PlaceInput
        label="Pickup Location"
        value={form.pickup_location}
        onChange={(value) => handleChange('pickup_location', value)}
        placeholder="Start typing a US city…"
        required
      />
      <PlaceInput
        label="Dropoff Location"
        value={form.dropoff_location}
        onChange={(value) => handleChange('dropoff_location', value)}
        placeholder="Start typing a US city…"
        required
      />
      <label className={fieldLabelClass}>
        Current Cycle Used (hrs)
        <input
          type="number"
          min={0}
          max={70}
          step={0.5}
          value={form.current_cycle_used_hrs || ''}
          placeholder="0"
          className={textInputClass}
          onChange={(e) => handleChange('current_cycle_used_hrs', e.target.value)}
          required
        />
      </label>
      <button
        type="submit"
        disabled={loading}
        className="mt-2 w-full cursor-pointer rounded-lg border-none bg-accent px-4 py-3 font-[inherit] font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? 'Planning…' : 'Plan Trip & Generate Logs'}
      </button>
    </form>
  )
}
