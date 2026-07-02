#!/usr/bin/env python3
"""
train.py — BTP Violation Severity Model (Real Schema)
======================================================
Trains XGBoost + CatBoost on the actual processed violations dataset.

Features (all derived from real columns):
  - hour, dow, is_weekend, is_night
  - vehicle_type_norm (encoded)
  - primary_violation (encoded)
  - violation_count (number of simultaneous offences)
  - at_junction (binary)
  - station_alert_count (historical hotspot frequency)
  - center_code

Target: severity_score (regression) + severity_label (classification)

Usage:
    python train.py --input ../../data/processed/violations_clean.csv
"""

import argparse
import ast
import json
import logging
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
import joblib
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import mean_absolute_error, mean_squared_error, classification_report
import xgboost as xgb
import catboost as cb

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger(__name__)

BASE_DIR  = Path(__file__).parent.parent
MODEL_DIR = BASE_DIR / 'models'
MODEL_DIR.mkdir(exist_ok=True)


def load_data(csv_path: str) -> pd.DataFrame:
    log.info(f'Loading {csv_path} …')
    df = pd.read_csv(csv_path)
    log.info(f'Loaded {len(df):,} rows')

    # Parse list columns
    for col in ['violation_list', 'offence_code_list']:
        if col in df.columns:
            df[col] = df[col].apply(lambda x: ast.literal_eval(x) if pd.notna(x) else [])

    return df


def build_features(df: pd.DataFrame):
    # Encode categoricals
    le_vehicle   = LabelEncoder()
    le_violation = LabelEncoder()
    le_station   = LabelEncoder()

    df = df.copy()
    df['vehicle_type_norm'] = df['vehicle_type_norm'].fillna('OTHERS')
    df['primary_violation'] = df['primary_violation'].fillna('WRONG PARKING')
    df['police_station']    = df['police_station'].fillna('Unknown')

    df['vehicle_enc']   = le_vehicle.fit_transform(df['vehicle_type_norm'])
    df['violation_enc'] = le_violation.fit_transform(df['primary_violation'])
    df['station_enc']   = le_station.fit_transform(df['police_station'])

    feature_cols = [
        'hour', 'dow', 'is_weekend', 'is_night',
        'vehicle_enc', 'violation_enc', 'station_enc',
        'violation_count', 'at_junction',
        'station_alert_count', 'center_code',
    ]

    # Fill any missing numerics
    for c in feature_cols:
        if c not in df.columns:
            df[c] = 0
        df[c] = pd.to_numeric(df[c], errors='coerce').fillna(0)

    X     = df[feature_cols].values.astype(np.float32)
    y_reg = df['severity_score'].fillna(0).values
    y_clf = df['severity_label'].fillna('LOW').values

    encoders = {
        'vehicle':   le_vehicle,
        'violation': le_violation,
        'station':   le_station,
        'features':  feature_cols,
    }
    return X, y_reg, y_clf, encoders


def train(csv_path: str):
    df = load_data(csv_path)
    X, y_reg, y_clf, encoders = build_features(df)

    X_tr, X_te, yr_tr, yr_te, yc_tr, yc_te = train_test_split(
        X, y_reg, y_clf, test_size=0.15, random_state=42
    )
    log.info(f'Train: {len(X_tr):,}  Test: {len(X_te):,}')

    # XGBoost regression
    log.info('Training XGBoost regressor …')
    xgb_model = xgb.XGBRegressor(
        n_estimators=500, max_depth=6, learning_rate=0.05,
        subsample=0.8, colsample_bytree=0.8, random_state=42, n_jobs=-1, verbosity=0,
    )
    xgb_model.fit(X_tr, yr_tr, eval_set=[(X_te, yr_te)], verbose=False)
    preds = xgb_model.predict(X_te)
    log.info(f'XGBoost MAE: {mean_absolute_error(yr_te, preds):.2f}  RMSE: {mean_squared_error(yr_te, preds, squared=False):.2f}')

    # CatBoost classifier
    log.info('Training CatBoost classifier …')
    cb_model = cb.CatBoostClassifier(
        iterations=300, depth=6, learning_rate=0.08,
        loss_function='MultiClass', random_seed=42, verbose=0,
    )
    cb_model.fit(X_tr, yc_tr)
    cb_preds = cb_model.predict(X_te)
    log.info('\n' + classification_report(yc_te, cb_preds))

    # Feature importance
    fi = dict(zip(encoders['features'], xgb_model.feature_importances_.tolist()))
    log.info('Feature importances: ' + str({k: round(v, 3) for k, v in sorted(fi.items(), key=lambda x: -x[1])}))

    # Save
    joblib.dump(xgb_model, MODEL_DIR / 'xgb_regressor.joblib')
    joblib.dump(cb_model,  MODEL_DIR / 'catboost_classifier.joblib')
    joblib.dump(encoders,  MODEL_DIR / 'encoders.joblib')

    meta = {
        'trained_at': datetime.utcnow().isoformat(),
        'n_samples': len(df),
        'features': encoders['features'],
        'feature_importances': fi,
        'xgb_mae': round(float(mean_absolute_error(yr_te, preds)), 3),
        'xgb_rmse': round(float(mean_squared_error(yr_te, preds, squared=False)), 3),
        'classes': cb_model.classes_.tolist(),
    }
    with open(MODEL_DIR / 'model_meta.json', 'w') as f:
        json.dump(meta, f, indent=2)

    log.info(f'✅ Models saved to {MODEL_DIR}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', default='../../data/processed/violations_clean.csv')
    args = parser.parse_args()
    train(args.input)
