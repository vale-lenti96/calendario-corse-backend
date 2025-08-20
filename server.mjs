import express from "express";
import cors from "cors";
import fetch from "node-fetch";

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 8787;

const R = 6371;
const toRad = (x) => (x * Math.PI) / 180;
const haversine = (lat1, lon1, lat2, lon2) => {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const within = (iso, fromISO, toISO) => {
  const d = new Date(iso);
  return d >= new Date(fromISO) && d <= new Date(toISO);
};

const normalize = (x) => x.trim().toLowerCase().replace(/\s+/g, " ");

const VerifiedSeed = [
  { race_name: "TCS London Marathon", race_url: "https://www.londonmarathonevents.co.uk/london-marathon", date: "2026-04-26", location: "London, UK", country: "UK", distance_km: 42.195, course: { surface: "road", elevation_gain_m: 50, certified: true, typical_weather: "8–13°C" }, logistics: { nearest_airport: "LHR", registration_status: "ballot/charity" }, sources: ["https://www.londonmarathonevents.co.uk/london-marathon"], geo: [51.500, -0.124] },
  { race_name: "Schneider Electric Marathon de Paris", race_url: "https://www.schneiderelectricparismarathon.com/", date: "2026-04-12", location: "Paris, FR", country: "FR", distance_km: 42.195, course: { surface: "road", elevation_gain_m: 80, certified: true, typical_weather: "8–12°C" }, logistics: { nearest_airport: "CDG", registration_status: "open" }, sources: ["https://www.schneiderelectricparismarathon.com/"], geo: [48.8566, 2.3522] },
  { race_name: "NN Marathon Rotterdam", race_url: "https://nnmarathonrotterdam.nl/en/", date: "2026-04-12", location: "Rotterdam, NL", country: "NL", distance_km: 42.195, course: { surface: "road", elevation_gain_m: 40, certified: true, typical_weather: "7–12°C" }, logistics: { nearest_airport: "AMS", registration_status: "tba/open" }, sources: ["https://nnmarathonrotterdam.nl/en/"], geo: [51.9244, 4.4777] },
  { race_name: "Vienna City Marathon", race_url: "https://www.vienna-marathon.com/?lang=en", date: "2026-04-19", location: "Vienna, AT", country: "AT", distance_km: 42.195, course: { surface: "road", elevation_gain_m: 60, certified: true, typical_weather: "7–11°C" }, logistics: { nearest_airport: "VIE", registration_status: "open" }, sources: ["https://www.vienna-marathon.com/?lang=en"], geo: [48.2082, 16.3738] },
];

const srcFetch = async (url, opts = {}) => {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), opts.timeoutMs || 10000);
  try {
    const res = await fetch(url, { headers: { "User-Agent": "CalendarioCorseBot/1.0 (+contact@example.com)" }, signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    clearTimeout(t);
    return null;
  }
};

const geocodeCity = async (q) => {
  if (!q) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`;
    const res = await fetch(url, { headers: { "User-Agent": "CalendarioCorseBot/1.0 (+contact@example.com)" } });
    if (!res.ok) return null;
    const [hit] = await res.json();
    if (!hit) return null;
    return { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon) };
  } catch {
    return null;
  }
};

const providers = {
  seed: async (p) => {
    const out = VerifiedSeed.filter((r) => within(r.date, p.time_window.from, p.time_window.to));
    return out;
  },
};

const dedup = (arr) => {
  const seen = new Map();
  for (const r of arr) {
    const key = `${normalize(r.race_name)}|${r.date}|${r.country || ""}`;
    if (!seen.has(key)) seen.set(key, r);
    else {
      const prev = seen.get(key);
      const merged = {
        ...prev,
        sources: Array.from(new Set([...(prev.sources || []), ...(r.sources || [])])),
        geo: prev.geo || r.geo,
        logistics: { ...(prev.logistics || {}), ...(r.logistics || {}) },
        course: { ...(prev.course || {}), ...(r.course || {}) },
      };
      seen.set(key, merged);
    }
  }
  return Array.from(seen.values());
};

app.post("/api/search-races", async (req, res) => {
  try {
    const p = req.body || {};
    if (!p.time_window || !p.time_window.from || !p.time_window.to) {
      return res.status(400).json({ error: "time_window.from and time_window.to are required (YYYY-MM-DD)" });
    }

    let home = null;
    if (p.home_lat && p.home_lon) {
      home = { lat: Number(p.home_lat), lon: Number(p.home_lon) };
    } else if (p.city_query) {
      home = await geocodeCity(p.city_query);
    }

    const all = [];
    all.push(...(await providers.seed(p)));

    let results = dedup(all)
      .map((r) => ({
        race_name: r.race_name,
        race_url: r.race_url,
        date: r.date,
        location: r.location,
        country: r.country || null,
        distance_km: r.distance_km || null,
        course: r.course || { surface: p.surface || "road" },
        logistics: r.logistics || {},
        sources: r.sources || (r.race_url ? [r.race_url] : []),
        geo: r.geo || null,
      }))
      .filter((r) => within(r.date, p.time_window.from, p.time_window.to))
      .filter((r) => (p.region ? p.region === "Europe" : true))
      .filter((r) => (p.country ? r.country === p.country : true))
      .filter((r) => (p.surface ? (r.course?.surface || "road") === p.surface : true));

    if (home && p.radius_km) {
      results = results.filter((r) => {
        if (!r.geo) return false;
        const d = haversine(home.lat, home.lon, r.geo[0], r.geo[1]);
        r.distance_from_home = Math.round(d);
        return d <= Number(p.radius_km);
      });
    }

    results.sort((a, b) => new Date(a.date) - new Date(b.date));
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: "search_failed", details: String(e) });
  }
});

app.listen(PORT, () => {
  console.log(`search-races backend running on http://localhost:${PORT}`);
});
