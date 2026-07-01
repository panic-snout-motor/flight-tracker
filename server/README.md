# ✈️ Flight Tracker — local Flask server

A small Python server for the features that need a real backend (things the
Cloudflare Functions can't do from the edge): a **CORS-safe LiveATC audio
proxy**, **ATIS/METAR** fetching, and **SQLite flight-history** recording for
trails & playback. Binds to your whole LAN and is ngrok-ready.

## Run it

```bash
cd server
pip install -r requirements.txt
python app.py
```

It starts on `http://0.0.0.0:5000`, which means:
- **This machine:** http://localhost:5000
- **Other devices on your Wi-Fi:** http://<your-computer-ip>:5000
  (find your IP with `ipconfig getifaddr en0` on macOS)

### Expose it with ngrok later

```bash
ngrok http 5000
```

ngrok prints a public `https://…ngrok-free.app` URL. Point the frontend's API
base at it and you can reach your tracker from anywhere. CORS is open, so no
extra config needed.

## Config

Reads env vars (or a `.env` in the **project root**, same file the Cloudflare
side uses):

| Var | Purpose | Default |
|---|---|---|
| `OPENSKY_CLIENT_ID` / `OPENSKY_CLIENT_SECRET` | higher OpenSky rate limits | anonymous |
| `PORT` | listen port | `5000` |
| `HOST` | bind address | `0.0.0.0` (whole LAN) |
| `DB_PATH` | history database file | `server/history.db` |

## Endpoints

| Method | Path | What |
|---|---|---|
| GET | `/api/health` | liveness + config summary |
| GET | `/api/states?lamin&lomin&lamax&lomax` | live aircraft (OpenSky → adsb.lol) |
| GET | `/api/aircraft/<icao>?callsign=` | registration/model/route (hexdb.io) |
| GET | `/api/metar/<icao>` | decoded METAR (aviationweather.gov) |
| GET | `/api/atis/<icao>` | D-ATIS text (datis.clowd.io) |
| GET | `/api/atc/stream?u=<url>` | proxied ATC audio (allowlisted hosts) |
| GET | `/api/history/<icao>?since=<epoch>` | recorded track for one aircraft |
| GET | `/api/stats` | how much history has been recorded |

Every `/api/states` call quietly records positions to SQLite, so `/api/history`
and future playback/heatmaps work with no extra setup.

## Notes

- **ATC proxy is allowlisted** to LiveATC hosts (see `ATC_ALLOWED_HOSTS` in
  `app.py`) so the server isn't an open relay. Add hosts there as needed.
- CORS is fully open — this is a personal LAN/ngrok tool, not a public API.
- The dev server is fine for hobby use. For always-on, run behind
  `gunicorn -w 2 app:app` (or `waitress`).
- `history.db` is git-ignored below.
