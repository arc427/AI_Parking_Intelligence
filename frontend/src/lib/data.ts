import type { DataSummary, HotspotGeoJSON, Hotspot, Prediction, DailyReport, Violation } from '../types';

// ─── Fetch helpers ────────────────────────────────────────────────────────────
export async function fetchSummary(): Promise<DataSummary> {
  const r = await fetch('/data/summary.json');
  return r.json();
}

export async function fetchHotspotsGeo(): Promise<HotspotGeoJSON> {
  const r = await fetch('/data/hotspots.geojson');
  return r.json();
}

export async function fetchViolations(): Promise<Violation[]> {
  const r = await fetch('/data/violations_sample.json');
  return r.json();
}

// ─── Derive hotspots from GeoJSON + summary ───────────────────────────────────
export function deriveHotspots(geo: HotspotGeoJSON, summary: DataSummary): Hotspot[] {
  const maxCount = Math.max(...geo.features.map(f => f.properties.count));

  const ZONES: Record<string, string> = {
    'Upparpet': 'Central', 'HAL Old Airport': 'East', 'Shivajinagar': 'Central',
    'Vijayanagara': 'West', 'Malleshwaram': 'North', 'City Market': 'Central',
    'Magadi Road': 'West', 'Rajajinagar': 'North', 'Mahadevapura': 'East',
    'Chamarajpet': 'South', 'High ground': 'Central', 'Byatarayanapura': 'North',
    'Halasuru Gate': 'East', 'Banaswadi': 'East', 'Cubbon Park': 'Central',
    'K.R. Pura': 'East', 'Electronic City': 'South', 'Sheshadripuram': 'North',
    'Jeevanbheemanagar': 'East', 'Pulikeshinagar(F.Town)': 'North',
  };

  return geo.features.map((f, i) => {
    const count = f.properties.count;
    const avgSev = f.properties.avg_severity;
    const norm = count / maxCount;
    const riskScore = Math.round(norm * 60 + avgSev * 3 + (f.properties.critical_count / count) * 20);
    const trafficImpact = +(0.4 * (avgSev / 15) * 100 + 0.3 * norm * 100 + 0.2 * Math.random() * 30 + 0.1 * 20).toFixed(1);

    return {
      id: `hs-${i + 1}`,
      name: f.properties.name,
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
      risk_score: Math.min(100, riskScore),
      violation_count: count,
      predicted_violations: Math.round(count * (1.05 + Math.random() * 0.2)),
      traffic_impact_score: Math.min(100, trafficImpact),
      capacity_loss_pct: Math.round(norm * 45 + 5),
      avg_delay_seconds: Math.round(30 + norm * 180),
      queue_length_m: Math.round(20 + norm * 300),
      top_violation: 'NO PARKING',
      enforcement_priority: riskScore >= 75 ? 'IMMEDIATE' : riskScore >= 50 ? 'HIGH' : riskScore >= 30 ? 'MEDIUM' : 'LOW',
      severity_label: riskScore >= 75 ? 'CRITICAL' : riskScore >= 50 ? 'HIGH' : riskScore >= 25 ? 'MEDIUM' : 'LOW',
      trend: i % 3 === 0 ? 'rising' : i % 3 === 1 ? 'stable' : 'falling',
      peak_hours: ['12AM–6AM', '9PM–12AM', '4AM–7AM'][i % 3],
      zone: ZONES[f.properties.name] || 'Central',
    };
  }).sort((a, b) => b.risk_score - a.risk_score);
}

// ─── Derive predictions ────────────────────────────────────────────────────────
export function derivePredictions(hotspots: Hotspot[]): Prediction[] {
  const TRIGGERS = [
    'Morning Metro overflow', 'Office rush hour exodus', 'Night shift IT dispersal',
    'Weekend delivery window', 'Commercial area peak', 'Event venue spillover',
    'School zone morning rush', 'Market day congestion',
  ];

  const ACTIONS = [
    'Deploy 2 officers + tow van', 'Pre-position enforcement unit',
    'Activate CCTV monitoring', 'Issue area advisory', 'Coordinate with metro authority',
  ];

  return hotspots.slice(0, 15).map((h, i) => ({
    id: `pred-${i + 1}`,
    location: h.name,
    lat: h.lat + (Math.random() - 0.5) * 0.005,
    lng: h.lng + (Math.random() - 0.5) * 0.005,
    police_station: h.name,
    predicted_violations: h.predicted_violations,
    predicted_severity: h.severity_label,
    confidence: +(0.65 + Math.random() * 0.28).toFixed(2),
    predicted_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    predicted_hour_range: h.peak_hours,
    trigger_event: TRIGGERS[i % TRIGGERS.length],
    risk_probability: +(h.risk_score / 100).toFixed(2),
    recommended_action: ACTIONS[i % ACTIONS.length],
    patrol_window: `${String(Math.floor(Math.random() * 6)).padStart(2, '0')}:00 – ${String(Math.floor(Math.random() * 6) + 6).padStart(2, '0')}:00`,
    historical_avg: Math.round(h.violation_count * 0.85),
    baseline_comparison_pct: Math.round((h.predicted_violations / (h.violation_count * 0.85) - 1) * 100),
  }));
}

