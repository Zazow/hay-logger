export interface Coords {
  latitude: number;
  longitude: number;
}

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** Local calendar date (YYYY-MM-DD) on this device. */
export function todayLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPosition(timeoutMs = 8000): Promise<Coords> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation not supported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60 * 1000 },
    );
  });
}

/** Free, key-less reverse geocode for a human label. Falls back to coordinates. */
export async function reverseLabel(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
    );
    if (res.ok) {
      const j = (await res.json()) as { city?: string; locality?: string; principalSubdivision?: string; countryName?: string };
      const place = j.city || j.locality || j.principalSubdivision;
      if (place) return j.countryName && place !== j.countryName ? `${place}, ${j.countryName}` : place;
      if (j.countryName) return j.countryName;
    }
  } catch {
    /* offline / blocked — fall through */
  }
  return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}
