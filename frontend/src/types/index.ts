// ─── Core violation types ─────────────────────────────────────────────────────
export type SeverityLabel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type ValidationStatus = 'approved' | 'rejected' | 'processing' | 'unknown';
export type VehicleTypeNorm = 'TWO WHEELER' | 'CAR' | 'AUTO RICKSHAW' | 'MAXI-CAB' | 'LIGHT GOODS VEHICLE' | 'BUS' | 'VAN' | 'HEAVY GOODS VEHICLE' | 'TEMPO' | 'TANKER' | 'JEEP' | 'OTHERS';

export interface Violation {
  id: string;
  latitude: number;
  longitude: number;
  location: string;
  vehicle_number: string;
  vehicle_type: string;
  vehicle_type_norm: VehicleTypeNorm;
  violation_list: string[];
  primary_violation: string;
  violation_count: number;
  offence_code_list: number[];
  severity_score: number;
  severity_label: SeverityLabel;
  created_datetime: string;
  date: string;
  hour: number;
  dow: number;
  dow_name: string;
  month_name: string;
  is_weekend: number;
  is_night: number;
  validation_status: ValidationStatus;
  validation_lag_hours: number | null;
  police_station: string;
  center_code: number;
  junction_name: string;
  junction_label: string;
  junction_code: string | null;
  at_junction: number;
  data_sent_to_scita: boolean;
  station_alert_count: number;
}

// ─── Hotspot types ────────────────────────────────────────────────────────────
export interface Hotspot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  risk_score: number;
  violation_count: number;
  predicted_violations: number;
  traffic_impact_score: number;
  capacity_loss_pct: number;
  avg_delay_seconds: number;
  queue_length_m: number;
  top_violation: string;
  enforcement_priority: 'IMMEDIATE' | 'HIGH' | 'MEDIUM' | 'LOW';
  severity_label: SeverityLabel;
  trend: 'rising' | 'falling' | 'stable';
  peak_hours: string;
  zone: string;
  patrol_route?: PatrolStop[];
}

export interface PatrolStop {
  order: number;
  name: string;
  lat: number;
  lng: number;
  eta_minutes: number;
}

// ─── Prediction types ─────────────────────────────────────────────────────────
export interface Prediction {
  id: string;
  location: string;
  lat: number;
  lng: number;
  police_station: string;
  predicted_violations: number;
  predicted_severity: SeverityLabel;
  confidence: number;
  predicted_date: string;
  predicted_hour_range: string;
  trigger_event: string;
  risk_probability: number;
  recommended_action: string;
  patrol_window: string;
  historical_avg: number;
  baseline_comparison_pct: number;
}

// ─── Report types ─────────────────────────────────────────────────────────────
export interface ReportFilters {
  date_from: string;
  date_to: string;
  area?: string;
  zone?: string;
  time_range?: string;
}

export interface DailyReport {
  generated_at: string;
  filters: ReportFilters;
  executive_summary: {
    total_violations: number;
    high_risk_zones: number;
    avg_traffic_delay_min: number;
    capacity_loss_pct: number;
    enforcement_actions_recommended: number;
    critical_count: number;
    approval_rate_pct: number;
  };
  hotspot_summary: HotspotSummaryItem[];
  peak_hours: PeakHourItem[];
  violation_analytics: {
    top_types: [string, number][];
    vehicle_breakdown: [string, number][];
  };
  predictions: PredictionSummaryItem[];
  enforcement_recommendations: EnforcementRec[];
}

export interface HotspotSummaryItem {
  rank: number;
  location: string;
  risk_score: number;
  violation_count: number;
  congestion_impact: string;
  trend: string;
}

export interface PeakHourItem {
  hour: string;
  violation_count: number;
  slowdown_pct: number;
}

export interface PredictionSummaryItem {
  location: string;
  predicted_violations: number;
  severity: SeverityLabel;
  confidence_pct: number;
  patrol_window: string;
}

export interface EnforcementRec {
  rank: number;
  zone: string;
  expected_congestion_reduction_pct: number;
  recommended_units: number;
  action: string;
}

// ─── Summary / GeoJSON ────────────────────────────────────────────────────────
export interface DataSummary {
  total_violations: number;
  date_range: { start: string; end: string };
  by_vehicle_type: Record<string, number>;
  by_primary_violation: Record<string, number>;
  by_severity: Record<string, number>;
  by_validation_status: Record<string, number>;
  by_police_station: Record<string, number>;
  by_hour: Record<string, number>;
  by_dow: Record<string, number>;
  by_month: Record<string, number>;
  top_junctions: Record<string, number>;
  junction_vs_non_junction: { at_junction: number; no_junction: number };
  scita_sent: Record<string, number>;
}

export interface HotspotFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: { name: string; count: number; avg_severity: number; critical_count: number };
}

export interface HotspotGeoJSON {
  type: 'FeatureCollection';
  features: HotspotFeature[];
}

// ─── Nav ──────────────────────────────────────────────────────────────────────
export interface NavItem {
  label: string;
  href: string;
  icon: string;
  badge?: number;
}
