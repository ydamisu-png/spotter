'use client'

import { useEffect, useId, useRef, useState } from 'react'
import axios from 'axios'
import { searchPlaces } from '@/api/placeApi'
import type { PlaceSuggestion } from '@/types'
import { fieldLabelClass, textInputClass } from '@/lib/formClasses'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
}

export default function PlaceInput({ label, value, onChange, placeholder, required }: Props) {
  const listId = useId()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [error, setError] = useState<string | null>(null)
  const skipSearchRef = useRef(false)

  useEffect(() => {
    if (skipSearchRef.current) {
      skipSearchRef.current = false
      setLoading(false)
      return
    }

    const query = value.trim()
    if (query.length < 2) {
      setSuggestions([])
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const results = await searchPlaces(query, controller.signal)
        setSuggestions(results)
        setOpen(results.length > 0)
        setActiveIndex(-1)
        if (!results.length) {
          setError('No matching US places found. Pick a city from the suggestions.')
        }
      } catch (err) {
        if (axios.isCancel(err)) return
        setSuggestions([])
        setOpen(false)
        setError('Could not load place suggestions. Check your connection.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, 1000)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const selectSuggestion = (place: PlaceSuggestion) => {
    skipSearchRef.current = true
    onChange(place.label)
    setOpen(false)
    setSuggestions([])
    setActiveIndex(-1)
    setError(null)
    setLoading(false)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || !suggestions.length) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((i) => (i + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      selectSuggestion(suggestions[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className={fieldLabelClass}>
      <label htmlFor={listId}>{label}</label>
      <div className="flex flex-col gap-1.5" ref={wrapperRef}>
        <div className="relative">
          <input
            id={listId}
            value={value}
            className={textInputClass}
            onChange={(e) => {
              onChange(e.target.value)
              setOpen(true)
            }}
            onFocus={() => suggestions.length > 0 && setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            required={required}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${listId}-list`}
            aria-autocomplete="list"
          />
          {loading && (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.75rem] text-muted">
              Searching…
            </span>
          )}
          {open && suggestions.length > 0 && (
            <ul
              id={`${listId}-list`}
              className="absolute top-[calc(100%+4px)] right-0 left-0 z-20 m-0 max-h-[220px] list-none overflow-y-auto rounded-lg border border-border bg-surface-2 p-0 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
              role="listbox"
            >
              {suggestions.map((place, i) => (
                <li key={`${place.lat}-${place.lng}-${place.label}`} role="option" aria-selected={i === activeIndex}>
                  <button
                    type="button"
                    className={`flex w-full cursor-pointer flex-col items-start gap-0.5 border-none bg-transparent px-3 py-2.5 text-left font-[inherit] font-normal text-text transition-colors hover:bg-accent/15 ${
                      i === activeIndex ? 'bg-accent/15' : ''
                    } ${i === 0 ? 'rounded-t-[7px]' : ''} ${i === suggestions.length - 1 ? 'rounded-b-[7px]' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectSuggestion(place)}
                  >
                    <strong className="text-[0.9rem]">{place.label}</strong>
                    <span className="text-[0.75rem] text-muted">{place.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {error && !open && value.trim().length >= 2 && (
          <span className="text-[0.78rem] text-red-300">{error}</span>
        )}
      </div>
    </div>
  )
}
