import assert from 'node:assert/strict'
import test from 'node:test'
import { advisoryBody, advisoryPin, coordinatesFromText, monitoredPlaces, shortPlaceName } from '../src/services/advisories.js'

test('advisory pins are rounded to about a metre and refuse impossible points', () => {
  assert.deepEqual(advisoryPin(-1.3109443, 36.8171666, 'T-Mall'), { latitude: -1.31094, longitude: 36.81717, label: 'T-Mall' })
  assert.equal(advisoryPin(-1.31, 36.81).label, null)
  assert.equal(advisoryPin(120, 36.8), null)
  assert.equal(advisoryPin('x', 36.8), null)
})

test('coordinates pasted into the search box become a pin without a lookup', () => {
  for (const typed of ['-1.3109, 36.8172', '-1.3109,36.8172', '-1.3109 36.8172', '-1.3109°; 36.8172°', '  -1.3109 ,  36.8172 '])
    assert.deepEqual(coordinatesFromText(typed), { latitude: -1.3109, longitude: 36.8172, label: null }, typed)
  for (const text of ['Kenyatta Avenue', 'T-Mall 2', '', '-1.31', '1, 2, 3']) assert.equal(coordinatesFromText(text), null, text)
})

test('monitored places become A-to-Z quick picks; records without a point are skipped', () => {
  const sites = [
    { id: 'NFW-S037', display_name: 'T-Mall Roundabout, Langata Road', parent_zone_id: 'nairobi-subcounty-langata', parent_zone_name: 'Langata', point: { lat: -1.31, lon: 36.81 } },
    { id: 'NFW-S001', display_name: 'Globe Roundabout', parent_zone_id: 'nairobi-subcounty-starehe', parent_zone_name: 'Starehe', point: { lat: -1.27, lon: 36.82 } },
    { id: 'NFW-S099', display_name: 'Unlocated', parent_zone_id: 'x', parent_zone_name: 'X', point: null },
  ]
  const places = monitoredPlaces(sites)
  assert.deepEqual(places.map(p => p.id), ['NFW-S001', 'NFW-S037'])
  assert.deepEqual(places[1], { id: 'NFW-S037', name: 'T-Mall Roundabout, Langata Road', area_id: 'nairobi-subcounty-langata', area_name: 'Langata', latitude: -1.31, longitude: 36.81 })
  assert.deepEqual(monitoredPlaces(undefined), [])
})

test('the request carries the pin only when there is one', () => {
  const form = { area_id: 'nairobi-subcounty-langata', place_label: '  ', message: ' Avoid the underpass. ', level: 'Warning', hours: '6' }
  assert.deepEqual(advisoryBody(form, null), { area_id: 'nairobi-subcounty-langata', place_label: null, message: 'Avoid the underpass.', level: 'Warning', hours: 6 })
  const pinned = advisoryBody({ ...form, place_label: 'Outering Road underpass' }, { latitude: -1.31094, longitude: 36.81717, label: 'x', jump: true })
  assert.deepEqual([pinned.latitude, pinned.longitude, pinned.place_label, 'jump' in pinned, 'label' in pinned], [-1.31094, 36.81717, 'Outering Road underpass', false, false])
})

test('geocoder labels shrink to a short place name', () => {
  assert.equal(shortPlaceName('Kenyatta Market, Nairobi, NA, Kenya'), 'Kenyatta Market')
  assert.equal(shortPlaceName('Kenyatta University, CE, Kenya'), 'Kenyatta University')
  assert.equal(shortPlaceName('Madaraka, Langata Rd, Nairobi Langata Road, Nairobi'), 'Madaraka, Langata Rd')
  assert.equal(shortPlaceName('Mokoyeti River, Nairobi'), 'Mokoyeti River')
  assert.equal(shortPlaceName('Nairobi, Kenya'), null)
  assert.equal(shortPlaceName(null), null)
})
