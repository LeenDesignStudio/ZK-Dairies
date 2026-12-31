'use client';

import { MapPin } from 'lucide-react';
import { GoogleMapsLink } from '@/components/google-maps-link';
import { sharedLocation } from '@/lib/location-message';
import { useWords } from '@/lib/page';

/** A chat message's text, or a location card when the customer shared a WhatsApp pin. */
export function MessageBody({ body, className = 'whitespace-pre-wrap' }: { body: string; className?: string }) {
  const { w } = useWords();
  const location = sharedLocation(body);
  if (!location) {
    return <span className={className}>{body}</span>;
  }
  return (
    <span className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF5EE] text-[#00803A]">
        <MapPin aria-hidden className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{location.label || w('admin.place.shared')}</span>
        <span className="block text-xs text-[#4A5A52]" dir="ltr">{location.lat.toFixed(5)}, {location.lng.toFixed(5)}</span>
        <GoogleMapsLink className="mt-1" lat={location.lat} lng={location.lng} />
      </span>
    </span>
  );
}
