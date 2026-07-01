// OpenSky Network client — OAuth2 client-credentials flow + live "states" fetch.
// The token is cached in module scope so we don't re-auth on every request while
// the same Worker isolate is warm.

const TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const STATES_URL = "https://opensky-network.org/api/states/all";

let cachedToken = null; // { access_token, expiresAt }

async function getToken(env) {
  if (!env.OPENSKY_CLIENT_ID || !env.OPENSKY_CLIENT_SECRET) return null;

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
    return cachedToken.access_token;
  }

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.OPENSKY_CLIENT_ID,
    client_secret: env.OPENSKY_CLIENT_SECRET,
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    throw new Error(`OpenSky auth failed: ${res.status}`);
  }

  const json = await res.json();
  cachedToken = {
    access_token: json.access_token,
    expiresAt: now + (json.expires_in || 1800) * 1000,
  };
  return cachedToken.access_token;
}

// OpenSky states/all column order (OpenSky REST API docs).
function normalizeState(s) {
  return {
    icao24: s[0]?.trim() || null,
    callsign: s[1]?.trim() || null,
    originCountry: s[2] || null,
    lastContact: s[4] ?? null,
    longitude: s[5],
    latitude: s[6],
    baroAltitude: s[7], // metres
    onGround: s[8],
    velocity: s[9], // m/s
    heading: s[10], // degrees, true track
    verticalRate: s[11], // m/s
    geoAltitude: s[13], // metres
    squawk: s[14] || null,
    category: s[17] ?? null,
    source: "opensky",
  };
}

// bbox: { lamin, lomin, lamax, lomax }
export async function fetchOpenSkyStates(env, bbox) {
  const token = await getToken(env);

  const url = new URL(STATES_URL);
  if (bbox) {
    url.searchParams.set("lamin", bbox.lamin);
    url.searchParams.set("lomin", bbox.lomin);
    url.searchParams.set("lamax", bbox.lamax);
    url.searchParams.set("lomax", bbox.lomax);
  }

  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, { headers });

  if (!res.ok) {
    throw new Error(`OpenSky states failed: ${res.status}`);
  }

  const json = await res.json();
  const states = (json.states || [])
    .map(normalizeState)
    .filter((a) => a.icao24 && a.latitude != null && a.longitude != null);

  return { time: json.time, aircraft: states };
}
