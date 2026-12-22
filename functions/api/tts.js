// Natural neural TTS via Microsoft Edge Read Aloud voices (no API key).
// Japanese: ja-JP-NanamiNeural / English: en-US-AriaNeural
// Server-side only; responses are cached at the edge so repeat plays are instant.
const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const VOICES = { ja: "ja-JP-NanamiNeural", en: "en-US-AriaNeural" };

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
async function secMsGec() {
  // Windows file time, rounded down to 5 minutes, SHA-256 with the client token.
  let ticks = (Date.now() / 1000 + 11644473600) * 1e7;
  ticks -= ticks % 3e9;
  const data = new TextEncoder().encode(`${ticks.toFixed(0)}${TOKEN}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}
async function synthesize(text, lang) {
  const voice = VOICES[lang];
  const gec = await secMsGec();
  const connId = crypto.randomUUID().replace(/-/g, "");
  const url = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1" +
    `?TrustedClientToken=${TOKEN}&ConnectionId=${connId}` +
    `&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=1-143.0.3650.75`;
  const resp = await fetch(url, {
    headers: {
      "Upgrade": "websocket",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
      "Origin": "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      "Pragma": "no-cache",
      "Cache-Control": "no-cache",
      "Accept-Encoding": "gzip, deflate, br",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  const ws = resp.webSocket;
  if (!ws) throw new Error("websocket upgrade failed: " + resp.status);
  ws.accept();
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("tts timeout")), 20000);
    ws.addEventListener("message", (ev) => {
      if (typeof ev.data === "string") {
        if (ev.data.includes("Path:turn.end")) { clearTimeout(timer); resolve(); }
      } else {
        const buf = new Uint8Array(ev.data);
        if (buf.length < 2) return;
        const headerLen = (buf[0] << 8) | buf[1];
        const header = new TextDecoder().decode(buf.slice(2, 2 + headerLen));
        if (header.includes("Path:audio")) chunks.push(buf.slice(2 + headerLen));
      }
    });
    ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error("tts socket error")); });
    ws.addEventListener("close", () => { clearTimeout(timer); resolve(); });
  });
  const ts = new Date().toISOString();
  ws.send(
    `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
    JSON.stringify({ context: { synthesis: { audio: {
      metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
      outputFormat: "audio-24khz-48kbitrate-mono-mp3",
    } } } })
  );
  const rate = lang === "ja" ? "-8%" : "-5%";
  ws.send(
    `X-RequestId:${connId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n` +
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${lang === "ja" ? "ja-JP" : "en-US"}'>` +
    `<voice name='${voice}'><prosody rate='${rate}'>${esc(text)}</prosody></voice></speak>`
  );
  await done;
  try { ws.close(); } catch (e) {}
  if (!chunks.length) throw new Error("no audio returned");
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

export async function onRequestPost({ request }) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return new Response("forbidden", { status: 403 });
  }
  let body;
  try { body = await request.json(); } catch (e) { return new Response("bad json", { status: 400 }); }
  const lang = body.lang === "en" ? "en" : "ja";
  const text = String(body.text || "").trim().slice(0, 600);
  if (!text) return new Response("empty", { status: 400 });

  const cache = caches.default;
  const keyText = lang + ":" + text;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keyText));
  const keyHex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  const cacheKey = new Request(new URL("/api/tts-cache/" + keyHex, request.url).toString());
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let audio;
  try {
    audio = await synthesize(text, lang);
  } catch (e) {
    return new Response("tts failed: " + e.message, { status: 502 });
  }
  const res = new Response(audio, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=2592000, immutable",
    },
  });
  await cache.put(cacheKey, res.clone());
  return res;
}
