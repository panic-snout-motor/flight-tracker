# ✈️ Plane Spotter — Live Flight Tracker

A calm, accessible Progressive Web App that shows aircraft flying **right now** on a
live map. Click any plane to see everything publicly known about it — registration,
aircraft type, operator, route, altitude, speed and more — pulled from several free
aviation data sources. Built to be easy and comfortable to use.

## Features

- **Live map** of aircraft from [OpenSky Network](https://opensky-network.org)
  (authenticated) with automatic fallback to the key-less [adsb.lol](https://adsb.lol) network.
- **Rich details** per aircraft via [hexdb.io](https://hexdb.io): registration,
  manufacturer, model, operator, and scheduled route with full airport info.
- **Search** by callsign or registration.
- **Emergency alerts** — aircraft squawking 7500/7600/7700 are highlighted and
  can trigger a notification.
- **Watch a flight** — get notified when a flight you care about appears.
- **Installable PWA** — works offline (app shell), installs to your home screen,
  supports notifications.
- **Accessibility-first** — high contrast, large text, keyboard friendly, respects
  `prefers-reduced-motion` and `prefers-contrast`.

## Architecture

- **Frontend:** React + Vite (`src/`), built to `dist/`.
- **Backend:** Cloudflare Pages Functions (`functions/`) — a serverless proxy that
  keeps the OpenSky secret server-side and fans out to the public APIs.
- **Deploy target:** Cloudflare Pages.

```
src/                  React app (UI)
functions/api/        Serverless API endpoints
functions/_lib/       Shared server helpers (OpenSky auth, adsb fallback)
public/               PWA manifest, service worker, icons
```

## Local development

```bash
npm install

# Terminal 1 — run the serverless functions locally (reads secrets from .dev.vars)
npm run build            # build once so wrangler has a dist/ to serve
npx wrangler pages dev dist --port 8788

# Terminal 2 — run the Vite dev server (proxies /api to the functions above)
npm run dev              # http://localhost:5173
```

Secrets for local dev live in `.dev.vars` (git-ignored):

```
OPENSKY_CLIENT_ID=...
OPENSKY_CLIENT_SECRET=...
```

## Deploying to Cloudflare Pages

1. Log in once: `npx wrangler login`
2. Create the project & push the first deploy:
   ```bash
   npm run deploy          # builds, then `wrangler pages deploy dist`
   ```
3. Set the OpenSky secrets on the project (encrypted, never in git):
   ```bash
   npx wrangler pages secret put OPENSKY_CLIENT_ID
   npx wrangler pages secret put OPENSKY_CLIENT_SECRET
   ```
4. Re-deploy if needed. Your app is live at `https://<project>.pages.dev`.

## Security notes

- API secrets are **never** bundled into the frontend — they're used only inside
  the serverless functions.
- `.env`, `.dev.vars` and `credentials.json` are git-ignored. **Rotate the OpenSky
  credentials** if they were ever committed or shared.

## Data sources

OpenSky Network · adsb.lol · hexdb.io · Planespotters · aviationweather.gov — all
free, public aviation data.
