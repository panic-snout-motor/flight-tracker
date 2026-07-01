# ✈️ Flight Tracker — Master Feature List

A maximum-nerd, feature-rich hobby flight tracker.
**Stack:** React + Vite + Leaflet frontend · Cloudflare Pages Functions (free live data) · optional Flask server (heavy/stateful stuff) · CesiumJS for 3D.
**Data:** all public / open-source, mostly key-less.

Legend for where a feature lives: 🖥️ frontend · ☁️ Cloudflare Function · 🐍 Flask · 🛰️ 3D/Cesium
Status: ✅ done · 🔜 next · 💡 idea

---

## ✅ Progress so far — v2.0 (shipped, builds clean)

The React + Vite + Leaflet frontend and Cloudflare Pages Functions backend are
live and working end-to-end against real data. Shipped this round:

**Core & data** — live map (positions rotated by heading), OpenSky (authenticated)
with automatic adsb.lol fallback, viewport bbox fetch (debounced), search by
callsign/registration/ICAO24, **filter bar** (airborne/on-ground, min-altitude,
emergencies-only), **List view** (sortable, accessible table), **live stats strip**.

**Enrichment** — registration/manufacturer/model/operator/type + route with airport
details (hexdb.io), **aircraft photos** (Planespotters), **friendly aircraft-type
info** (34 ICAO types: category/engines/seats/blurb), **flight progress** (great-circle
distance flown / to-go + ETA), **compass heading rose**, **read-aloud** (Web Speech).

**Airport** — **live METAR** in plain language (aviationweather.gov).

**Alerts** — emergency squawk highlighting + banner, **watch a flight** → notify,
notifications for watched/emergency flights while running.

**PWA** — installable (manifest + icons), offline app shell (service worker), web-push
handler scaffolded (needs server VAPID + KV for fully-closed push).

**Theming** — **10 themes** (Minimal/Classic/Vibrant/Techy incl. Paper, Nordic,
Solarized, Sunset, Ocean, Matrix, Cyberpunk), live switch no-reload, persisted to
localStorage, **basemap auto-matches theme** (light/dark/satellite).

**UX/A11y** — large text, ARIA labels, reduced-motion + high-contrast support,
**Map/List toggle**, **onboarding Help overlay**.

Everything above is built with disjoint files by parallel agents and integrated by
the orchestrator. Inline statuses below updated to match.

---

## 🎯 Design direction (priority) — HUD-style, panel-based UI

The current navigation needs to feel less like a conventional web app and more like a
**HUD / pro creative tool**. Think **Adobe Illustrator / Photoshop**: moveable, dockable,
collapsible panels the user arranges themselves over the map canvas.

- 🔜 🖥️ **Settings panel** — a dedicated, central settings surface (see §15) that governs
  everything, opened from the HUD rather than buried in scattered menus.
- 🔜 🖥️ **HUD-like navigation** — replace fixed chrome with free-floating panels the user
  can move, dock, resize, collapse, and close (see §12b for the full spec).
- 🔜 🖥️ **Adobe-Illustrator-style workspace** — panels snap to edge rails / docks, tear off
  to float, remember their position, and the whole layout is saveable as a named workspace.

This is the target UX for §12 (Layout), §12b (Customizable HUD) and §15 (Unified settings) —
build those toward this vision.

---

## 1. Core live tracking
- ✅ 🖥️ Live aircraft positions on a map, rotated by heading
- ✅ ☁️ OpenSky (authenticated) with automatic adsb.lol fallback
- ✅ ☁️ Bounding-box fetch that follows the map viewport, debounced
- ✅ 🖥️ Search by callsign / registration / ICAO24
- 🔜 🖥️ **Search autocomplete** — live dropdown suggestions as you type:
  - Suggests from aircraft currently in view (callsign, registration, ICAO24)
  - Also airports (ICAO/IATA/name) and airlines (from callsign prefix)
  - Keyboard nav: ↑/↓ to move, Enter to select, Esc to close
  - Recent searches + favorites pinned at top
  - Fuzzy matching (typo-tolerant) with matched characters highlighted
  - Grouped results ("Aircraft", "Airports", "Airlines") with icons
  - Debounced; selecting an item selects/pans to it on the map
  - Accessible: ARIA combobox pattern, screen-reader announcements
