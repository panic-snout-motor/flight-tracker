// GET /api/forecast?lat=&lon=&time=<ISO8601>
// Predicted weather at a point, at (or nearest to) a future time — used by the
// 3D cockpit preview to render clouds/sky/readouts for each waypoint's ETA.
// Source: Open-Meteo (free, key-less). Forecast horizon is ~7 days.
const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";

// Rough cloud-base altitude (metres) for each layer band, so the 3D view can
// place cloud primitives at a believable height. Open-Meteo's free forecast
// gives per-band cover %, not an exact base, so we approximate.
const LAYER_BASE_M = { low: 600, mid: 3000, high: 7500 };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=900" },
  });

const num = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const q = url.searchParams;
  const lat = num(q.get("lat"));
  const lon = num(q.get("lon"));
  const timeStr = q.get("time");

  if (lat == null || lon == null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return json({ error: "lat and lon are required and must be valid coordinates" }, 400);
  }

  // Target time (defaults to now if omitted / unparseable).
  const targetMs = timeStr ? Date.parse(timeStr) : NaN;
  const target = Number.isNaN(targetMs) ? new Date() : new Date(targetMs);

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    timezone: "UTC",
    forecast_days: "7",
    hourly: [
      "cloud_cover",
      "cloud_cover_low",
      "cloud_cover_mid",
      "cloud_cover_high",
      "visibility",
      "wind_speed_10m",
      "wind_direction_10m",
      "temperature_2m",
      "precipitation",
    ].join(","),
  });

  try {
    const res = await fetch(`${OPEN_METEO}?${params}`, { headers: { Accept: "application/json" } });
    if (!res.ok) return json({ lat, lon, weather: null });
    const data = await res.json();
    const h = data.hourly;
    if (!h || !Array.isArray(h.time) || h.time.length === 0) {
      return json({ lat, lon, weather: null });
    }

    // Find the forecast hour nearest the requested time. Open-Meteo hourly
    // times are ISO strings in UTC (e.g. "2026-07-03T14:00").
    let best = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < h.time.length; i++) {
      const diff = Math.abs(Date.parse(h.time[i] + "Z") - target.getTime());
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }

    const at = (arr) => (Array.isArray(arr) ? num(arr[best]) : null);
    const windKmh = at(h.wind_speed_10m); // Open-Meteo default unit is km/h

    // Build a clouds array the 3D view can place directly.
    const clouds = [];
    const low = at(h.cloud_cover_low);
    const mid = at(h.cloud_cover_mid);
    const high = at(h.cloud_cover_high);
    if (low) clouds.push({ layer: "low", coverPct: low, baseM: LAYER_BASE_M.low });
    if (mid) clouds.push({ layer: "mid", coverPct: mid, baseM: LAYER_BASE_M.mid });
    if (high) clouds.push({ layer: "high", coverPct: high, baseM: LAYER_BASE_M.high });

    return json({
      lat,
      lon,
      // The forecast hour actually used (may differ from requested if out of range).
      forecastTime: h.time[best] ? h.time[best] + "Z" : null,
      requestedTime: target.toISOString(),
      weather: {
        cloudCoverPct: at(h.cloud_cover),
        clouds,
        visibilityM: at(h.visibility),
        windKmh,
        windKt: windKmh == null ? null : windKmh / 1.852,
        windDir: at(h.wind_direction_10m),
        tempC: at(h.temperature_2m),
        precipMm: at(h.precipitation),
      },
    });
  } catch {
    return json({ lat, lon, weather: null });
  }
}
