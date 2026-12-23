// Natural neural TTS, server-side (no keys in the public site).
// 1st choice: Gemini TTS (very natural, ja/en) when GEMINI_API_KEY secret is set
//             in Cloudflare Pages settings. Free tier + edge cache + length cap.
// 2nd choice: Google Translate voice via this function (no key), also cached.
// Client falls back to speechSynthesis only if this endpoint fails entirely.

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function wavWrap(pcm, rate) {
  const buf = new ArrayBuffer(44 + pcm.length);
  const v = new DataView(buf);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); wstr(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  wstr(36, "data"); v.setUint32(40, pcm.length, true);
  new Uint8Array(buf).set(pcm, 44);
  return new Uint8Array(buf);
}

async function geminiTts(text, lang, key) {
  const model = "gemini-3.8-flash-tts";
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: (lang === "ja"
            ? "次の文を、温かく自然な声で、子どもに話しかけるように、少し速めのテンポで読み上げてください。文そのものだけを読んでください。\n\n"
            : "Read the following aloud in a warm, natural voice, as if speaking to a child, at a slightly brisk pace. Read only the text itself.\n\n") + text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { languageCode: lang === "ja" ? "ja-JP" : "en-US", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Leda" } } },
        },
      }),
    }
  );
  if (!resp.ok) throw new Error("gemini " + resp.status);
  const data = await resp.json();
  const part = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
  if (!part) throw new Error("gemini no audio");
  const bytes = b64ToBytes(part.inlineData.data);
  const mime = part.inlineData.mimeType || "";
  if (mime.includes("wav")) return { bytes, type: "audio/wav" };
  const rate = parseInt((mime.match(/rate=(\d+)/) || [])[1] || "24000", 10);
  return { bytes: wavWrap(bytes, rate), type: "audio/wav" };
}

async function googleTts(text, lang) {
  // Google voice accepts ~200 chars per request; split on sentence ends.
  const pieces = [];
  let cur = "";
  for (const s of text.match(/[^。.!?！？]+[。.!?！？]?/g) || [text]) {
    if (cur && cur.length + s.length > 180) { pieces.push(cur); cur = s; }
    else cur += s;
  }
  if (cur) pieces.push(cur);
  const parts = [];
  for (const piece of pieces) {
    const url = "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob" +
      `&tl=${lang === "ja" ? "ja" : "en"}&q=${encodeURIComponent(piece)}`;
    const resp = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36" },
    });
    if (!resp.ok) throw new Error("google " + resp.status);
    parts.push(new Uint8Array(await resp.arrayBuffer()));
  }
  const total = parts.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of parts) { out.set(c, off); off += c.length; }
  if (!total) throw new Error("google empty");
  return { bytes: out, type: "audio/mpeg" };
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return new Response("forbidden", { status: 403 });
  }
  let body;
  try { body = await request.json(); } catch (e) { return new Response("bad json", { status: 400 }); }
  const lang = body.lang === "en" ? "en" : "ja";
  const text = String(body.text || "").trim().slice(0, 600);
  if (!text) return new Response("empty", { status: 400 });

  const engine = env.GEMINI_API_KEY ? "gemini" : "google";
  const cache = caches.default;
  const digest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode("v2:" + engine + ":" + lang + ":" + text));
  const keyHex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  const cacheKey = new Request(new URL("/api/tts-cache/" + keyHex, request.url).toString());
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let audio;
  try {
    audio = engine === "gemini"
      ? await geminiTts(text, lang, env.GEMINI_API_KEY)
      : await googleTts(text, lang);
  } catch (e) {
    if (engine === "gemini") {
      try { audio = await googleTts(text, lang); }
      catch (e2) { return new Response("tts failed", { status: 502 }); }
    } else {
      return new Response("tts failed: " + e.message, { status: 502 });
    }
  }
  const res = new Response(audio.bytes, {
    headers: {
      "Content-Type": audio.type,
      "Cache-Control": "public, max-age=2592000, immutable",
      "X-TTS-Engine": engine,
    },
  });
  await cache.put(cacheKey, res.clone());
  return res;
}
