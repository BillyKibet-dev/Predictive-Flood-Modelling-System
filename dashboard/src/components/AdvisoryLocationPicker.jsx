import L from 'leaflet'
import { LocateFixed, MapPin, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import useBoundaries from '../hooks/useBoundaries'
import useMonitoringAreas from '../hooks/useMonitoringAreas'
import { advisoryPin, coordinatesFromText, monitoredPlaces, shortPlaceName } from '../services/advisories'
import { searchPlaces } from '../services/routes'
import { advisoryIcon } from './AdvisoryLayer'

const NAIROBI = [-1.2864, 36.8172]
const field = 'h-9 border border-border rounded-btn bg-surface text-ink px-2.5 text-sm'
const iconButton = 'press w-9 h-9 shrink-0 grid place-items-center rounded-btn border border-border bg-surface text-ink hover:bg-surface-2 disabled:opacity-50'

function TapToPin({ onTap }) {
  useMapEvents({ click: event => onTap(event.latlng) })
  return null
}

// Follow the officer: zoom to the chosen sub-county, then to a pin set by search or a quick pick.
// (A tapped or dragged pin is already where the officer is looking, so the map stays put.)
function Follow({ pin, area }) {
  const map = useMap()
  useEffect(() => {
    if (pin?.jump) map.setView([pin.latitude, pin.longitude], Math.max(map.getZoom(), 16), { animate: true })
  }, [map, pin])
  useEffect(() => {
    if (!area || pin) return
    const bounds = L.geoJSON(area).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [16, 16], animate: true })
  }, [map, area]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// Where an advisory applies. Optional: with no pin it covers the whole sub-county.
export default function AdvisoryLocationPicker({ pin, onChange, areaId, level, disabled = false }) {
  const boundaries = useBoundaries(), monitored = useMonitoringAreas()
  const [text, setText] = useState(''), [results, setResults] = useState(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const places = useMemo(() => monitoredPlaces(monitored.data?.sites), [monitored.data])
  const subCounties = useMemo(() => (boundaries.data?.features ?? []).filter(f => f.properties.admin_level !== 1), [boundaries.data])
  const area = subCounties.find(f => f.id === areaId) ?? null
  const choose = (place, jump = true) => { setError(''); setResults(null); onChange(place && { ...place, jump }) }

  async function search(event) {
    event?.preventDefault()
    const typed = coordinatesFromText(text)
    if (typed) { choose(typed); return }        // pasted coordinates need no lookup
    if (text.trim().length < 2) return
    setBusy(true); setError(''); setResults(null)
    try { setResults(await searchPlaces(text)) } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  function locate() {
    if (!navigator.geolocation) { setError('This device cannot share its location.'); return }
    navigator.geolocation.getCurrentPosition(p => choose(advisoryPin(p.coords.latitude, p.coords.longitude)),
      () => setError('Your location could not be found. Tap the map instead.'), { enableHighAccuracy: true, timeout: 10000 })
  }
  function pickMonitored(id) {
    const place = places.find(p => p.id === id)
    if (place) choose(advisoryPin(place.latitude, place.longitude, place.name))
  }

  // min-w-0: a fieldset is otherwise at least as wide as its longest line, which breaks phone layouts.
  return <fieldset disabled={disabled} className="space-y-2 min-w-0">
    <legend className="text-xs text-muted mb-1">Where exactly? (optional)</legend>

    <div className="flex gap-2">
      <input aria-label="Search for a place or paste coordinates" className={field + ' flex-1 min-w-0'} value={text}
        placeholder="Search a place, or paste -1.31, 36.81" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') search(e) }} />
      <button type="button" onClick={search} disabled={busy} aria-label="Search" title="Search" className={iconButton}><Search size={15} /></button>
      <button type="button" onClick={locate} aria-label="Use my location" title="Use my location" className={iconButton}><LocateFixed size={15} /></button>
    </div>
    {results && (results.length
      ? <ul className="panel divide-y divide-border text-sm overflow-hidden" aria-label="Choose a place">{results.map(p =>
          <li key={`${p.latitude},${p.longitude}`}><button type="button" className="w-full text-left px-3 py-2 hover:bg-surface-2"
            onClick={() => choose(advisoryPin(p.latitude, p.longitude, shortPlaceName(p.label)))}>{p.label}</button></li>)}</ul>
      : <p className="text-xs text-muted">No places found in Nairobi. Try a road or landmark, or tap the map.</p>)}

    {places.length > 0 && <select aria-label="Monitored place" className={field + ' w-full'} value="" onChange={e => pickMonitored(e.target.value)}>
      <option value="">Or choose a monitored place…</option>
      {places.map(p => <option key={p.id} value={p.id}>{p.name} · {p.area_name}</option>)}
    </select>}

    <div className="relative h-56 rounded-btn overflow-hidden border border-border">
      <MapContainer center={NAIROBI} zoom={11} className="h-full w-full cursor-crosshair" scrollWheelZoom={false}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        {subCounties.length > 0 && <GeoJSON key={`${boundaries.revision}-${areaId}`} data={{ type: 'FeatureCollection', features: subCounties }} interactive={false}
          style={f => f.id === areaId ? { color: '#2563eb', weight: 2.5, fillOpacity: 0.06 } : { color: '#64748b', weight: 1, fillOpacity: 0, dashArray: '3 3' }} />}
        <TapToPin onTap={latlng => !disabled && choose(advisoryPin(latlng.lat, latlng.lng), false)} />
        <Follow pin={pin} area={area} />
        {pin && <Marker position={[pin.latitude, pin.longitude]} icon={advisoryIcon(level)} draggable={!disabled} keyboard={false}
          eventHandlers={{ dragend: e => { const p = e.target.getLatLng(); choose(advisoryPin(p.lat, p.lng), false) } }} />}
      </MapContainer>
      {!pin && <p className="pointer-events-none absolute z-[1000] bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink text-bg text-xs font-medium px-3 py-1.5 shadow-card-hover">
        <MapPin size={12} className="inline -mt-0.5 mr-1" aria-hidden="true" />Tap the map where it applies</p>}
    </div>

    {pin ? <div className="flex items-center gap-2 text-xs">
      <span className="flex-1 min-w-0 truncate"><span className="font-medium text-ink">{pin.label || 'Point on the map'}</span>
        <span className="text-muted tabular"> · {pin.latitude.toFixed(5)}, {pin.longitude.toFixed(5)}</span></span>
      <span className="text-muted hidden sm:inline">Drag to adjust</span>
      <button type="button" onClick={() => choose(null)} className="inline-flex items-center gap-1 text-muted hover:text-ink"><X size={13} aria-hidden="true" />Remove pin</button>
    </div> : <p className="text-xs text-muted">No pin: the advisory covers the whole sub-county.</p>}
    {error && <p role="alert" className="text-xs text-risk-extreme">{error}</p>}
  </fieldset>
}
