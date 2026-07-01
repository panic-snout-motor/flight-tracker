// GET /api/metar/:icao
// Fetches the current METAR (aviation weather report) for an airport by its
// 4-letter ICAO code and returns it in a small, friendly-to-parse shape.
// Source: aviationweather.gov (free, key-less).
const METAR = "https://aviationweather.gov/api/data/metar";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=600" },
  });

export async function onRequestGet(context) {
  const { params } = context;
  const icao = (params.icao || "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(icao)) {
    return json({ error: "Invalid ICAO airport code" }, 400);
  }

  try {
    const res = await fetch(`${METAR}?ids=${encodeURIComponent(icao)}&format=json`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return json({ icao, weather: null });

    const data = await res.json();
    const ob = Array.isArray(data) ? data[0] : null;
    if (!ob) return json({ icao, weather: null });

    const clouds = Array.isArray(ob.clouds)
      ? ob.clouds
          .filter((c) => c && c.cover)
          .map((c) => ({ cover: c.cover, base: c.base ?? null }))
      : [];

    return json({
      icao,
      weather: {
        tempC: ob.temp ?? null,
        windDir: ob.wdir ?? null,
        windKt: ob.wspd ?? null,
        visibility: ob.visib ?? null,
        conditions: ob.wxString || null,
        clouds,
        raw: ob.rawOb || null,
      },
    });
  } catch {
    return json({ icao, weather: null });
  }
}
