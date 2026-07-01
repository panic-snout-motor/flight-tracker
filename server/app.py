"""
Flight Tracker — local Flask server.

Runs on your LAN (binds 0.0.0.0) so any device on the network can reach it, and
it's ngrok-friendly: expose it later with `ngrok http 5000` and everything keeps
working (CORS is open and the ATC proxy streams through this box).

What it provides (the stuff that wants a real server, beyond the Cloudflare fns):
  GET /api/health                         -> liveness + config summary
  GET /api/states?lamin&lomin&lamax&lomax -> live aircraft (OpenSky -> adsb.lol)
  GET /api/aircraft/<icao>?callsign=      -> enrichment (hexdb.io)
  GET /api/metar/<icao>                   -> raw + decoded METAR (aviationweather)
  GET /api/atis/<icao>                    -> D-ATIS text (datis.clowd.io)
  GET /api/atc/stream?u=<liveatc-url>     -> proxied ATC audio stream (CORS-safe)
  GET /api/history/<icao>?since=<secs>    -> recorded track for one aircraft
  GET /api/stats                          -> how much history we've recorded

Positions are recorded to a local SQLite DB on every /api/states call, so trails
and playback work with zero extra setup.

Run:
  pip install -r requirements.txt
  python app.py            # http://<your-lan-ip>:5000
Config via environment (or a .env in the project root):
  OPENSKY_CLIENT_ID / OPENSKY_CLIENT_SECRET   (optional, higher rate limits)
  PORT (default 5000)  HOST (default 0.0.0.0)  DB_PATH (default ./history.db)
"""

import os
import sqlite3
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

import requests
from flask import Flask, Response, g, jsonify, request, stream_with_context

# ── Config ──────────────────────────────────────────────────────────────────
# Load a .env from the project root if python-dotenv is available (optional).
try:
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except Exception:
    pass

HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "5055"))  # not 5000 — macOS AirPlay uses that
DB_PATH = os.environ.get("DB_PATH", str(Path(__file__).resolve().parent / "history.db"))
OPENSKY_ID = os.environ.get("OPENSKY_CLIENT_ID")
OPENSKY_SECRET = os.environ.get("OPENSKY_CLIENT_SECRET")

OPENSKY_TOKEN_URL = (
    "https://auth.opensky-network.org/auth/realms/opensky-network/"
    "protocol/openid-connect/token"
)
OPENSKY_STATES_URL = "https://opensky-network.org/api/states/all"
ADSB_BASE = "https://api.adsb.lol/v2"
HEXDB = "https://hexdb.io/api/v1"
METAR_URL = "https://aviationweather.gov/api/data/metar"
DATIS_URL = "https://datis.clowd.io/api"

USER_AGENT = "flight-tracker-local/1.0 (+hobby)"
app = Flask(__name__)


# ── CORS (open — this is a personal LAN/ngrok tool) ─────────────────────────
@app.after_request
def add_cors(resp):
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "GET, OPTIONS"
    return resp


