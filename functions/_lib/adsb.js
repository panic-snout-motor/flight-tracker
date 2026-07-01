// adsb.lol — a free, key-less community ADS-B network. Used as a fallback live
// source (and it conveniently includes registration + type inline). Docs: api.adsb.lol
const ADSB_BASE = "https://api.adsb.lol/v2";

// Fetch aircraft near a point. radius is in nautical miles (max 250).
export async function fetchAdsbNear(lat, lon, radiusNm = 250) {
  const url = `${ADSB_BASE}/point/${lat}/${lon}/${Math.min(radiusNm, 250)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`adsb.lol failed: ${res.status}`);

  const json = await res.json();
  const aircraft = (json.ac || [])
    .filter((a) => a.lat != null && a.lon != null)
    .map((a) => ({
      icao24: (a.hex || "").trim().toLowerCase() || null,
      callsign: (a.flight || "").trim() || null,
      originCountry: null,
      lastContact: a.seen != null ? Math.floor(Date.now() / 1000 - a.seen) : null,
      longitude: a.lon,
      latitude: a.lat,
      // adsb.lol altitude is in feet; convert to metres to match OpenSky.
      baroAltitude:
        typeof a.alt_baro === "number" ? Math.round(a.alt_baro * 0.3048) : null,
      onGround: a.alt_baro === "ground",
      velocity: typeof a.gs === "number" ? a.gs * 0.514444 : null, // knots -> m/s
      heading: a.track ?? null,
      verticalRate:
        typeof a.baro_rate === "number" ? Math.round((a.baro_rate * 0.3048) / 60) : null,
      geoAltitude:
        typeof a.alt_geom === "number" ? Math.round(a.alt_geom * 0.3048) : null,
      squawk: a.squawk || null,
      category: a.category || null,
      // Bonus metadata adsb.lol gives us for free:
      registration: a.r || null,
      type: a.t || null,
      source: "adsb.lol",
    }))
    .filter((a) => a.icao24);

  return { time: Math.floor(Date.now() / 1000), aircraft };
}

// Centre + zoom-ish extent from a bounding box.
export function bboxToPointRadius(bbox) {
  const lat = (Number(bbox.lamin) + Number(bbox.lamax)) / 2;
  const lon = (Number(bbox.lomin) + Number(bbox.lomax)) / 2;
  // Rough radius: half the diagonal, in nautical miles.
  const dLat = Number(bbox.lamax) - Number(bbox.lamin);
  const dLon = Number(bbox.lomax) - Number(bbox.lomin);
  const km = Math.sqrt((dLat * 111) ** 2 + (dLon * 85) ** 2) / 2;
  const nm = Math.max(20, Math.min(250, Math.round(km / 1.852)));
  return { lat, lon, radiusNm: nm };
}