- ✅ 🖥️ Filter panel: by altitude band + on-ground toggle + emergencies-only (airline/type: 💡 next)
- 💡 🖥️ "Follow" mode — camera locks onto a selected aircraft
- 💡 🖥️ Smooth position interpolation between refreshes (dead-reckoning)
- 💡 🖥️ Cluster markers when zoomed out; declutter labels
- 💡 ☁️ Multi-source merge (OpenSky + adsb.fi + airplanes.live) deduped by ICAO24
- 💡 🖥️ Adjustable refresh rate + "pause updates" button

## 2. Satellite & map layers
- ✅ 🖥️ Basemap switcher: Dark / Satellite (Esri World Imagery) / Streets
- 💡 🖥️ Sentinel-2 / Landsat true-color layer (ESA/NASA, free)
- 💡 🖥️ Live weather radar overlay (RainViewer, free tiles)
- 💡 🖥️ Cloud cover / IR satellite overlay
- 💡 🖥️ Wind-aloft + jet-stream overlay (explains groundspeed)
- 💡 🖥️ Day/night terminator line
- 💡 🖥️ Airspace boundaries, controlled zones, airways (OpenAIP)
- 💡 🖥️ Airport & navaid markers (OurAirports open data)
- 💡 🖥️ Heatmap layer built from recorded history

## 3. 3D viewer (CesiumJS) 🛰️
- 🔜 🛰️ Toggle-able 3D globe alongside the 2D map
- 🔜 🛰️ Real 3D aircraft models per ICAO type, live heading/pitch
- 🔜 🛰️ **"Flight viewer ahead of time"** — enter a route (e.g. EGLL→KJFK),
        draw the great-circle path and fly the camera along it before departure
- 💡 🛰️ Altitude-accurate terrain (Cesium World Terrain)
- 💡 🛰️ Camera presets: chase cam, tower cam, cockpit-ish view
- 💡 🛰️ Sun/lighting synced to real time-of-day
- 💡 🛰️ Record a 3D flyover to a shareable clip/GIF

