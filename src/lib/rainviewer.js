// rainviewer.js
// Pure helper module for RainViewer weather-radar tiles.
// No React / Leaflet imports here — this only produces plain data + URL strings.
//
// RainViewer is free and key-less. The metadata endpoint:
//   GET https://api.rainviewer.com/public/weather-maps.json
// returns something like:
//   {
//     host: "https://tilecache.rainviewer.com",
//     radar: {
//       past:    [{ time: 1690000000, path: "/v2/radar/1690000000" }, ...],
//       nowcast: [{ time: 1690000600, path: "/v2/radar/nowcast_...." }, ...]
//     },
//     ...
//   }

const RAINVIEWER_METADATA_URL =
  "https://api.rainviewer.com/public/weather-maps.json";

/**
 * Fetch the available radar frames (past + nowcast), combined and sorted by time.
 *
 * @returns {Promise<{ host: string|null, frames: Array<{ time: number, path: string }> }>}
 *   On success: the RainViewer tile host and a chronologically-sorted array of frames.
 *   On any error (network, bad JSON, unexpected shape): { host: null, frames: [] }.
 */
export async function fetchRadarFrames() {
  try {
    const res = await fetch(RAINVIEWER_METADATA_URL);
    if (!res.ok) {
      // Non-2xx response — treat as failure.
      return { host: null, frames: [] };
    }

    const data = await res.json();
    const host = data && data.host;
    const radar = (data && data.radar) || {};

    // Guard each list in case the API omits one.
    const past = Array.isArray(radar.past) ? radar.past : [];
    const nowcast = Array.isArray(radar.nowcast) ? radar.nowcast : [];

    // Combine past + nowcast and sort chronologically by frame time.
    const frames = [...past, ...nowcast]
      .filter((f) => f && typeof f.time === "number" && typeof f.path === "string")
      .sort((a, b) => a.time - b.time);

    if (!host) {
      // Without a host we cannot build tile URLs.
      return { host: null, frames: [] };
    }

    return { host, frames };
  } catch {
    // Any fetch/parse error → safe empty result.
    return { host: null, frames: [] };
  }
}

/**
 * Build a Leaflet tile-layer URL *template* for a given radar frame.
 * The returned string keeps the Leaflet placeholders {z}/{x}/{y} intact so it
 * can be passed straight to L.tileLayer(...).
 *
 * URL shape:
 *   ${host}${path}/${size}/{z}/{x}/{y}/${color}/${smooth}_${snow}.png
 *
 * @param {string} host  RainViewer tile host (from fetchRadarFrames).
 * @param {string} path  Frame path (from a frame object).
 * @param {object} [opts]
 * @param {number} [opts.size=256]   Tile size (256 or 512).
 * @param {number} [opts.color=2]    Color scheme id.
 * @param {number} [opts.smooth=1]   1 = smooth data, 0 = off.
 * @param {number} [opts.snow=1]     1 = show snow, 0 = off.
 * @returns {string} A Leaflet tile URL template.
 */
export function radarTileUrl(
  host,
  path,
  { size = 256, color = 2, smooth = 1, snow = 1 } = {}
) {
  return `${host}${path}/${size}/{z}/{x}/{y}/${color}/${smooth}_${snow}.png`;
}

/**
 * Get the path of the most recent frame (last one, since frames are sorted by time).
 *
 * @param {Array<{ time: number, path: string }>} frames
 * @returns {string|null} The latest frame's path, or null if there are no frames.
 */
export function latestFramePath(frames) {
  if (!Array.isArray(frames) || frames.length === 0) return null;
  return frames[frames.length - 1].path;
}
