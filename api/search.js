/* Vercel serverless: search YouTube server-side (no API key — parses the results page)
   GET /api/search?q=cocomelon+abcs  ->  {videos:[{id,title,thumb}]} */
export default async function handler(req, res) {
  const q = (req.query.q || "").trim().slice(0, 80);
  if (q.length < 2) return res.status(400).json({ error: "query too short" });
  try {
    const r = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
      headers: { "Accept-Language": "en-US,en;q=0.9", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
    });
    if (!r.ok) return res.status(502).json({ error: "youtube failed" });
    const html = await r.text();
    const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/s) || html.match(/ytInitialData"\s*:\s*(\{.+?\})\s*,\s*"ytInitialPlayerResponse/s);
    if (!m) return res.status(502).json({ error: "parse failed" });
    const data = JSON.parse(m[1]);
    const videos = [], seen = new Set();
    (function walk(o) {
      if (!o || typeof o !== "object" || videos.length >= 24) return;
      if (o.videoRenderer && o.videoRenderer.videoId && o.videoRenderer.title) {
        const id = o.videoRenderer.videoId;
        const title = (o.videoRenderer.title.runs?.[0]?.text || o.videoRenderer.title.simpleText || "").trim();
        if (title && !seen.has(id)) { seen.add(id); videos.push({ id, title, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }); }
      }
      for (const k in o) walk(o[k]);
    })(data);
    res.setHeader("Cache-Control", "s-maxage=3600");
    return res.status(200).json({ videos });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
}
