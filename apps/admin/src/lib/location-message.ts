/** A WhatsApp pin as the API keeps it in the chat: `[location] lat,lng Name, Address` (api src/whatsapp/parse-webhook.ts). */
export type SharedLocation = { lat: number; lng: number; label: string };

const PATTERN = /^\[location\] (-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)(?: ([\s\S]*))?$/;

export function sharedLocation(body: string): SharedLocation | null {
  const match = PATTERN.exec(body.trim());
  if (!match) {
    return null;
  }
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return { lat, lng, label: (match[3] ?? '').trim() };
}