# ── SQLite flight-history store ─────────────────────────────────────────────
def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    con = sqlite3.connect(DB_PATH)
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS positions (
            icao24    TEXT NOT NULL,
            callsign  TEXT,
            ts        INTEGER NOT NULL,
            lat       REAL NOT NULL,
            lon       REAL NOT NULL,
            alt_m     REAL,
            track     REAL,
            velocity  REAL
        )
        """
    )
    con.execute("CREATE INDEX IF NOT EXISTS idx_pos_icao_ts ON positions(icao24, ts)")
    con.commit()
    con.close()


def record_positions(aircraft):
    """Store a snapshot of positions for later trails/playback."""
    if not aircraft:
        return
    now = int(time.time())
    rows = [
        (
            a.get("icao24"),
            a.get("callsign"),
            now,
            a.get("latitude"),
            a.get("longitude"),
            a.get("baroAltitude"),
            a.get("heading"),
            a.get("velocity"),
        )
        for a in aircraft
        if a.get("icao24") and a.get("latitude") is not None
    ]
    if not rows:
        return
    con = sqlite3.connect(DB_PATH)
    con.executemany(
        "INSERT INTO positions (icao24, callsign, ts, lat, lon, alt_m, track, velocity) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        rows,
    )
    con.commit()
    con.close()


# ── OpenSky OAuth (client-credentials), token cached in memory ──────────────
_token = {"value": None, "expires_at": 0}
_token_lock = threading.Lock()


def opensky_token():
    if not (OPENSKY_ID and OPENSKY_SECRET):
        return None
    with _token_lock:
        if _token["value"] and _token["expires_at"] > time.time() + 30:
            return _token["value"]
        resp = requests.post(
            OPENSKY_TOKEN_URL,
            data={
                "grant_type": "client_credentials",
                "client_id": OPENSKY_ID,
                "client_secret": OPENSKY_SECRET,
            },
            headers={"User-Agent": USER_AGENT},
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        _token["value"] = data["access_token"]
        _token["expires_at"] = time.time() + data.get("expires_in", 1800)
        return _token["value"]


def normalize_opensky(s):
    return {
        "icao24": (s[0] or "").strip() or None,
        "callsign": (s[1] or "").strip() or None,
        "originCountry": s[2],
        "lastContact": s[4],
        "longitude": s[5],
        "latitude": s[6],
        "baroAltitude": s[7],
        "onGround": s[8],
        "velocity": s[9],
        "heading": s[10],
        "verticalRate": s[11],
        "geoAltitude": s[13],
        "squawk": s[14] or None,
        "source": "opensky",
    }


def fetch_opensky(bbox):
    params = {}
    if bbox:
        params = {
            "lamin": bbox["lamin"], "lomin": bbox["lomin"],
            "lamax": bbox["lamax"], "lomax": bbox["lomax"],
        }
    headers = {"User-Agent": USER_AGENT}
    token = opensky_token()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    resp = requests.get(OPENSKY_STATES_URL, params=params, headers=headers, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    aircraft = [
        normalize_opensky(s)
        for s in (data.get("states") or [])
        if s[0] and s[5] is not None and s[6] is not None
    ]
    return {"time": data.get("time"), "aircraft": aircraft}


def bbox_to_point(bbox):
    lat = (float(bbox["lamin"]) + float(bbox["lamax"])) / 2
    lon = (float(bbox["lomin"]) + float(bbox["lomax"])) / 2
    d_lat = float(bbox["lamax"]) - float(bbox["lamin"])
    d_lon = float(bbox["lomax"]) - float(bbox["lomin"])
    km = ((d_lat * 111) ** 2 + (d_lon * 85) ** 2) ** 0.5 / 2
    nm = max(20, min(250, round(km / 1.852)))
    return lat, lon, nm


def fetch_adsb(lat, lon, radius_nm):
    url = f"{ADSB_BASE}/point/{lat}/{lon}/{min(radius_nm, 250)}"
    resp = requests.get(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT}, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    aircraft = []
    for a in data.get("ac", []):
        if a.get("lat") is None or a.get("lon") is None:
            continue
        alt = a.get("alt_baro")
        aircraft.append({
            "icao24": (a.get("hex") or "").strip().lower() or None,
            "callsign": (a.get("flight") or "").strip() or None,
            "longitude": a.get("lon"),
            "latitude": a.get("lat"),
            "baroAltitude": round(alt * 0.3048) if isinstance(alt, (int, float)) else None,
            "onGround": alt == "ground",
            "velocity": a.get("gs") * 0.514444 if isinstance(a.get("gs"), (int, float)) else None,
            "heading": a.get("track"),
            "squawk": a.get("squawk"),
            "registration": a.get("r"),
            "type": a.get("t"),
            "source": "adsb.lol",
        })
    return {"time": int(time.time()), "aircraft": [a for a in aircraft if a["icao24"]]}


# ── Routes ──────────────────────────────────────────────────────────────────
@app.route("/api/health")
def health():
    return jsonify({
        "ok": True,
        "opensky_auth": bool(OPENSKY_ID and OPENSKY_SECRET),
        "db": DB_PATH,
        "version": "1.0",
    })


@app.route("/api/states")
def states():
    q = request.args
    keys = ("lamin", "lomin", "lamax", "lomax")
    bbox = {k: q.get(k) for k in keys}
    has_bbox = all(bbox[k] not in (None, "") for k in keys)
    errors = []

    try:
        result = fetch_opensky(bbox if has_bbox else None)
        if result["aircraft"] or not has_bbox:
            record_positions(result["aircraft"])
            return jsonify({**result, "provider": "opensky"})
        errors.append("opensky: empty")
    except Exception as e:  # noqa: BLE001
        errors.append(f"opensky: {e}")

    if has_bbox:
        try:
            lat, lon, nm = bbox_to_point(bbox)
            result = fetch_adsb(lat, lon, nm)
            record_positions(result["aircraft"])
            return jsonify({**result, "provider": "adsb.lol",
                            "notice": "; ".join(errors) or None})
        except Exception as e:  # noqa: BLE001
            errors.append(f"adsb.lol: {e}")

    return jsonify({"error": "All upstream flight sources failed", "detail": errors}), 502


@app.route("/api/aircraft/<icao>")
def aircraft(icao):
    icao = icao.lower()
    if len(icao) != 6 or any(c not in "0123456789abcdef" for c in icao):
        return jsonify({"error": "Invalid ICAO24 hex address"}), 400

    def get_json(url):
        try:
            r = requests.get(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT}, timeout=12)
            return r.json() if r.ok else None
        except Exception:  # noqa: BLE001
            return None

    callsign = request.args.get("callsign")
    ac = get_json(f"{HEXDB}/aircraft/{icao}")
    route = None
    if callsign:
        raw = get_json(f"{HEXDB}/route/icao/{callsign.strip()}")
        if raw and raw.get("route"):
            parts = str(raw["route"]).split("-")

            def airport(code):
                if not code:
                    return None
                a = get_json(f"{HEXDB}/airport/icao/{code}") or {}
                return {"icao": a.get("icao", code), "iata": a.get("iata"),
                        "name": a.get("airport"), "country": a.get("country_code")}

            route = {"raw": raw["route"], "origin": airport(parts[0]),
                     "destination": airport(parts[-1]) if len(parts) > 1 else None}

    info = None
    if ac:
        info = {
            "registration": ac.get("Registration"),
            "typeCode": ac.get("ICAOTypeCode"),
            "manufacturer": ac.get("Manufacturer"),
            "model": ac.get("Type"),
            "owner": ac.get("RegisteredOwners"),
            "country": ac.get("Country"),
        }
    return jsonify({"icao24": icao, "aircraft": info, "route": route, "sources": ["hexdb.io"]})


@app.route("/api/metar/<icao>")
def metar(icao):
    icao = icao.upper()
    try:
        r = requests.get(METAR_URL, params={"ids": icao, "format": "json"},
                         headers={"User-Agent": USER_AGENT}, timeout=12)
        data = r.json() if r.ok else []
        if not data:
            return jsonify({"icao": icao, "metar": None, "notice": "no report"}), 404
        m = data[0]
        return jsonify({
            "icao": icao,
            "raw": m.get("rawOb"),
            "flightCategory": m.get("fltCat"),
            "tempC": m.get("temp"),
            "dewpointC": m.get("dewp"),
            "windDir": m.get("wdir"),
            "windKt": m.get("wspd"),
            "visibility": m.get("visib"),
            "altimeterHpa": m.get("altim"),
            "observed": m.get("obsTime"),
            "source": "aviationweather.gov",
        })
    except Exception as e:  # noqa: BLE001
        return jsonify({"icao": icao, "error": str(e)}), 502


@app.route("/api/atis/<icao>")
def atis(icao):
    icao = icao.upper()
    try:
        r = requests.get(f"{DATIS_URL}/{icao}", headers={"User-Agent": USER_AGENT}, timeout=12)
        if not r.ok:
            return jsonify({"icao": icao, "atis": None, "notice": "no D-ATIS"}), 404
        return jsonify({"icao": icao, "atis": r.json(), "source": "datis.clowd.io"})
    except Exception as e:  # noqa: BLE001
        return jsonify({"icao": icao, "error": str(e)}), 502


# Allowlist ATC streaming to known audio hosts so the box isn't an open proxy.
ATC_ALLOWED_HOSTS = {"d.liveatc.net", "s1-fmt2.liveatc.net", "www.liveatc.net"}


@app.route("/api/atc/stream")
def atc_stream():
    """Proxy a LiveATC (or similar) audio stream so the browser can play it
    without CORS trouble. Pass the stream URL as ?u=... (allowlisted host)."""
    upstream = request.args.get("u")
    if not upstream:
        return jsonify({"error": "missing ?u=<stream url>"}), 400
    host = urlparse(upstream).hostname or ""
    if host not in ATC_ALLOWED_HOSTS:
        return jsonify({"error": f"host not allowed: {host}",
                        "allowed": sorted(ATC_ALLOWED_HOSTS)}), 403
    try:
        upstream_resp = requests.get(upstream, stream=True,
                                     headers={"User-Agent": USER_AGENT}, timeout=15)
    except Exception as e:  # noqa: BLE001
        return jsonify({"error": str(e)}), 502

    content_type = upstream_resp.headers.get("Content-Type", "audio/mpeg")

    def generate():
        try:
            for chunk in upstream_resp.iter_content(chunk_size=8192):
                if chunk:
                    yield chunk
        finally:
            upstream_resp.close()

    return Response(stream_with_context(generate()), content_type=content_type)


@app.route("/api/history/<icao>")
def history(icao):
    icao = icao.lower()
    since = int(request.args.get("since", 0)) or (int(time.time()) - 3600)
    rows = get_db().execute(
        "SELECT ts, lat, lon, alt_m, track, velocity FROM positions "
        "WHERE icao24 = ? AND ts >= ? ORDER BY ts ASC",
        (icao, since),
    ).fetchall()
    return jsonify({
        "icao24": icao,
        "count": len(rows),
        "track": [dict(r) for r in rows],
    })


@app.route("/api/stats")
def stats():
    db = get_db()
    total = db.execute("SELECT COUNT(*) AS c FROM positions").fetchone()["c"]
    distinct = db.execute("SELECT COUNT(DISTINCT icao24) AS c FROM positions").fetchone()["c"]
    span = db.execute("SELECT MIN(ts) AS lo, MAX(ts) AS hi FROM positions").fetchone()
    return jsonify({
        "positions_recorded": total,
        "distinct_aircraft": distinct,
        "earliest": span["lo"],
        "latest": span["hi"],
    })


if __name__ == "__main__":
    init_db()
    print(f"✈  Flight Tracker server on http://{HOST}:{PORT}  (DB: {DB_PATH})")
    print("   LAN: reachable at http://<your-computer-ip>:%d from other devices" % PORT)
    print("   ngrok later:  ngrok http %d" % PORT)
    app.run(host=HOST, port=PORT, threaded=True)