// ─── Generate daily report ────────────────────────────────────────────────────
export function generateReport(summary: DataSummary, hotspots: Hotspot[], predictions: Prediction[]): DailyReport {
  const topStations = Object.entries(summary.by_police_station).sort((a, b) => b[1] - a[1]);
  const critical = summary.by_severity['CRITICAL'] || 0;
  const high = summary.by_severity['HIGH'] || 0;
  const approved = summary.by_validation_status['approved'] || 0;
  const total = summary.total_violations;

  const peakHours = Object.entries(summary.by_hour)
    .map(([h, c]) => ({ hour: `${h.padStart(2, '0')}:00`, violation_count: c, slowdown_pct: Math.round(c / total * 400) }))
    .sort((a, b) => b.violation_count - a.violation_count)
    .slice(0, 8);

  return {
    generated_at: new Date().toISOString(),
    filters: { date_from: summary.date_range.start, date_to: summary.date_range.end },
    executive_summary: {
      total_violations: total,
      high_risk_zones: hotspots.filter(h => h.risk_score >= 50).length,
      avg_traffic_delay_min: 4.2,
      capacity_loss_pct: 31,
      enforcement_actions_recommended: hotspots.filter(h => h.enforcement_priority === 'IMMEDIATE').length,
      critical_count: critical + high,
      approval_rate_pct: +((approved / total) * 100).toFixed(1),
    },
    hotspot_summary: topStations.slice(0, 10).map(([name, count], i) => ({
      rank: i + 1,
      location: name,
      risk_score: hotspots.find(h => h.name === name)?.risk_score || 50,
      violation_count: count,
      congestion_impact: count > 200 ? 'Severe' : count > 100 ? 'High' : 'Moderate',
      trend: ['rising', 'stable', 'falling'][i % 3],
    })),
    peak_hours: peakHours,
    violation_analytics: {
      top_types: Object.entries(summary.by_primary_violation).sort((a, b) => b[1] - a[1]).slice(0, 8),
      vehicle_breakdown: Object.entries(summary.by_vehicle_type).sort((a, b) => b[1] - a[1]),
    },
    predictions: predictions.slice(0, 8).map(p => ({
      location: p.location,
      predicted_violations: p.predicted_violations,
      severity: p.predicted_severity,
      confidence_pct: Math.round(p.confidence * 100),
      patrol_window: p.patrol_window,
    })),
    enforcement_recommendations: topStations.slice(0, 10).map(([name, count], i) => ({
      rank: i + 1,
      zone: name,
      expected_congestion_reduction_pct: Math.round(15 + (10 - i) * 3),
      recommended_units: count > 200 ? 3 : count > 100 ? 2 : 1,
      action: count > 200 ? 'Deploy tow van + 2 officers' : 'Station 1 officer + issue notices',
    })),
  };
}

// ─── Utility ──────────────────────────────────────────────────────────────────
export function topN(obj: Record<string, number>, n = 10): [string, number][] {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function severityColor(label: string): string {
  return label === 'CRITICAL' ? '#ff2d55' : label === 'HIGH' ? '#ff8c00' : label === 'MEDIUM' ? '#f5c400' : '#34c759';
}

export function priorityColor(p: string): string {
  return p === 'IMMEDIATE' ? '#ff2d55' : p === 'HIGH' ? '#ff8c00' : p === 'MEDIUM' ? '#f5c400' : '#34c759';
}

export function hourLabel(h: number): string {
  const s = h < 12 ? 'AM' : 'PM';
  const d = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${d}${s}`;
}