### Predicted-conditions cockpit preview 🌤️🛰️ (WebGL)
Fly your route *before departure* and see what it'll actually look like out the window —
using the **forecast** conditions at the future flight time, not "right now". Rendered in
the browser with **WebGL** (Cesium's GPU 3D — the web equivalent of OpenGL; no native OpenGL).
- 💡 🛰️ **Cockpit / first-person camera** flying the planned route at cruise altitude
- 💡 🛰️ **Astronomically-accurate sky** for the flight's date/time & position:
        sun, moon phase & position, stars/constellations, day-night terminator, golden hour
- 💡 🛰️ **Predicted cloud layers** rendered volumetrically from a forecast (cloud base/tops,
        coverage) at each leg's ETA — see if you'll be above/below/in cloud
- 💡 ☁️ **Forecast weather along the route** sampled per-waypoint at its ETA (winds, visibility,
        precip, cloud) from a free forecast source (Open-Meteo / aviationweather.gov)
- 💡 🛰️ **Terrain out the window** (Cesium World Terrain) so mountains/coastlines look right
- 💡 🛰️ **Time scrubber** — drag through the flight to preview any point; pick departure time
        and watch the lighting/weather change
- 💡 🖥️ Uses the same route as §14's flight-plan builder — plan once, preview here

**Visual bar: "real-ish", not photoreal.** Goal is a *convincing* out-the-window view —
recognizable sky, believable clouds, real terrain shapes — running smoothly at 60fps in a
browser via WebGL. Deliberately *not* aiming for a full flight-sim / ray-traced render:
prefer atmospheric shaders, billboarded/volumetric-lite clouds, and Cesium's built-in sky &
terrain over expensive photorealism. Looks good on a laptop GPU > pixel-perfect.

## 4. Airport info & ATIS 📻
- 🔜 ☁️ **D-ATIS** decoded (datis.clowd.io, free US airports): runway, wind, altimeter
- ✅ ☁️ Live **METAR** for any airport in plain language (aviationweather.gov) · TAF 💡 next
- 💡 🐍 ATIS audio stream / text-to-speech playback
- 💡 ☁️ Airport delay stats & active runway config
- 💡 🖥️ Live departures / arrivals board per airport
- 💡 🖥️ Airport detail page: elevation, frequencies, runways, timezone
- 💡 ☁️ NOTAMs for selected airport (FAA/ICAO feeds)

## 5. Aircraft enrichment
- ✅ ☁️ Registration, manufacturer, model, operator, type code (hexdb.io)
- ✅ ☁️ Scheduled route with origin/destination airport details
- ✅ ☁️ Aircraft photos (Planespotters, with photographer credit)
- 💡 ☁️ Airline logo + name from callsign prefix
- 💡 ☁️ FAA registry deep-dive (US tail numbers): owner, age, serial
- 💡 🖥️ Aircraft age / "first flight" trivia
- ✅ 🖥️ Aircraft-type info: category, engine count, typical seats, blurb (34 types)

## 6. Alerts, watchlists & notifications
- ✅ 🖥️ Emergency squawk highlighting (7500/7600/7700) — pulsing red
- ✅ 🖥️ Emergency banner when a squawk is detected (sound: 💡 next)
- ✅ 🖥️ Watchlist: notify when a watched flight appears in view (client-side, while running)
- 💡 🐍 Geofence: "ping me when any aircraft enters my area / flies over my house"
- 💡 🐍 Low-altitude / circling-pattern alert (survey planes, helicopters)
- 💡 🐍 Interesting-aircraft feed: military, government, blocked tails, vintage, Antonovs
- 🔜 ☁️ Push notifications — SW handler + subscribe() done; needs VAPID keys + KV store

## 7. History, playback & analytics 🐍
- ✅ 🐍 Record every position to SQLite (Flask server auto-records on each fetch)
- ✅ 🐍 Per-aircraft track history API (`/api/history/<icao>`) + `/api/stats`
- 💡 🖥️ Time-machine playback — scrub any past day and replay traffic
- 💡 🖥️ Per-aircraft trail: recent path, colored blue→red by altitude
- 💡 🖥️ Traffic-density heatmap over time (hexbin)
- 💡 🖥️ Stats dashboard: busiest routes, highest/fastest/farthest of the day
- 💡 🖥️ "Noise over my house" overflight counter
- 💡 🐍 Export: GeoJSON / CSV / KML (opens in Google Earth)

## 8. Deep-nerd / raw-data toys
- 💡 🐍 Raw Mode-S / ADS-B message inspector (decode the hex frames)
- 💡 🖥️ Squawk-code decoder with rare-code highlighting
- 💡 🖥️ Contrail predictor (humidity aloft + altitude)
- ✅ 🖥️ Great-circle distance & bearing (powers flight-progress + ETA)
- 💡 🖥️ Live "leaderboard": highest, fastest, most-tracked right now
- 💡 🖥️ CLI + public read-only API so friends can script against your data

## 9. Optional own-receiver path (later)
- 💡 🐍 RTL-SDR + readsb/tar1090 → your own sub-second local feed
- 💡 🐍 Contribute your feed back to the open networks
- 💡 🖥️ Blend local receiver data with internet sources on one map

## 10. Polish & UX
- ✅ 🖥️ Accessible: large text, ARIA labels, reduced-motion + high-contrast support
- ✅ 🖥️ Theme system with 10 themes (light & dark) — see §11
- ✅ 🖥️ Mobile-friendly layout + PWA install
- 💡 🖥️ Shareable deep links (map position + selected aircraft in URL)
- 💡 🖥️ Keyboard shortcuts for power users
- ✅ 🖥️ Onboarding Help overlay ("what can I do here")

## 11. Theming & customization 🎨
### Base themes / palettes
- 💡 🖥️ Light / dark / auto (follows OS `prefers-color-scheme`)
- 💡 🖥️ **Radar green** — classic phosphor CRT ATC scope look
- 💡 🖥️ **Amber CRT** — retro monochrome terminal vibe
- 💡 🖥️ **Midnight blue** (current default) polished
- 💡 🖥️ **High-contrast / accessibility** theme (WCAG AAA)
- 💡 🖥️ **Sepia / paper** — vintage aeronautical chart look
- 💡 🖥️ **Neon / synthwave** — magenta+cyan on near-black
- 💡 🖥️ **Solarized** light & dark
- 💡 🖥️ **Dracula / Nord / Gruvbox / Catppuccin** developer palettes
- 💡 🖥️ **Blueprint** — white lines on navy, drafting-table style
- 💡 🖥️ **Sectional chart** — mimic FAA VFR sectional colors
- 💡 🖥️ **NOTAM/monochrome** print-friendly theme

### Theming engine
- ✅ 🖥️ All colors as CSS custom properties, themes applied to `<html>`
- ✅ 🖥️ Live theme switcher in the UI, no reload
- ✅ 🖥️ Persist choice in `localStorage` (URL-param sharing: 💡 next)
- 💡 🖥️ **Custom theme builder** — pick accent/bg/ink, live preview, export JSON
- 💡 🖥️ Import/share themes as a small JSON snippet or shareable link
- 💡 🖥️ Per-element accent overrides (marker color, trail gradient, panel tint)
- 💡 🖥️ Auto theme by time-of-day (light by day, dark at night, synced to sun)
- 💡 🖥️ Auto theme by weather/season (optional, playful)

### Map skinning (ties into §2 layers)
- 💡 🖥️ Match basemap to theme (dark tiles for dark theme, voyager for light)
- 💡 🖥️ Custom MapLibre style JSON per theme (fully restyle roads/water/labels)
- 💡 🖥️ Grayscale / muted basemap so aircraft pop
- 💡 🖥️ Adjustable basemap opacity / desaturation slider

### Marker & trail styling
- 💡 🖥️ Aircraft icon sets: filled plane, silhouette, dot, chevron, real type-shaped
- 💡 🖥️ Icon size / scale-with-zoom controls
- 💡 🖥️ Color planes by: altitude, speed, airline, aircraft type, or fixed
- 💡 🖥️ Trail style: solid / dashed / fading tail / glow
- 💡 🖥️ Configurable altitude→color gradient (pick your own ramp)
- 💡 🖥️ Label toggles: callsign, altitude, speed, none

### Typography & density
- 💡 🖥️ Font choice: system / mono (nerd mode) / dyslexia-friendly (OpenDyslexic)
- 💡 🖥️ Text size scale (small / normal / large) — accessibility win
- 💡 🖥️ UI density: comfortable / compact
- 💡 🖥️ Rounded vs sharp corners, panel blur/glass toggle

### Fun extras
- 💡 🖥️ Reduced-motion respected across all themes (already scaffolded)
- 💡 🖥️ Optional CRT scanline / vignette overlay for retro themes
- 💡 🖥️ Themeable emergency color (not just red) for color-blind users
- 💡 🖥️ Color-blind-safe palettes (deuteranopia / protanopia / tritanopia)
- 💡 🖥️ Sound theme: optional radio-chatter ambience, ping on new aircraft

## 12. Layout & workspace
- 💡 🖥️ Resizable / dockable details panel (left/right/bottom)
- 💡 🖥️ Split view: 2D map + 3D globe side by side
- 💡 🖥️ Pop-out mini radar / picture-in-picture
- 💡 🖥️ Fullscreen / kiosk mode (great on a spare monitor)
- 💡 🖥️ Saveable layout presets

## 12b. Customizable HUD (draggable widgets) 🎛️
The whole UI as free-floating, movable panels overlaid on the map — like a
game HUD / cockpit MFD you arrange yourself.
### Core interaction
- 💡 🖥️ Drag any panel anywhere on screen (grab by its title bar)
- 💡 🖥️ Resize panels from a corner/edge handle
- 💡 🖥️ Snap-to-grid + snap-to-edges while dragging
- 💡 🖥️ Magnetic docking zones (top/bottom/left/right rails)
- 💡 🖥️ Collapse / expand (minimize to just the title bar)
- 💡 🖥️ Pin / unpin (pinned = stays, unpinned = auto-hide when idle)
- 💡 🖥️ Close a widget; re-add from a "widgets" menu
- 💡 🖥️ Z-order: click to bring to front; lock a widget in place
- 💡 🖥️ Adjustable panel opacity so the map shows through (true HUD feel)
### Available widgets (mix & match)
- 💡 🖥️ Aircraft details card
- 💡 🖥️ Live aircraft list / table (sortable)
- 💡 🖥️ Search box
- 💡 🖥️ Mini-radar / overview map
- 💡 🖥️ Filters panel (altitude/airline/type)
- 💡 🖥️ Stats / leaderboard (highest, fastest, count)
- 💡 🖥️ Clock (local + UTC/Zulu) and refresh countdown
- 💡 🖥️ Weather/METAR strip for a chosen airport
- 💡 🖥️ ATIS readout
- 💡 🖥️ Watchlist / alerts feed
- 💡 🖥️ Compass / heading rose
- 💡 🖥️ Selected-aircraft instrument tape (altitude + speed + vertical rate)
- 💡 🖥️ Layer / theme quick-switcher
### Layout management
- 💡 🖥️ Save named HUD layouts ("desk setup", "big-screen", "mobile")
- 💡 🖥️ Per-layout persistence in `localStorage` + export/import JSON
- 💡 🖥️ Share a HUD layout via URL
- 💡 🖥️ "Edit mode" toggle: lock the HUD so panels don't move by accident
- 💡 🖥️ Reset-to-default button
- 💡 🖥️ Responsive fallback: HUD reflows to a stacked layout on small screens
### Implementation notes
- Libraries that fit React well: `react-grid-layout` (grid + resize + persist),
  `react-rnd` (free-drag + resize), or `dnd-kit` for custom behavior.
- Store each widget as `{ id, type, x, y, w, h, opacity, pinned, collapsed }`.
- Keep it accessible: keyboard move/resize, focus rings, respects reduced-motion.

## 14. Home flight-sim & student-pilot features 🎮🧑‍✈️
For the wannabe pilot running MSFS / X-Plane / Prepar3D at home.

### Sim integration
- 💡 🐍 **MSFS / X-Plane bridge** — read your sim's own position (SimConnect for
  MSFS, UDP data output for X-Plane) and show *your* aircraft on the map
