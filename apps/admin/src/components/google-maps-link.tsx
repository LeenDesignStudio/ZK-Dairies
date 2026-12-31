'use client';

import { ExternalLink } from 'lucide-react';
import { useWords } from '@/lib/page';

/** Google Maps' public link for a point: opens the place in a new tab, or in the Google Maps app on a phone. */
export function googleMapsUrl(point: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
}

export function GoogleMapsLink({ lat, lng, className = '' }: { lat: number; lng: number; className?: string }) {
  const { w } = useWords();
  return (
    <a
      href={googleMapsUrl({ lat, lng })}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold whitespace-nowrap text-[#00803A] hover:underline ${className}`}
    >
      {w('admin.place.openGoogle')}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
}
