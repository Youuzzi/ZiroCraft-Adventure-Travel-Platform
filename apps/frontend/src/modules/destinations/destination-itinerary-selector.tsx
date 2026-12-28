'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { DestinationItineraryOption } from '@/features/destinations/destination-model';

export function DestinationItinerarySelector({
  options,
}: {
  options: DestinationItineraryOption[];
}) {
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? '');
  const selectedOption = options.find((option) => option.id === selectedId) ?? options[0];

  if (!selectedOption) return null;

  return (
    <div>
      {options.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-2" aria-label="Pilih titik keberangkatan itinerary">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={selectedId === option.id}
              onClick={() => setSelectedId(option.id)}
              className={`min-h-10 border px-3 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                selectedId === option.id
                  ? 'border-forest bg-forest text-white'
                  : 'border-slate-300 bg-white text-ink-secondary hover:border-forest hover:text-forest'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      <div className="divide-y divide-slate-300 border-y border-slate-300">
        {selectedOption.days.map((day) => (
          <details
            key={`${selectedOption.id}-${day.day}`}
            className="group py-5"
            open={day.day === 1}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
              <span className="flex items-baseline gap-4">
                <span className="text-xs font-semibold text-accent-ink">HARI {day.day}</span>
                <span className="font-editorial text-xl text-ink">{day.title}</span>
              </span>
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="shrink-0 rotate-90 text-forest transition-transform group-open:-rotate-90"
              />
            </summary>
            <ol className="mt-5 space-y-4 pl-2 sm:pl-16">
              {day.activities.map((activity) => (
                <li
                  key={`${day.day}-${activity.time}-${activity.title}`}
                  className="grid gap-1 sm:grid-cols-[120px_1fr] sm:gap-4"
                >
                  <span className="text-xs font-semibold text-forest">{activity.time}</span>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{activity.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-ink-secondary">
                      {activity.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </div>
  );
}
