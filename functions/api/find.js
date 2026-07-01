// GET /api/find?q=BAW123
// Global flight lookup — finds an aircraft ANYWHERE (not just the current map
// view) by callsign, registration, or ICAO24 hex. Primary source is our
// authenticated OpenSky feed (good global coverage); adsb.lol is a fallback for
// registration searches (OpenSky state vectors don't carry registration).
import { fetchOpenSkyStates } from "../_lib/opensky.js";

const ADSB = "https://api.adsb.lol/v2";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=10" },
  });

function mapAdsb(a) {
  return {
    icao24: (a.hex || "").trim().toLowerCase() || null,
    callsign: (a.flight || "").trim() || null,
    originCountry: null,
    lastContact: a.seen != null ? Math.floor(Date.now() / 1000 - a.seen) : null,
    longitude: a.lon,
    latitude: a.lat,
    baroAltitude: typeof a.alt_baro === "number" ? Math.round(a.alt_baro * 0.3048) : null,
    onGround: a.alt_baro === "ground",
    velocity: typeof a.gs === "number" ? a.gs * 0.514444 : null,
    heading: a.track ?? null,
    verticalRate:
      typeof a.baro_rate === "number" ? Math.round((a.baro_rate * 0.3048) / 60) : null,
    geoAltitude: typeof a.alt_geom === "number" ? Math.round(a.alt_geom * 0.3048) : null,
    squawk: a.squawk || null,
    category: a.category || null,
    registration: a.r || null,
    type: a.t || null,
    source: "adsb.lol",
  };
}

async function adsbLookup(path) {
  try {
    const res = await fetch(`${ADSB}/${path}`, { headers: { Accept: "application/json" } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.ac || []).filter((a) => a.lat != null && a.lon != null).map(mapAdsb);
  } catch {
    return [];
  }
}

export async function onRequestGet(context) {
  const { env } = context;
  const q = (new URL(context.request.url).searchParams.get("q") || "").trim();
  if (!q) return json({ error: "Missing search query" }, 400);

  const cleaned = q.replace(/\s+/g, "").toUpperCase();
  const isHex = /^[0-9A-F]{6}$/.test(cleaned);
  const looksLikeReg = /[-]/.test(q) || /^[A-Z]{1,2}[-]?[A-Z0-9]{1,5}$/.test(cleaned);

  const results = [];
  const seen = new Set();
  const add = (ac) => {
    if (ac.icao24 && !seen.has(ac.icao24)) {
      seen.add(ac.icao24);
      results.push(ac);
    }
  };

  // 1) OpenSky worldwide — filter the global state vector by callsign / hex.
  try {
    const all = await fetchOpenSkyStates(env, null);
    for (const ac of all.aircraft) {
      const cs = (ac.callsign || "").toUpperCase();
      if (ac.icao24 === cleaned.toLowerCase() || (cs && cs.includes(cleaned))) {
        add(ac);
      }
      if (results.length >= 25) break;
    }
  } catch {
    /* fall through to adsb.lol */
  }

  // 2) adsb.lol fallbacks (registration isn't in OpenSky data; hex is cheap).
  if (!results.length) {
    if (isHex) (await adsbLookup(`icao/${cleaned.toLowerCase()}`)).forEach(add);
    if (!results.length)
      (await adsbLookup(`callsign/${encodeURIComponent(cleaned)}`)).forEach(add);
    if (!results.length && looksLikeReg)
      (await adsbLookup(`registration/${encodeURIComponent(q.trim().toUpperCase())}`)).forEach(add);
  }

  // Exact callsign/hex matches first, then partials.
  results.sort((a, b) => {
    const ax = (a.callsign || "").toUpperCase() === cleaned || a.icao24 === cleaned.toLowerCase();
    const bx = (b.callsign || "").toUpperCase() === cleaned || b.icao24 === cleaned.toLowerCase();
    return (bx ? 1 : 0) - (ax ? 1 : 0);
  });

  return json({ query: q, count: results.length, aircraft: results.slice(0, 25) });
}
