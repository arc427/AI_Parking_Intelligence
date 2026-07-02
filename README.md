# 🛰️ BTP ParkSight v3 — Smart City Parking Intelligence Platform

Full-stack AI platform built on **2.5 lakh real BTP parking violation records** with:
- Multi-page navigation (Dashboard, Live Map, Hotspots, Predictions, Reports, Settings)
- Google Maps live integration with heatmap + traffic + prediction layers
- LightGBM-based hotspot forecasting engine
- Traffic Impact Intelligence (capacity loss, delay, queue estimation)
- PDF report generation and download

---

## Quick Start (Minimum)

```bash
cd frontend
npm install
npm run dev
```
Open → **http://localhost:3000**

The app runs fully standalone using the bundled processed data.

---

## Full Setup

### Step 1 — Data Pipeline (run once on your full 2.5L dataset)

```bash
cd data-pipeline
pip install -r requirements.txt

python pipeline.py \
  --input "C:\path\to\realdataset.csv" \
  --output ..\data\processed\

# Copy outputs to frontend
copy ..\data\processed\summary.json ..\frontend\public\data\
copy ..\data\processed\hotspots.geojson ..\frontend\public\data\
```

Generate violations sample JSON:
```bash
python -c "
import pandas as pd, json, ast
df = pd.read_csv('../data/processed/violations_clean.csv', nrows=500)
df['violation_list'] = df['violation_list'].apply(lambda x: ast.literal_eval(x) if pd.notna(x) else [])
df['offence_code_list'] = df['offence_code_list'].apply(lambda x: ast.literal_eval(x) if pd.notna(x) else [])
json.dump(df.to_dict(orient='records'), open('../frontend/public/data/violations_sample.json','w'), default=str)
"
```

### Step 2 — Frontend

```bash
cd frontend
npm install
npm run dev
```

**Optional: Google Maps** — create `frontend/.env.local`:
```
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_api_key_here
```

### Step 3 — ML Engine (optional)

```bash
cd ml-engine
pip install -r requirements.txt

# Train XGBoost + CatBoost
python scripts/train.py --input ../data/processed/violations_clean.csv

# Train LightGBM with H3 spatial features + future predictions
python scripts/lightgbm_engine.py --input ../data/processed/violations_clean.csv --predict

# Start inference API
uvicorn scripts.predict:app --host 0.0.0.0 --port 5001 --reload
```

### Step 4 — Backend API (optional)

```bash
cd backend
npm install
npm run dev
```

---

## Pages & Navigation

| Page | Route | Description |
|---|---|---|
| Dashboard | `/dashboard` | KPIs, quick actions, top hotspots, violation breakdown |
| Live Command Center | `/live-command-center` | Google Maps / Canvas map with heat, traffic, prediction layers |
| Hotspot Analytics | `/hotspots` | Risk-ranked grid, filter by severity, sort by metrics |
| Hotspot Detail | `/hotspots/:id` | Traffic impact, enforcement recs, nearby zones |
| Predictions | `/predictions` | LightGBM next-day forecasts, confidence scores |
| Prediction Detail | `/predictions/:id` | Full forecast breakdown, recommended action |
| Reports | `/reports` | Report type selector, recent reports |
| Report Generator | `/reports/generate` | Date/area filters, live preview, PDF download |
| Settings | `/settings` | Google Maps API key, ML URL, report config |

---

## Traffic Impact Formula

```
TrafficImpactScore = 0.4 × Delay + 0.3 × CapacityLoss + 0.2 × QueueLength + 0.1 × SafetyRisk
```

---

## ML Features (LightGBM Engine)

- H3-like hex geospatial indexing
- KMeans spatial clustering (20 zones)
- Neighbor pressure (hex cell violation density)
- Violation diversity scoring per station
- Temporal: hour, DOW, month, is_weekend, is_night, is_peak
- Indian public holiday detection
- Baseline comparison framework

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 18, TypeScript, Canvas 2D |
| Navigation | Next.js App Router, dynamic routes |
| PDF Export | jsPDF |
| ML Engine | LightGBM + XGBoost + CatBoost + FastAPI |
| Maps | Google Maps JS API (optional) / Canvas fallback |
| ETL | Python, pandas, openpyxl |