- 💡 🐍 Broadcast your sim flight so friends can track you live
- 💡 🐍 Overlay real-world traffic *into* your sim area for company on the ramp
- 💡 🖥️ "Fly-along" — pick a real airliner and mirror its route in your sim
- 💡 🐍 Export a tracked real flight as an MSFS/X-Plane flight plan (.pln / .fms)

### Online ATC networks
- 💡 ☁️ **VATSIM / IVAO** live layer — online pilots + controllers, sectors online
- 💡 🖥️ Show which ARTCC/TRACON/tower positions are staffed right now
- 💡 🖥️ Controller coverage map + frequencies
- 💡 🖥️ VATSIM METAR / online events calendar

### Flight planning (§3's previewer, grown up)
- 💡 🖥️ **Flight-plan builder** — waypoints, airways, SIDs/STARs, altitudes
- 💡 ☁️ Route autocomplete from real airway/navaid data (OpenAIP / navdata)
- 💡 🖥️ Fuel & time estimate (great-circle + winds aloft)
- 💡 🖥️ Top-of-climb / top-of-descent markers, cruise altitude optimizer
- 💡 🖥️ Vertical profile view (altitude vs distance) of the plan
- 💡 🖥️ Export/print an OFP-style flight plan; share via link
- 💡 ☁️ SimBrief-style dispatch summary (weights, fuel, alternates)

