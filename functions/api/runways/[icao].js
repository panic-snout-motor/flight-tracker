// GET /api/runways/:icao?lat=..&lon=..
// Runway geometry for an airport, pulled live from OpenStreetMap via the
// Overpass API and simplified to a list of labelled centrelines. Cached hard
// because runways rarely change. lat/lon locate the field (passed by the client
// from its airport dataset).
const OVERPASS = "https://overpass-api.de/api/interpreter";

const R = 6371000;
const toRad = (d) => (d * Math.PI) / 180;

// Great-circle distance in metres between two [lat, lon] points.
function distance(a, b) {
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Initial bearing (degrees) from point a to point b.
function bearing(a, b) {
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]));
  const x =
    Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) -
    Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]));
  return (Math.atan2(y, x) * 180) / Math.PI;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });

export async function onRequestGet(context) {
  const { params, request } = context;
  const icao = String(params.icao || "").toUpperCase();
  const url = new URL(request.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (!/^[A-Z]{4}$/.test(icao) || Number.isNaN(lat) || Number.isNaN(lon)) {
    return json({ error: "icao plus lat & lon are required" }, 400);
  }

  const query = `[out:json][timeout:25];way["aeroway"="runway"](around:6000,${lat},${lon});out geom;`;

  try {
    const res = await fetch(OVERPASS, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "flight-tracker/1.0 (aviation hobby app)",
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) return json({ icao, runways: [] });
    const data = await res.json();
    const ways = (data.elements || []).filter((e) => e.type === "way" && e.geometry?.length >= 2);

    // De-duplicate by designation (OSM sometimes splits a runway into segments).
    const byRef = new Map();
    for (const w of ways) {
      const coords = w.geometry.map((g) => [g.lat, g.lon]);
      const ends = [coords[0], coords[coords.length - 1]];
      const len = Math.round(distance(ends[0], ends[1]));
      const ref = w.tags?.ref || "";
      const prev = byRef.get(ref);
      if (!prev || len > prev.length) {
        byRef.set(ref, {
          ref,
          coords,
          length: len, // metres, straight-line end to end
          heading: Math.round((bearing(ends[0], ends[1]) + 360) % 360),
          surface: w.tags?.surface || null,
        });
      }
    }

    const runways = [...byRef.values()].sort((a, b) => b.length - a.length);
    return json({ icao, runways });
  } catch (e) {
    return json({ icao, runways: [], error: e.message });
  }
}
