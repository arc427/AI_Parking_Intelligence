#!/usr/bin/env python3
"""
pipeline.py — BTP Parking Violations Data Pipeline
====================================================
Ingests the raw 2.5L row Excel/CSV dataset, cleans it,
engineers features, and outputs a clean CSV + JSON summary
ready for the dashboard and ML engine.

Usage:
    python pipeline.py --input ../data/raw/violations.xlsx --output ../data/processed/
    python pipeline.py --input ../data/raw/violations.csv  --output ../data/processed/
"""

import argparse
import json
import logging
import os
import re
from pathlib import Path

import numpy as np
import pandas as pd

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger(__name__)

# ─── Config ───────────────────────────────────────────────────────────────────

# Bangalore bounding box (filter out GPS noise)
LAT_MIN, LAT_MAX = 12.70, 13.25
LNG_MIN, LNG_MAX = 77.35, 77.85

# Vehicle type normalisation map (handles typos / variants)
VEHICLE_NORM = {
    'CAR': 'CAR',
    'SCOOTER': 'TWO WHEELER',
    'MOTOR CYCLE': 'TWO WHEELER',
    'MOTORCYCLE': 'TWO WHEELER',
    'MOPED': 'TWO WHEELER',
    'PASSENGER AUTO': 'AUTO RICKSHAW',
    'GOODS AUTO': 'AUTO RICKSHAW',
    'LGV': 'LIGHT GOODS VEHICLE',
    'MAXI-CAB': 'MAXI-CAB',
    'TEMPO': 'TEMPO',
    'VAN': 'VAN',
    'JEEP': 'JEEP',
    'PRIVATE BUS': 'BUS',
    'HGV': 'HEAVY GOODS VEHICLE',
    'LORRY/GOODS VEHICLE': 'HEAVY GOODS VEHICLE',
    'BUS (BMTC/KSRTC)': 'BUS',
    'SCHOOL VEHICLE': 'BUS',
    'TOURIST BUS': 'BUS',
    'TANKER': 'TANKER',
    'FACTORY BUS': 'BUS',
    'OTHERS': 'OTHERS',
}

# Violation severity weights (for scoring)
VIOLATION_SEVERITY = {
    'BLOCKING INTERSECTION': 10,
    'DOUBLE PARKING': 9,
    'PARKING NEAR TRAFFIC LIGHT OR ZEBRA CROSS': 8,
    'PARKING IN A MAIN ROAD': 7,
    'PARKING NEAR ROAD CROSSING': 7,
    'NO PARKING': 6,
    'PARKING NEAR BUSTOP/SCHOOL/HOSPITAL ETC': 6,
    'PARKING ON FOOTPATH': 5,
    'WRONG PARKING': 4,
    'PARKING OPPOSITE TO ANOTHER PARKED VEHICLE': 4,
    'DEFECTIVE NUMBER PLATE': 3,
    'USING BLACK FILM/OTHER MATERIALS': 2,
    'REFUSE TO GO FOR HIRE': 2,
    'DEMANDING EXCESS FARE': 2,
    'PARKING OTHER THAN BUS STOP': 3,
}

# ─── Helpers ──────────────────────────────────────────────────────────────────

def parse_json_list(val: str) -> list:
    """Safely parse JSON array string like '["NO PARKING","WRONG PARKING"]'"""
    try:
        return json.loads(val) if pd.notna(val) else []
    except (json.JSONDecodeError, TypeError):
        return []


def compute_severity_score(violations: list) -> int:
    """Sum up severity weights for a list of violation strings."""
    return sum(VIOLATION_SEVERITY.get(v.upper().strip(), 3) for v in violations)


def extract_junction_code(name: str) -> str:
    """Extract BTPxxx code from junction name like 'BTP051 - Safina Plaza Junction'"""
    if pd.isna(name) or name == 'No Junction':
        return None
    m = re.match(r'^(BTP\d+)', str(name))
    return m.group(1) if m else None


