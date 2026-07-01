// GET /api/photo/:icao
// Returns a real photo of the aircraft (when one exists) from the free,
// key-less Planespotters API. Never throws — falls back to a null photo on
// any error so callers can render nothing gracefully.
const PLANESPOTTERS = "https://api.planespotters.net/pub/photos/hex";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });

// Planespotters requires a descriptive User-Agent identifying the app + a
// contact URL, otherwise it rejects the request.
const UA = "PlaneSpotterPWA/2.0 (+https://github.com/plane-spotter; flight tracker)";

async function getJson(url) {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function onRequestGet(context) {
  const { params } = context;
  const icao = (params.icao || "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(icao)) {
    return json({ error: "Invalid ICAO24 hex address" }, 400);
  }

  const data = await getJson(`${PLANESPOTTERS}/${icao}`);
  const first = data && Array.isArray(data.photos) ? data.photos[0] : null;

  const photo = first
    ? {
        url: first.thumbnail_large?.src || null,
        link: first.link || null,
        photographer: first.photographer || null,
      }
    : null;

  return json({ icao24: icao, photo: photo && photo.url ? photo : null });
}
