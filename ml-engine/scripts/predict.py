#!/usr/bin/env python3
"""
predict.py — BTP Severity Inference API (Real Schema)
======================================================
FastAPI service that predicts severity_score and severity_label
from the real BTP violation schema fields.

Run:
    uvicorn predict:app --host 0.0.0.0 --port 5001 --reload
"""

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Optional

import numpy as np
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

log = logging.getLogger(__name__)
BASE_DIR  = Path(__file__).parent.parent
MODEL_DIR = BASE_DIR / 'models'

# ─── Model registry ───────────────────────────────────────────────────────────
class Registry:
    xgb = None; cb = None; enc = None; meta = {}; loaded = False

    def load(self):
        try:
            self.xgb  = joblib.load(MODEL_DIR / 'xgb_regressor.joblib')
            self.cb   = joblib.load(MODEL_DIR / 'catboost_classifier.joblib')
            self.enc  = joblib.load(MODEL_DIR / 'encoders.joblib')
            mp = MODEL_DIR / 'model_meta.json'
            if mp.exists():
                with open(mp) as f: self.meta = json.load(f)
            self.loaded = True
            log.info('✅ BTP models loaded')
        except FileNotFoundError:
            log.warning('⚠️  Models not found — run train.py first. Using heuristic fallback.')

registry = Registry()

app = FastAPI(title='BTP ParkSight ML Engine', version='2.0.0')
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_methods=['*'], allow_headers=['*'])

@app.on_event('startup')
def startup(): registry.load()

# ─── Schema ───────────────────────────────────────────────────────────────────

VIOLATION_SEVERITY = {
    'DOUBLE PARKING': 9, 'PARKING NEAR TRAFFIC LIGHT OR ZEBRA CROSS': 8,
    'PARKING IN A MAIN ROAD': 7, 'PARKING NEAR ROAD CROSSING': 7,
    'NO PARKING': 6, 'PARKING NEAR BUSTOP/SCHOOL/HOSPITAL ETC': 6,
    'PARKING ON FOOTPATH': 5, 'WRONG PARKING': 4,
    'PARKING OPPOSITE TO ANOTHER PARKED VEHICLE': 4,
    'DEFECTIVE NUMBER PLATE': 3, 'USING BLACK FILM/OTHER MATERIALS': 2,
}

class PredictRequest(BaseModel):
    hour: int = Field(..., ge=0, le=23)
    day_of_week: int = Field(..., ge=0, le=6)
    vehicle_type_norm: str
    primary_violation: str
    violation_count: int = Field(1, ge=1)
    at_junction: int = Field(0, ge=0, le=1)
    station_alert_count: int = Field(7)
    center_code: int = Field(0)
    police_station: Optional[str] = None

class PredictResponse(BaseModel):
    severity_score: float
    severity_label: str
    confidence: float
    model_used: str
    inferred_at: str
    explanation: List[str]

def heuristic(req: PredictRequest) -> float:
    base = VIOLATION_SEVERITY.get(req.primary_violation.upper(), 4)
    score = base * req.violation_count * 1.5
    if req.at_junction: score *= 1.4
    if req.hour < 6 or req.hour >= 22: score *= 1.1
    if req.day_of_week >= 5: score *= 0.9
    score += req.station_alert_count * 0.2
    return float(np.clip(score, 0, 20))

def label(score: float) -> str:
    if score >= 13: return 'CRITICAL'
    if score >= 8:  return 'HIGH'
    if score >= 4:  return 'MEDIUM'
    return 'LOW'

def vectorize(req: PredictRequest) -> np.ndarray:
    enc = registry.enc
    def safe_encode(le, val, fallback=0):
        try: return int(le.transform([val])[0])
        except: return fallback

    is_wknd = int(req.day_of_week >= 5)
    is_night = int(req.hour < 6 or req.hour >= 22)
    ve = safe_encode(enc['vehicle'],   req.vehicle_type_norm)
    vio = safe_encode(enc['violation'], req.primary_violation)
    st  = safe_encode(enc['station'],   req.police_station or '')
    return np.array([[
        req.hour, req.day_of_week, is_wknd, is_night,
        ve, vio, st,
        req.violation_count, req.at_junction,
        req.station_alert_count, req.center_code,
    ]], dtype=np.float32)

def explain(req: PredictRequest, score: float) -> List[str]:
    out = []
    if req.at_junction:
        out.append(f'At a BTP-coded junction — significantly elevates risk')
    if req.violation_count > 1:
        out.append(f'{req.violation_count} simultaneous offences compound the score')
    if req.hour < 6 or req.hour >= 22:
        out.append('Off-hours violation — enforcement response typically slower')
    base = VIOLATION_SEVERITY.get(req.primary_violation.upper(), 4)
    out.append(f'Primary offence "{req.primary_violation}" has base weight {base}/10')
    if req.station_alert_count > 10:
        out.append(f'High-frequency zone ({req.station_alert_count} historical alerts at this station)')
    return out

@app.get('/health')
def health():
    return {'status': 'ok', 'models_loaded': registry.loaded, 'meta': registry.meta}

@app.post('/predict', response_model=PredictResponse)
def predict(req: PredictRequest):
    if registry.loaded:
        X = vectorize(req)
        score = float(np.clip(registry.xgb.predict(X)[0], 0, 20))
        lbl = str(registry.cb.predict(X)[0])
        conf = 0.88
        model_used = 'xgb+catboost (trained on real BTP data)'
    else:
        score = heuristic(req)
        lbl = label(score)
        conf = 0.65
        model_used = 'heuristic-fallback (run train.py)'

    return PredictResponse(
        severity_score=round(score, 2),
        severity_label=lbl,
        confidence=conf,
        model_used=model_used,
        inferred_at=datetime.utcnow().isoformat(),
        explanation=explain(req, score),
    )

@app.post('/predict/batch')
def predict_batch(reqs: List[PredictRequest]):
    if len(reqs) > 200:
        raise HTTPException(400, 'Max batch size 200')
    return [predict(r) for r in reqs]

if __name__ == '__main__':
    import uvicorn
    uvicorn.run('predict:app', host='0.0.0.0', port=5001, reload=True)