### View flight plans in advance 🗺️
See any plan laid out before it's flown — on the 2D map, the vertical profile, and the
3D cockpit preview (§3).
- 💡 🖥️ **Load / import a plan** — paste a route string (EGLL DCT ... KJFK), or import
        `.pln` / `.fms` / SimBrief / standard route formats
- 💡 🖥️ **Plan overview** — full route on the map with waypoints, distances, headings,
        leg times and per-leg ETAs before departure
- 💡 🖥️ **Set a departure time** → compute ETAs per waypoint, then feed those into the
        predicted-conditions preview (§3) for weather/sky at each point
- 💡 🖥️ **Compare plans** — view alternate routings side by side (distance / time / weather)
- 💡 🖥️ **Preview button** — jump straight from a plan into the 3D cockpit fly-through (§3)

### Charts & procedures
- 💡 🖥️ **Approach / SID / STAR plates** for an airport (open charts where available)
- 💡 🖥️ Runway diagram with lengths, headings, ILS frequencies
- 💡 🖥️ Airport frequencies (ATIS, ground, tower, approach, center)
- 💡 🖥️ Navaids overlay: VORs, NDBs, fixes, airways (OpenAIP)
- 💡 🖥️ VNAV/LNAV cheat sheet for the selected procedure

### Instruments & "glass cockpit"
- 💡 🖥️ **Instrument panel widget** (ties into HUD §12b): airspeed tape,
  altimeter, attitude indicator, heading bug, VSI, HSI
