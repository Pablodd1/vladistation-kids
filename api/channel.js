/* Vercel serverless: fetch a YouTube channel's recent videos via its public RSS feed
   GET /api/channel?id=UCxxxxxxxxxxxxxxxxxxx  ->  {videos:[{id,title,thumb,published}]} */
export default async function handler(req, res) {
  const id = (req.query.id || "").trim();
  if (!/^UC[\w-]{22}$/.test(id)) return res.status(400).json({ error: "bad channel id" });
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
    if (!r.ok) return res.status(502).json({ error: "youtube feed failed" });
    const xml = await r.text();
    const videos = [];
    const entries = xml.split("<entry>").slice(1);
    for (const e of entries.slice(0, 24)) {
      const vid = (e.match(/<yt:videoId>([\w-]+)<\/yt:videoId>/) || [])[1];
      const title = (e.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
      const published = (e.match(/<published>([^<]+)<\/published>/) || [])[1] || "";
      if (vid) videos.push({ id: vid, title, published, thumb: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg` });
    }
    res.setHeader("Cache-Control", "s-maxage=1800");
    return res.status(200).json({ videos });
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
}
