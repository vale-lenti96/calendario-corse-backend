# Calendario Corse — Backend (Render)

## Avvio locale
```bash
npm install
npm start
# ascolta su http://localhost:8787
```

## Endpoint
`POST /api/search-races`

### Request JSON
```json
{
  "distance_km": 42.195,
  "time_window": { "from": "2026-04-01", "to": "2026-04-30" },
  "region": "Europe",
  "country": "IT",
  "surface": "road",
  "city_query": "Milano",
  "radius_km": 200,
  "home_lat": 45.46,
  "home_lon": 9.19
}
```

### Response JSON (array)
Ogni elemento:
```json
{
  "race_name": "Example Marathon",
  "race_url": "https://...",
  "date": "2026-04-12",
  "location": "City, CC",
  "country": "IT",
  "distance_km": 42.195,
  "course": { "surface": "road", "elevation_gain_m": 100, "certified": true },
  "logistics": { "nearest_airport": "MXP" },
  "sources": ["https://..."],
  "geo": [45.4, 9.2],
  "distance_from_home": 42
}
```

## Deploy su Render
1. Crea un nuovo repository con questi file
2. Su [render.com](https://render.com) → **New +** → **Web Service**
3. Build Command: `npm install` — Start Command: `npm start`
4. Ottieni l'URL pubblico, es: `https://cal-corse.onrender.com`
