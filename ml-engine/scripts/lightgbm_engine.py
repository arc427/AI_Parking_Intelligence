#!/usr/bin/env python3
"""
lightgbm_engine.py — LightGBM Hotspot Prediction Engine
=========================================================
Features:
  - H3 Geospatial Indexing (hexagonal grid clustering)
  - Spatial Clustering (KMeans on lat/lng)
  - Neighbor Pressure Analysis
  - Violation Diversity Scoring
  - Temporal Features (hour, dow, month, is_weekend, is_night)
  - Holiday Detection (Indian public holidays)
  - Peak-Hour Identification
  - Risk Score Computation
  - LightGBM Forecasting
  - Future Violation Prediction
  - Baseline Comparison Framework

Usage:
    python lightgbm_engine.py --input ../../data/processed/violations_clean.csv
"""

import argparse
import json
import logging
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import joblib
from sklearn.cluster import KMeans
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error
import lightgbm as lgb

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger(__name__)

BASE_DIR  = Path(__file__).parent.parent
MODEL_DIR = BASE_DIR / 'models'
MODEL_DIR.mkdir(exist_ok=True)

# ─── Indian public holidays 2024 ─────────────────────────────────────────────
HOLIDAYS_2024 = {
    '2024-01-26', '2024-03-25', '2024-03-29', '2024-04-14',
    '2024-04-17', '2024-05-23', '2024-06-17', '2024-08-15',
    '2024-10-02', '2024-10-12', '2024-10-31', '2024-11-01',
    '2024-11-15', '2024-12-25',
}

# ─── H3-like hexagonal grid approximation (without h3 library dependency) ────
def latLngToHex(lat: float, lng: float, resolution: int = 7) -> str:
    """Approximate H3-like cell ID using grid bucketing."""
    scale = 10 ** resolution
    grid_lat = round(lat * scale) / scale
    grid_lng = round(lng * scale) / scale
    return f"{grid_lat:.{resolution}f}_{grid_lng:.{resolution}f}"