def extract_junction_label(name: str) -> str:
    """Extract readable label from 'BTP051 - Safina Plaza Junction' → 'Safina Plaza Junction'"""
    if pd.isna(name) or name == 'No Junction':
        return 'No Junction'
    parts = str(name).split(' - ', 1)
    return parts[1].strip() if len(parts) > 1 else name


def parse_datetime_safe(s):
    try:
        return pd.to_datetime(s, utc=True)
    except Exception:
        return pd.NaT


# ─── Main pipeline ────────────────────────────────────────────────────────────

def run(input_path: str, output_dir: str):
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    # ── 1. Load ───────────────────────────────────────────────────────────────
    log.info(f'Loading {input_path} …')
    ext = Path(input_path).suffix.lower()
    if ext in ('.xlsx', '.xls'):
        df = pd.read_excel(input_path)
    elif ext == '.csv':
        df = pd.read_csv(input_path)
    else:
        raise ValueError(f'Unsupported file type: {ext}')
    log.info(f'Loaded {len(df):,} rows × {len(df.columns)} columns')

    # ── 2. Use corrected vehicle type where available ─────────────────────────
    df['vehicle_type_final'] = df['updated_vehicle_type'].fillna(df['vehicle_type'])

    # ── 3. Normalise vehicle type ─────────────────────────────────────────────
    df['vehicle_type_norm'] = df['vehicle_type_final'].str.upper().str.strip().map(
        lambda v: VEHICLE_NORM.get(v, 'OTHERS')
    )

    # ── 4. Parse violation_type JSON arrays ───────────────────────────────────
    df['violation_list']    = df['violation_type'].apply(parse_json_list)
    df['offence_code_list'] = df['offence_code'].apply(parse_json_list)
    df['primary_violation'] = df['violation_list'].apply(lambda x: x[0] if x else 'UNKNOWN')
    df['violation_count']   = df['violation_list'].apply(len)
    df['severity_score']    = df['violation_list'].apply(compute_severity_score)
    df['severity_label']    = pd.cut(
        df['severity_score'],
        bins=[0, 4, 8, 13, 999],
        labels=['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
        right=False
    ).astype(str)

    # ── 5. Parse datetimes ────────────────────────────────────────────────────
    df['created_dt']    = df['created_datetime'].apply(parse_datetime_safe)
    df['modified_dt']   = df['modified_datetime'].apply(parse_datetime_safe)
    df['validation_dt'] = df['validation_timestamp'].apply(parse_datetime_safe)

    # Time features
    df['hour']        = df['created_dt'].dt.hour
    df['dow']         = df['created_dt'].dt.dayofweek        # 0=Mon
    df['dow_name']    = df['created_dt'].dt.day_name()
    df['month']       = df['created_dt'].dt.month
    df['month_name']  = df['created_dt'].dt.month_name()
    df['date']        = df['created_dt'].dt.date.astype(str)
    df['week']        = df['created_dt'].dt.isocalendar().week.astype(int)
    df['is_weekend']  = df['dow'].isin([5, 6]).astype(int)
    df['is_night']    = df['hour'].apply(lambda h: 1 if h < 6 or h >= 22 else 0)

    # Validation turnaround time
    df['validation_lag_hours'] = (
        (df['validation_dt'] - df['created_dt']).dt.total_seconds() / 3600
    ).round(2)

    # ── 6. Junction fields ────────────────────────────────────────────────────
    df['junction_code']  = df['junction_name'].apply(extract_junction_code)
    df['junction_label'] = df['junction_name'].apply(extract_junction_label)
    df['at_junction']    = (df['junction_name'] != 'No Junction').astype(int)

    # ── 7. GPS filter (remove obvious outliers) ───────────────────────────────
    before = len(df)
    df = df[
        df['latitude'].between(LAT_MIN, LAT_MAX) &
        df['longitude'].between(LNG_MIN, LNG_MAX)
    ]
    log.info(f'GPS filter: dropped {before - len(df)} outlier rows')

    # ── 8. Hotspot frequency per police_station ───────────────────────────────
    station_freq = df.groupby('police_station').size().rename('station_alert_count')
    df = df.merge(station_freq.reset_index(), on='police_station', how='left')

    # ── 9. Select final columns ───────────────────────────────────────────────
    final_cols = [
        'id', 'latitude', 'longitude', 'location',
        'vehicle_number', 'vehicle_type', 'vehicle_type_final', 'vehicle_type_norm',
        'violation_type', 'violation_list', 'primary_violation', 'violation_count',
        'offence_code', 'offence_code_list',
        'severity_score', 'severity_label',
        'created_datetime', 'created_dt', 'date', 'hour', 'dow', 'dow_name',
        'month', 'month_name', 'week', 'is_weekend', 'is_night',
        'validation_status', 'validation_dt', 'validation_lag_hours',
        'police_station', 'center_code',
        'junction_name', 'junction_code', 'junction_label', 'at_junction',
        'data_sent_to_scita',
        'station_alert_count',
    ]
    df_out = df[[c for c in final_cols if c in df.columns]]

    # ── 10. Save outputs ──────────────────────────────────────────────────────
    clean_path = out / 'violations_clean.csv'
    df_out.to_csv(clean_path, index=False)
    log.info(f'Clean CSV → {clean_path} ({len(df_out):,} rows)')

    # ── 11. Summary JSON for dashboard ───────────────────────────────────────
    summary = {
        'total_violations': int(len(df_out)),
        'date_range': {
            'start': str(df_out['date'].min()),
            'end': str(df_out['date'].max()),
        },
        'by_vehicle_type': df_out['vehicle_type_norm'].value_counts().to_dict(),
        'by_primary_violation': df_out['primary_violation'].value_counts().head(15).to_dict(),
        'by_severity': df_out['severity_label'].value_counts().to_dict(),
        'by_validation_status': df_out['validation_status'].fillna('unknown').value_counts().to_dict(),
        'by_police_station': df_out['police_station'].value_counts().head(20).to_dict(),
        'by_hour': df_out['hour'].value_counts().sort_index().to_dict(),
        'by_dow': df_out['dow_name'].value_counts().to_dict(),
        'by_month': df_out['month_name'].value_counts().to_dict(),
        'top_junctions': df_out[df_out['at_junction'] == 1]['junction_label'].value_counts().head(15).to_dict(),
        'junction_vs_non_junction': {
            'at_junction': int(df_out['at_junction'].sum()),
            'no_junction': int((df_out['at_junction'] == 0).sum()),
        },
        'scita_sent': df_out['data_sent_to_scita'].value_counts().to_dict(),
    }

    summary_path = out / 'summary.json'
    with open(summary_path, 'w') as f:
        json.dump(summary, f, indent=2, default=str)
    log.info(f'Summary JSON → {summary_path}')

    # ── 12. Hotspot GeoJSON for map ───────────────────────────────────────────
    hotspot_df = (
        df_out.groupby('police_station')
        .agg(
            lat=('latitude', 'mean'),
            lng=('longitude', 'mean'),
            count=('id', 'count'),
            avg_severity=('severity_score', 'mean'),
            critical_count=('severity_label', lambda x: (x == 'CRITICAL').sum()),
        )
        .reset_index()
        .sort_values('count', ascending=False)
    )

    geojson = {
        'type': 'FeatureCollection',
        'features': [
            {
                'type': 'Feature',
                'geometry': {'type': 'Point', 'coordinates': [row.lng, row.lat]},
                'properties': {
                    'name': row.police_station,
                    'count': int(row['count']),
                    'avg_severity': round(float(row.avg_severity), 1),
                    'critical_count': int(row.critical_count),
                },
            }
            for _, row in hotspot_df.iterrows()
        ],
    }

    geo_path = out / 'hotspots.geojson'
    with open(geo_path, 'w') as f:
        json.dump(geojson, f, indent=2)
    log.info(f'Hotspot GeoJSON → {geo_path}')

    log.info('✅ Pipeline complete')
    return df_out, summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--input', required=True, help='Path to raw violations .xlsx or .csv')
    parser.add_argument('--output', default='../data/processed/', help='Output directory')
    args = parser.parse_args()
    run(args.input, args.output)