- 💡 🖥️ Live "cockpit view" for a selected real aircraft (derived instruments)
- 💡 🖥️ E6B flight computer: wind triangle, true airspeed, density altitude
- 💡 🖥️ CG / weight-and-balance calculator
- 💡 🖥️ Crosswind component calculator for the active runway + current METAR

### Aviation weather (pilot-grade)
- 💡 ☁️ Decoded **METAR/TAF** with plain-English translation
- 💡 🖥️ **Winds & temps aloft** by altitude (FB winds)
- 💡 🖥️ Density-altitude & performance warnings
- 💡 🖥️ Icing / turbulence / SIGMET-AIRMET overlays (aviationweather.gov, free)
- 💡 🖥️ Ceiling & visibility flight-category coloring (VFR/MVFR/IFR/LIFR)

### Learning / training
- 💡 🖥️ Phonetic alphabet + squawk/Q-code reference cards
- 💡 🖥️ "Decode this METAR" and "read back this clearance" practice quizzes
- 💡 🖥️ Airport & callsign flashcards (ICAO ↔ IATA, airline telephony)
- 💡 🖥️ Glossary of aviation terms with hover definitions across the app
- 💡 🖥️ ATC phraseology cheat sheet keyed to what you're watching

### Radio / comms
- 🔜 🖥️ **Live ATC airports on the map** — airport markers showing which fields
  have a live feed available:
  - 📻 speaker icon on airports that have a LiveATC.net feed
  - Click an airport → popup lists its feeds (Tower, Ground, Approach, ATIS…)
  - Inline player: play/pause, volume, "now playing" frequency label
  - Multiple simultaneous feeds (listen to Tower + Ground together)
  - Marker pulses / equalizer animation while a feed is playing
  - Filter map to "airports with live ATC only"
  - Auto-suggest the nearest feed for an aircraft you're watching on approach
- 💡 🐍 Stream proxy via Flask (CORS + hides the upstream URL) if needed
- 💡 🖥️ Sync the audio to the aircraft you're watching on approach
- 💡 🐍 Optional transcript of the ATC feed (speech-to-text)
- 💡 🖥️ Feed status (online/offline) + listener count where available

## 15. Unified settings ⚙️
One central, searchable settings panel that governs everything above — no more
options scattered across menus. The single source of truth for user preferences.

### Structure
- 💡 🖥️ One settings modal/drawer with tabbed or sidebar categories:
  - **Appearance** — theme, base map, fonts, density, marker/trail style (§11)
  - **HUD & layout** — widgets, saved layouts, edit-mode lock (§12/§12b)
  - **Map & data** — refresh rate, data source priority, units, cluster toggle
  - **Filters** — default altitude/type/airline filters (§1)
  - **Alerts** — watchlists, geofences, emergency sound (§6)
  - **Flight-sim** — sim bridge, VATSIM/IVAO, LiveATC (§14)
  - **Privacy & about** — location permission, data sources, version, credits
- 💡 🖥️ **Search within settings** ("type to find any setting")
- 💡 🖥️ Each setting has a label + one-line help text

### Behavior
- 💡 🖥️ Single settings store (React context/reducer) — one object, one source of truth
- 💡 🖥️ Persist to `localStorage`; live-apply with no reload
- 💡 🐍 Optional cloud sync of settings across devices (Flask + tiny KV)
- 💡 🖥️ **Units everywhere** — ft/m, kn/mph/km·h, °C/°F, UTC/local, respected app-wide
- 💡 🖥️ **Import / export** all settings as one JSON file (backup & share)
- 💡 🖥️ **Reset** — per-section or full "restore defaults"
- 💡 🖥️ Sensible defaults + "recommended" preset; profiles (Casual / Nerd / Pilot)
- 💡 🖥️ Deep-link to a specific setting; shareable config via URL
- 💡 🖥️ Keyboard shortcut to open (e.g. `,`); fully keyboard-navigable & ARIA-labeled
- 💡 🖥️ Feature flags for experimental toggles (3D, sim bridge, raw Mode-S)

