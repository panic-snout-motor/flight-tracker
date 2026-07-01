// GET /api/atis/:icao
// Printed ATIS (Automatic Terminal Information Service) — the text you normally
// only hear read aloud on the ATIS frequency. Uses the free D-ATIS service
// (atis.info) which covers most US airports; where that has nothing (e.g.
// outside the US) we fall back to the raw METAR so there's always *something*
// printed to read alongside the spoken feed.
const DATIS = "https://atis.info/api"; // datis.clowd.io redirects here
const METAR = "https://aviationweather.gov/api/data/metar";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" },
  });

export async function onRequestGet(context) {
  const icao = String(context.params.icao || "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(icao)) return json({ error: "Invalid ICAO airport code" }, 400);

  // 1) Try real digital ATIS text.
  try {
    const res = await fetch(`${DATIS}/${icao}`, {
      headers: { Accept: "application/json" },
      redirect: "follow",
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length && data[0].datis) {
        return json({
          icao,
          source: "D-ATIS",
          atis: data.map((d) => ({
            type: d.type || "combined", // combined | arr | dep
            code: d.code || null, // phonetic info letter, e.g. "X"
            text: d.datis,
          })),
        });
      }
    }
  } catch {
    /* fall through to METAR */
  }

  // 2) Fallback: raw METAR observation as printed text.
  try {
    const res = await fetch(`${METAR}?ids=${encodeURIComponent(icao)}&format=json`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      const ob = Array.isArray(data) ? data[0] : null;
      if (ob?.rawOb) {
        return json({ icao, source: "METAR", atis: [{ type: "metar", code: null, text: ob.rawOb }] });
      }
    }
  } catch {
    /* nothing available */
  }

  return json({ icao, source: null, atis: [] });
}
