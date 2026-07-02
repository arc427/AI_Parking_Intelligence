/**
 * dataService.ts
 * Loads the processed violations CSV into memory and provides
 * fast query methods for the REST API.
 *
 * For the full 2.5L dataset, consider replacing with PostgreSQL
 * or DuckDB for sub-second aggregation queries.
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';

export interface ViolationRecord {
  id: string;
  latitude: number;
  longitude: number;
  location: string;
  vehicle_number: string;
  vehicle_type: string;
  vehicle_type_norm: string;
  violation_list: string[];
  primary_violation: string;
  violation_count: number;
  severity_score: number;
  severity_label: string;
  created_datetime: string;
  date: string;
  hour: number;
  dow: number;
  dow_name: string;
  month_name: string;
  is_weekend: number;
  is_night: number;
  validation_status: string;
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

class DataService {
  private records: ViolationRecord[] = [];
  private loaded = false;
  private summary: Record<string, unknown> = {};
  private hotspots: Record<string, unknown> = {};

  async load(csvPath: string, summaryPath: string, hotspotsPath: string) {
    if (this.loaded) return;

    // Load summary + hotspots JSON
    if (fs.existsSync(summaryPath)) {
      this.summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));
      console.log('[DataService] Summary JSON loaded');
    }
    if (fs.existsSync(hotspotsPath)) {
      this.hotspots = JSON.parse(fs.readFileSync(hotspotsPath, 'utf-8'));
      console.log('[DataService] Hotspots GeoJSON loaded');
    }

    // Stream-parse the CSV (memory efficient for 2.5L rows)
    if (!fs.existsSync(csvPath)) {
      console.warn(`[DataService] CSV not found at ${csvPath} — run data-pipeline/pipeline.py first`);
      return;
    }

    console.log(`[DataService] Loading CSV from ${csvPath} …`);
    const rl = readline.createInterface({ input: fs.createReadStream(csvPath) });
    let headers: string[] = [];
    let lineNum = 0;

    await new Promise<void>((resolve) => {
      rl.on('line', (line) => {
        lineNum++;
        if (lineNum === 1) { headers = line.split(','); return; }
        const vals = line.split(',');
        const row: Record<string, string> = {};
        headers.forEach((h, i) => { row[h.trim()] = (vals[i] || '').trim(); });

        try {
          this.records.push({
            id: row['id'] || '',
            latitude: parseFloat(row['latitude']) || 0,
            longitude: parseFloat(row['longitude']) || 0,
            location: row['location'] || '',
            vehicle_number: row['vehicle_number'] || '',
            vehicle_type: row['vehicle_type'] || '',
            vehicle_type_norm: row['vehicle_type_norm'] || '',
            violation_list: JSON.parse(row['violation_list'] || '[]'),
            primary_violation: row['primary_violation'] || '',
            violation_count: parseInt(row['violation_count']) || 1,
            severity_score: parseFloat(row['severity_score']) || 0,
            severity_label: row['severity_label'] || 'LOW',
            created_datetime: row['created_datetime'] || '',
            date: row['date'] || '',
            hour: parseInt(row['hour']) || 0,
            dow: parseInt(row['dow']) || 0,
            dow_name: row['dow_name'] || '',
            month_name: row['month_name'] || '',
            is_weekend: parseInt(row['is_weekend']) || 0,
            is_night: parseInt(row['is_night']) || 0,
            validation_status: row['validation_status'] || 'unknown',
            validation_lag_hours: row['validation_lag_hours'] ? parseFloat(row['validation_lag_hours']) : null,
            police_station: row['police_station'] || '',
            center_code: parseInt(row['center_code']) || 0,
            junction_name: row['junction_name'] || '',
            junction_label: row['junction_label'] || '',
            junction_code: row['junction_code'] || null,
            at_junction: parseInt(row['at_junction']) || 0,
            data_sent_to_scita: row['data_sent_to_scita'] === 'True',
            station_alert_count: parseInt(row['station_alert_count']) || 0,
          });
        } catch (_) { /* skip malformed rows */ }
      });
      rl.on('close', () => resolve());
    });

    this.loaded = true;
    console.log(`[DataService] Loaded ${this.records.length.toLocaleString()} records ✅`);
  }

  getAll(opts: { limit?: number; offset?: number; severity?: string; station?: string; hour?: number } = {}) {
    let r = this.records;
    if (opts.severity) r = r.filter(x => x.severity_label === opts.severity);
    if (opts.station)  r = r.filter(x => x.police_station === opts.station);
    if (opts.hour !== undefined) r = r.filter(x => x.hour === opts.hour);
    const total = r.length;
    const offset = opts.offset || 0;
    const limit  = opts.limit  || 50;
    return { total, data: r.slice(offset, offset + limit) };
  }

  getSummary() { return this.summary; }
  getHotspots() { return this.hotspots; }

  getStationRanking() {
    const counts: Record<string, { count: number; critical: number; avg_severity: number; scores: number[] }> = {};
    this.records.forEach(r => {
      if (!counts[r.police_station]) counts[r.police_station] = { count: 0, critical: 0, avg_severity: 0, scores: [] };
      counts[r.police_station].count++;
      if (r.severity_label === 'CRITICAL') counts[r.police_station].critical++;
      counts[r.police_station].scores.push(r.severity_score);
    });
    return Object.entries(counts)
      .map(([name, v]) => ({
        police_station: name,
        count: v.count,
        critical_count: v.critical,
        avg_severity: parseFloat((v.scores.reduce((a, b) => a + b, 0) / v.scores.length).toFixed(2)),
      }))
      .sort((a, b) => b.count - a.count);
  }

  getHourlyBreakdown() {
    const hours: Record<number, number> = {};
    this.records.forEach(r => { hours[r.hour] = (hours[r.hour] || 0) + 1; });
    return Array.from({ length: 24 }, (_, h) => ({ hour: h, count: hours[h] || 0 }));
  }

  getVehicleBreakdown() {
    const v: Record<string, number> = {};
    this.records.forEach(r => { v[r.vehicle_type_norm] = (v[r.vehicle_type_norm] || 0) + 1; });
    return Object.entries(v).sort((a, b) => b[1] - a[1]);
  }

  getValidationStats() {
    const s: Record<string, number> = {};
    this.records.forEach(r => { const k = r.validation_status || 'unknown'; s[k] = (s[k] || 0) + 1; });
    const lags = this.records.filter(r => r.validation_lag_hours !== null).map(r => r.validation_lag_hours as number);
    return { by_status: s, avg_lag_hours: lags.length ? (lags.reduce((a,b) => a+b,0)/lags.length).toFixed(1) : null };
  }
}

export const dataService = new DataService();
