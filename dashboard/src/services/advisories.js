import { API_BASE_URL } from './api.js'

// Short, time-limited messages officers post for an area. Expired ones never show.
export function parseAdvisories(payload, now = Date.now()) {
  if (payload?.contract_version !== 'officer-advisories-v1' || !Array.isArray(payload.items)) throw new Error('Advisories could not be verified.')
  for (const a of payload.items) {
    if (!Number.isInteger(a.id) || typeof a.area_id !== 'string' || typeof a.message !== 'string' || !['Advice', 'Warning'].includes(a.level) ||
        !Number.isFinite(Date.parse(a.expires_at)) || 'issued_by' in a || (a.latitude == null) !== (a.longitude == null))
      throw new Error('Advisories could not be verified.')
  }
  return { ...payload, items: activeAdvisories(payload.items, now) }
}

export const activeAdvisories = (items, now = Date.now()) => items.filter(a => Date.parse(a.expires_at) > now)

export async function fetchAdvisories({ signal } = {}) {
  const response = await fetch(`${API_BASE_URL}/advisories/active`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error('Advisories unavailable')
  return parseAdvisories(await response.json())
}

export const ADVISORY_COLOR = { Advice: '#0369a1', Warning: '#b45309' }

// ── Posting: where an advisory applies ──────────────────────────────────────────
// Officers place the pin on a map instead of typing coordinates.

// A pin rounded to 5 decimals (about 1 m). label: a name to show and to suggest as the place.
export function advisoryPin(latitude, longitude, label = null) {
  const lat = Number(latitude), lon = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { latitude: Math.round(lat * 1e5) / 1e5, longitude: Math.round(lon * 1e5) / 1e5, label: label || null }
}

// A short place name from a geocoder label: "Kenyatta Market, Nairobi, NA, Kenya" → "Kenyatta Market".
// Drops the city, country and region codes and repeats; keeps at most two parts.
export function shortPlaceName(label) {
  const parts = String(label ?? '').split(',').map(p => p.trim())
    .filter(p => p && !/^(nairobi|nairobi county|kenya)$/i.test(p) && !/^[A-Z]{2}$/.test(p))
  return [...new Set(parts)].slice(0, 2).join(', ').slice(0, 120) || null
}

// "-1.3109, 36.8172" (or with a space, semicolon, or a degree sign) typed into the search box.
export function coordinatesFromText(text) {
  const match = String(text ?? '').trim().match(/^(-?\d{1,2}(?:\.\d+)?)°?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)°?$/)
  return match ? advisoryPin(match[1], match[2]) : null
}

// The monitored places as quick picks, A to Z, one entry per named place with a map point.
export function monitoredPlaces(sites = []) {
  return sites.filter(s => s.point && Number.isFinite(s.point.lat) && Number.isFinite(s.point.lon))
    .map(s => ({ id: s.id, name: s.display_name, area_id: s.parent_zone_id, area_name: s.parent_zone_name, latitude: s.point.lat, longitude: s.point.lon }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// The request body; the pin is optional (no pin = the whole sub-county).
export function advisoryBody(form, pin) {
  return { area_id: form.area_id, place_label: form.place_label.trim() || null, message: form.message.trim(), level: form.level,
    hours: Number(form.hours), ...(pin ? { latitude: pin.latitude, longitude: pin.longitude } : {}) }
}