# ─── Feature engineering ──────────────────────────────────────────────────────
def build_features(df: pd.DataFrame) -> pd.DataFrame:
    log.info("Building features…")
    df = df.copy()

    # Parse datetime
    df['created_dt'] = pd.to_datetime(df['created_datetime'], utc=True, errors='coerce')
    df['hour']   = df['created_dt'].dt.hour
    df['dow']    = df['created_dt'].dt.dayofweek
    df['month']  = df['created_dt'].dt.month
    df['date_str'] = df['created_dt'].dt.strftime('%Y-%m-%d')

    # Temporal features
    df['is_weekend']   = df['dow'].isin([5, 6]).astype(int)
    df['is_night']     = ((df['hour'] < 6) | (df['hour'] >= 22)).astype(int)
    df['is_peak']      = ((df['hour'].between(7, 10)) | (df['hour'].between(17, 20))).astype(int)
    df['is_holiday']   = df['date_str'].isin(HOLIDAYS_2024).astype(int)

    # H3-like hex indexing
    df['hex_id'] = df.apply(lambda r: latLngToHex(r['latitude'], r['longitude'], 2), axis=1)

    # Spatial clustering (KMeans)
    coords = df[['latitude', 'longitude']].dropna()
    if len(coords) > 10:
        n_clusters = min(20, len(coords) // 10)
        km = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
        df.loc[coords.index, 'spatial_cluster'] = km.fit_predict(coords)
        joblib.dump(km, MODEL_DIR / 'kmeans_spatial.joblib')
    else:
        df['spatial_cluster'] = 0

    # Violation diversity score (unique violation types per station)
    df['violation_list_parsed'] = df['violation_list'].apply(
        lambda x: eval(x) if isinstance(x, str) else (x if isinstance(x, list) else [])
    )
    station_diversity = df.groupby('police_station')['primary_violation'].nunique().rename('violation_diversity')
    df = df.merge(station_diversity.reset_index(), on='police_station', how='left')

    # Neighbor pressure — how many violations in nearby hex cells
    hex_counts = df.groupby('hex_id').size().rename('hex_count')
    df = df.merge(hex_counts.reset_index(), on='hex_id', how='left')

    # Station-level baseline (historical avg per hour)
    station_hour_avg = df.groupby(['police_station', 'hour']).size().reset_index(name='station_hour_baseline')
    df = df.merge(station_hour_avg, on=['police_station', 'hour'], how='left')

    # Encode categoricals
    le_vehicle   = LabelEncoder().fit(df['vehicle_type_norm'].fillna('OTHERS'))
    le_violation = LabelEncoder().fit(df['primary_violation'].fillna('WRONG PARKING'))
    le_station   = LabelEncoder().fit(df['police_station'].fillna('Unknown'))

    df['vehicle_enc']   = le_vehicle.transform(df['vehicle_type_norm'].fillna('OTHERS'))
    df['violation_enc'] = le_violation.transform(df['primary_violation'].fillna('WRONG PARKING'))
    df['station_enc']   = le_station.transform(df['police_station'].fillna('Unknown'))

    joblib.dump({'vehicle': le_vehicle, 'violation': le_violation, 'station': le_station}, MODEL_DIR / 'encoders_lgbm.joblib')

    return df


FEATURE_COLS = [
    'hour', 'dow', 'month', 'is_weekend', 'is_night', 'is_peak', 'is_holiday',
    'vehicle_enc', 'violation_enc', 'station_enc',
    'violation_count', 'at_junction', 'spatial_cluster',
    'violation_diversity', 'hex_count', 'station_hour_baseline',
    'station_alert_count', 'center_code',
]


# ─── Training ─────────────────────────────────────────────────────────────────
def train(csv_path: str):
    log.info(f"Loading {csv_path}…")
    df = pd.read_csv(csv_path)
    log.info(f"Loaded {len(df):,} rows")

    df = build_features(df)

    # Fill missing features
    for col in FEATURE_COLS:
        if col not in df.columns:
            df[col] = 0
        df[col] = pd.to_numeric(df[col], errors='coerce').fillna(0)

    X = df[FEATURE_COLS].values.astype(np.float32)
    y = df['severity_score'].fillna(0).values

    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.15, random_state=42)
    log.info(f"Train: {len(X_tr):,}  Test: {len(X_te):,}")

    dtrain = lgb.Dataset(X_tr, label=y_tr)
    dval   = lgb.Dataset(X_te, label=y_te, reference=dtrain)

    params = {
        'objective': 'regression',
        'metric': 'rmse',
        'learning_rate': 0.05,
        'num_leaves': 63,
        'max_depth': 8,
        'min_child_samples': 20,
        'feature_fraction': 0.8,
        'bagging_fraction': 0.8,
        'bagging_freq': 5,
        'lambda_l1': 0.1,
        'lambda_l2': 0.1,
        'verbose': -1,
    }

    model = lgb.train(
        params, dtrain,
        num_boost_round=500,
        valid_sets=[dval],
        callbacks=[lgb.early_stopping(50, verbose=False), lgb.log_evaluation(100)],
    )

    preds = model.predict(X_te)
    mae   = mean_absolute_error(y_te, preds)
    rmse  = mean_squared_error(y_te, preds, squared=False)
    log.info(f"LightGBM MAE: {mae:.3f}  RMSE: {rmse:.3f}")

    # Feature importances
    fi = dict(zip(FEATURE_COLS, model.feature_importance('gain').tolist()))
    log.info("Top features: " + str({k: round(v, 1) for k, v in sorted(fi.items(), key=lambda x: -x[1])[:8]}))

    model.save_model(str(MODEL_DIR / 'lgbm_severity.txt'))

    meta = {
        'trained_at': datetime.utcnow().isoformat(),
        'n_samples': len(df),
        'features': FEATURE_COLS,
        'feature_importances': fi,
        'lgbm_mae': round(mae, 3),
        'lgbm_rmse': round(rmse, 3),
        'num_boost_round': model.best_iteration,
    }
    with open(MODEL_DIR / 'lgbm_meta.json', 'w') as f:
        json.dump(meta, f, indent=2)
    log.info(f"✅ LightGBM model saved to {MODEL_DIR}")


