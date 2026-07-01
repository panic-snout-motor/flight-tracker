// GET /api/airport/:icao
// Resolves an ICAO airport code (e.g. EGLL) to its details incl. lat/lon, so the
// 3D preview / flight-plan view can draw a route from a manually-typed pair of
// airports. Source: hexdb.io (free, key-less) — same source as the route lookup.
const HEXDB = "https://hexdb.io/api/v1";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });

export async function onRequestGet(context) {
  const { params } = context;
  const icao = (params.icao || "").toUpperCase();
  if (!/^[A-Z0-9]{3,4}$/.test(icao)) {
    return json({ error: "Invalid ICAO airport code" }, 400);
  }

  try {
    const res = await fetch(`${HEXDB}/airport/icao/${encodeURIComponent(icao)}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return json({ airport: null }, 404);
    const a = await res.json();
    if (!a || a.latitude == null || a.longitude == null) {
      return json({ airport: null }, 404);
    }
    return json({
      airport: {
        icao: a.icao || icao,
        iata: a.iata || null,
        name: a.airport || null,
        city: a.region_name || null,
        country: a.country_code || null,
        latitude: a.latitude,
        longitude: a.longitude,
      },
    });
  } catch {
    return json({ airport: null }, 502);
  }
}
