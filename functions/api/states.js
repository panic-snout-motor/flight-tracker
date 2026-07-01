// GET /api/states?lamin=&lomin=&lamax=&lomax=
// Live aircraft positions inside a bounding box. Tries OpenSky first (uses your
// authenticated credentials for higher rate limits); falls back to the key-less
// adsb.lol network if OpenSky is unavailable, so the map keeps working.
import { fetchOpenSkyStates } from "../_lib/opensky.js";
import { fetchAdsbNear, bboxToPointRadius } from "../_lib/adsb.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      // Small cache to protect upstream APIs from rapid re-panning.
      "Cache-Control": "public, max-age=8",
    },
  });

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const q = url.searchParams;

  const bbox = {
    lamin: q.get("lamin"),
    lomin: q.get("lomin"),
    lamax: q.get("lamax"),
    lomax: q.get("lomax"),
  };
  const hasBbox = Object.values(bbox).every((v) => v != null && v !== "");

  const errors = [];

  // 1) Preferred: OpenSky (authenticated if creds are configured).
  try {
    const result = await fetchOpenSkyStates(env, hasBbox ? bbox : null);
    if (result.aircraft.length > 0 || !hasBbox) {
      return json({ ...result, provider: "opensky" });
    }
    errors.push("opensky: empty");
  } catch (e) {
    errors.push(`opensky: ${e.message}`);
  }

  // 2) Fallback: adsb.lol (no key needed).
  if (hasBbox) {
    try {
      const { lat, lon, radiusNm } = bboxToPointRadius(bbox);
      const result = await fetchAdsbNear(lat, lon, radiusNm);
      return json({ ...result, provider: "adsb.lol", notice: errors.join("; ") || undefined });
    } catch (e) {
      errors.push(`adsb.lol: ${e.message}`);
    }
  }

  return json({ error: "All upstream flight sources failed", detail: errors }, 502);
}