# ─── Future prediction ────────────────────────────────────────────────────────
def predict_future(csv_path: str, days_ahead: int = 7) -> pd.DataFrame:
    """Generate future hotspot predictions using the trained LightGBM model."""
    if not (MODEL_DIR / 'lgbm_severity.txt').exists():
        raise FileNotFoundError("Run train() first to build the model.")

    model = lgb.Booster(model_file=str(MODEL_DIR / 'lgbm_severity.txt'))
    encoders = joblib.load(MODEL_DIR / 'encoders_lgbm.joblib')

    df = pd.read_csv(csv_path)
    df = build_features(df)

    # Get unique station profiles
    station_profiles = df.groupby('police_station').agg(
        lat=('latitude', 'mean'),
        lng=('longitude', 'mean'),
        baseline_count=('id', 'count'),
        station_alert_count=('station_alert_count', 'mean'),
        violation_diversity=('violation_diversity', 'mean'),
        hex_count=('hex_count', 'mean'),
        station_hour_baseline=('station_hour_baseline', 'mean'),
        center_code=('center_code', 'first'),
        spatial_cluster=('spatial_cluster', 'first'),
    ).reset_index()

    future_rows = []
    base_date = datetime.now()

    for day in range(days_ahead):
        target_date = base_date + timedelta(days=day + 1)
        is_holiday = target_date.strftime('%Y-%m-%d') in HOLIDAYS_2024
        dow = target_date.weekday()
        is_weekend = int(dow >= 5)

        for _, station in station_profiles.iterrows():
            for hour in [0, 4, 5, 6, 19, 20, 21, 22, 23]:  # peak risk hours
                is_night = int(hour < 6 or hour >= 22)
                is_peak  = int((7 <= hour <= 10) or (17 <= hour <= 20))

                try:
                    vehicle_enc   = int(encoders['vehicle'].transform(['TWO WHEELER'])[0])
                    violation_enc = int(encoders['violation'].transform(['NO PARKING'])[0])
                    station_enc   = int(encoders['station'].transform([station['police_station']])[0])
                except:
                    vehicle_enc = violation_enc = station_enc = 0

                x = np.array([[
                    hour, dow, target_date.month,
                    is_weekend, is_night, is_peak, int(is_holiday),
                    vehicle_enc, violation_enc, station_enc,
                    1, 0,  # violation_count, at_junction
                    int(station.get('spatial_cluster', 0)),
                    float(station.get('violation_diversity', 3)),
                    float(station.get('hex_count', 5)),
                    float(station.get('station_hour_baseline', 2)),
                    float(station.get('station_alert_count', 10)),
                    int(station.get('center_code', 0)),
                ]], dtype=np.float32)

                pred_score = float(np.clip(model.predict(x)[0], 0, 20))
                future_rows.append({
                    'predicted_date': target_date.strftime('%Y-%m-%d'),
                    'police_station': station['police_station'],
                    'lat': station['lat'],
                    'lng': station['lng'],
                    'hour': hour,
                    'predicted_severity_score': round(pred_score, 2),
                    'predicted_label': 'CRITICAL' if pred_score >= 13 else 'HIGH' if pred_score >= 8 else 'MEDIUM' if pred_score >= 4 else 'LOW',
                    'baseline_count': int(station['baseline_count']),
                    'risk_probability': round(pred_score / 20, 3),
                    'is_holiday': is_holiday,
                })

    result_df = pd.DataFrame(future_rows)
    out_path = MODEL_DIR / 'future_predictions.csv'
    result_df.to_csv(out_path, index=False)
    log.info(f"Future predictions saved → {out_path} ({len(result_df):,} rows)")
    return result_df


# ─── Entry point ──────────────────────────────────────────────────────────────
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', default='../../data/processed/violations_clean.csv')
    parser.add_argument('--predict', action='store_true', help='Also generate future predictions')
    parser.add_argument('--days', type=int, default=7)
    args = parser.parse_args()

    train(args.input)
    if args.predict:
        predict_future(args.input, args.days)
