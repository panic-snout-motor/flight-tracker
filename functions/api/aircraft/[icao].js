// GET /api/aircraft/:icao?callsign=XXXX
// Enriches a single aircraft with everything publicly known: registration,
// manufacturer, model, operator, and (via callsign) the scheduled route with
// origin/destination airport details. Sources: hexdb.io (free, key-less).
const HEXDB = "https://hexdb.io/api/v1";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
  });

async function getJson(url) {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function getAirport(icao) {
  if (!icao) return null;
  const a = await getJson(`${HEXDB}/airport/icao/${encodeURIComponent(icao)}`);
  if (!a) return { icao };
  return {
    icao: a.icao || icao,
    iata: a.iata || null,
    name: a.airport || null,
    city: a.region_name || null,
    country: a.country_code || null,
    latitude: a.latitude ?? null,
    longitude: a.longitude ?? null,
  };
}

export async function onRequestGet(context) {
  const { params, request } = context;
  const icao = (params.icao || "").toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(icao)) {
    return json({ error: "Invalid ICAO24 hex address" }, 400);
  }

  const callsign = new URL(request.url).searchParams.get("callsign");

  const [ac, routeRaw] = await Promise.all([
    getJson(`${HEXDB}/aircraft/${icao}`),
    callsign ? getJson(`${HEXDB}/route/icao/${encodeURIComponent(callsign.trim())}`) : null,
  ]);

  // Resolve route airports (e.g. "EGLL-KJFK") into full airport objects.
  let route = null;
  if (routeRaw && routeRaw.route) {
    const [from, to] = String(routeRaw.route).split("-");
    const [origin, destination] = await Promise.all([getAirport(from), getAirport(to)]);
    route = { raw: routeRaw.route, origin, destination };
  }

  const aircraft = ac
    ? {
        registration: ac.Registration || null,
        typeCode: ac.ICAOTypeCode || null,
        manufacturer: ac.Manufacturer || null,
        model: ac.Type || null,
        owner: ac.RegisteredOwners || null,
        country: ac.Country || null,
      }
    : null;

  return json({ icao24: icao, aircraft, route, sources: ["hexdb.io"] });
}
