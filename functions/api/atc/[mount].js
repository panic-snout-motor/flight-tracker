// GET /api/atc/:mount
// Live ATC audio proxy. LiveATC.net protects its streams against hot-linking
// (a direct request returns 403), so we resolve the feed's .pls playlist and
// pipe the real audio stream back to the browser with a browser-like Referer.
//
// :mount is a LiveATC feed id, e.g. "kjfk_twr", "klax_twr". The <audio> element
// in the client points straight at this endpoint.
const BASE = "https://www.liveatc.net";

// Pretend to be a normal browser visiting the LiveATC listen page — this is what
// lets us past the hot-link/referer check.
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Referer: `${BASE}/`,
  Accept: "*/*",
};

const err = (message, status = 502) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export async function onRequestGet(context) {
  const mount = String(context.params.mount || "").toLowerCase();
  // Mounts are short alphanumeric-with-underscore ids; reject anything else so
  // this can't be turned into an open proxy.
  if (!/^[a-z0-9_]{2,40}$/.test(mount)) {
    return err("Invalid feed id", 400);
  }

  try {
    // 1) Resolve the playlist to find the current streaming node URL.
    const plsRes = await fetch(`${BASE}/play/${mount}.pls`, { headers: BROWSER_HEADERS });
    if (!plsRes.ok) {
      return err(`Feed "${mount}" is unavailable (playlist ${plsRes.status}).`, 404);
    }
    const pls = await plsRes.text();
    const match = pls.match(/^File\d+=(\S+)/im);
    const streamUrl = match && match[1];
    if (!streamUrl) {
      return err(`Feed "${mount}" has no active stream right now.`, 404);
    }

    // 2) Connect to the stream node and pipe the audio straight through.
    const upstream = await fetch(streamUrl, { headers: BROWSER_HEADERS });
    if (!upstream.ok || !upstream.body) {
      return err(`Feed "${mount}" is offline right now.`, 502);
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") || "audio/mpeg",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (e) {
    return err(`Could not reach the ATC feed: ${e.message}`);
  }
}