## 13. Gamification & social
- 💡 🐍 "Planes spotted" logbook — collect types/airlines you've seen
- 💡 🐍 Achievements: first A380, first emergency, 100 tails in a day
- 💡 🖥️ Rarity score for unusual aircraft in view
- 💡 🖥️ Daily challenge / "spot the plane" mode
- 💡 🖥️ Shareable trading-card image of a cool aircraft you tracked

## 16. Gaps & cross-cutting concerns 🧩
Structural things that aren't "another feature" but will bite if ignored — data
correctness, resilience, and the infrastructure that everything above assumes.

### Data quality & correctness
- 💡 🖥️ **Staleness handling** — mark stale positions, show "last seen Xs ago", fade/coast
  aircraft that stop updating (ties into dead-reckoning §1)
- 💡 🖥️ **Position-source badge** — distinguish real ADS-B vs MLAT (triangulated) vs estimated
- 💡 🖥️ **Interpolation confidence** — show when a shown position is extrapolated, not measured
- 💡 ☁️ **Callsign → flight-number resolution** (e.g. BAW123 → BA123) alongside telephony decode
- 💡 🖥️ **Airport ground movements** — taxi/gate/stand mapping for on-ground aircraft
- 💡 🖥️ **Per-airport local time** displayed next to UTC/Zulu (beyond the units toggle §15)
- 💡 🖥️ **FL notation** (FL350) + statute/nautical mile options in the units system (§15)
- 💡 🖥️ **VFR conspicuity decode** — 1200/7000 and other non-emergency squawks (extends §6)
- 💡 🖥️ **Wake-turbulence category** icons (Light / Medium / Heavy / Super)

### Resilience & error states
- 💡 🖥️ **Explicit empty / error / offline states** — what the UI shows when a source is down,
  returns nothing, or the network drops
- 💡 ☁️ **Rate-limit & quota handling** — backoff, caching, graceful degradation when OpenSky
  OAuth or other sources throttle; surface "using fallback source" to the user
- 💡 🖥️ **Performance at scale** — WebGL/canvas marker layer for thousands of aircraft, not just
  clustering when zoomed out (§1)

### Accessibility (beyond §10)
- 💡 🖥️ **Non-visual map equivalent** — a live text/list representation of what's spatially
  on-screen, since the map canvas is the hardest part for screen readers
- 💡 🖥️ Optional **sonification** of nearby/overhead traffic

### Infrastructure & platform
- 💡 **Testing & CI** — unit + integration tests, visual-regression on the map, verify each
  feature; a story for how shipped features stay working
- 💡 **Error reporting & telemetry** — privacy-respecting crash/error capture and basic usage
  signals
- 💡 🖥️ **i18n / localization** — everything currently assumes English; extract strings, allow
  locale-aware units, dates, numbers
- 💡 🐍 **Accounts / multi-user model** — watchlists, saved HUD layouts, and the logbook all
  imply per-user state; define an account model (or a clear "local-only" stance) rather than
  only "optional cloud sync" (§15)

### Sharing
- 💡 🖥️ **Screenshot / share current view** — export an image of the live map as-seen (distinct
  from trading cards §13 and deep links §10)

---

## Free / open data sources referenced
| Source | What | Key? |
|---|---|---|
| OpenSky Network | live positions | OAuth (free) |
| adsb.lol / adsb.fi / airplanes.live | live positions + reg/type | none |
| hexdb.io | aircraft + route + airport | none |
| datis.clowd.io | D-ATIS (US) | none |
| aviationweather.gov | METAR / TAF | none |
| Esri World Imagery | satellite tiles | none |
| Sentinel-2 / Landsat | satellite imagery | free |
| RainViewer | weather radar tiles | none |
| OpenAIP | airspace / navaids | free |
| OurAirports | airport database | none |
| Planespotters / JetPhotos | aircraft photos | free tier |
| FAA registry | US ownership | none |
