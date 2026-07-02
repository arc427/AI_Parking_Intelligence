'use client';
import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, generateReport, topN } from '../../../lib/data';
import type { DailyReport, DataSummary } from '../../../types';
import { useAppContext } from '../../../context/AppContext';

const STATIONS = [
  'All Areas', 'Upparpet', 'HAL Old Airport', 'Shivajinagar', 'Vijayanagara',
  'Malleshwaram', 'City Market', 'Magadi Road', 'Rajajinagar', 'Mahadevapura',
];

export default function ReportGeneratorPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { filters, setFilters } = useAppContext();
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [report, setReport] = useState<DailyReport | null>(null);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [localFilters, setLocalFilters] = useState({
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    area: filters.area,
    type: searchParams?.get('type') || 'daily',
  });
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      setSummary(s);
    });
  }, []);

  const handleGenerate = async () => {
    if (!summary) return;
    setGenerating(true);
    setFilters({ area: localFilters.area, dateFrom: localFilters.dateFrom, dateTo: localFilters.dateTo });
    await new Promise(r => setTimeout(r, 800));
    const geo = await fetch('/data/hotspots.geojson').then(r => r.json());
    const hs = deriveHotspots(geo, summary);
    const preds = derivePredictions(hs);
    setReport(generateReport(summary, hs, preds));
    setGenerating(false);
  };

  const handleExportPDF = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const W = 210, margin = 18;

      // Header
      doc.setFillColor(6, 12, 24);
      doc.rect(0, 0, W, 40, 'F');
      doc.setTextColor(0, 212, 255);
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('BTP PARKSIGHT AI', margin, 16);
      doc.setFontSize(10);
      doc.setTextColor(124, 165, 201);
      doc.text('Daily Intelligence Report — Bengaluru Traffic Police', margin, 23);
      doc.setFontSize(8);
      doc.setTextColor(63, 95, 133);
      doc.text(`Generated: ${new Date(report.generated_at).toLocaleString('en-IN')}  |  Period: ${localFilters.dateFrom} to ${localFilters.dateTo}  |  Area: ${localFilters.area}`, margin, 30);
      doc.text(`Dataset: 2.5 Lakh BTP Parking Violation Records`, margin, 36);

      let y = 50;
      const section = (title: string) => {
        if (y > 260) { doc.addPage(); y = 20; }
        doc.setFillColor(15, 31, 58);
        doc.rect(margin, y - 5, W - margin * 2, 10, 'F');
        doc.setTextColor(0, 212, 255);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text(title, margin + 3, y + 1);
        y += 10;
      };
      const row = (label: string, value: string, color?: [number, number, number]) => {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(124, 165, 201);
        doc.text(label, margin + 3, y);
        doc.setTextColor(...(color || [232, 244, 253] as [number,number,number]));
        doc.setFont('helvetica', 'bold');
        doc.text(String(value), W - margin - 3, y, { align: 'right' });
        y += 7;
      };

      // Executive Summary
      section('EXECUTIVE SUMMARY');
      const es = report.executive_summary;
      row('Total Violations', es.total_violations.toLocaleString('en-IN'), [0,212,255]);
      row('High Risk Zones', String(es.high_risk_zones), [255,140,0]);
      row('Critical + High Count', es.critical_count.toLocaleString('en-IN'), [255,45,85]);
      row('Avg Traffic Delay', `${es.avg_traffic_delay_min} min`, [245,196,0]);
      row('Road Capacity Loss', `${es.capacity_loss_pct}%`, [255,45,85]);
      row('Enforcement Actions Recommended', String(es.enforcement_actions_recommended), [255,140,0]);
      row('Validation Approval Rate', `${es.approval_rate_pct}%`, [52,199,89]);
      y += 4;

      // Hotspot Summary
      section('TOP HOTSPOTS BY RISK');
      report.hotspot_summary.slice(0, 8).forEach(h => {
        row(`#${h.rank} ${h.location}`, `Risk: ${h.risk_score}  |  ${h.violation_count} violations  |  ${h.congestion_impact}`);
      });
      y += 4;

      // Peak Hours
      section('PEAK VIOLATION HOURS');
      report.peak_hours.slice(0, 6).forEach(p => {
        row(p.hour, `${p.violation_count} violations  |  ${p.slowdown_pct}% slowdown`);
      });
      y += 4;

      // Violation Analytics
      section('TOP VIOLATION TYPES');
      report.violation_analytics.top_types.slice(0, 6).forEach(([type, count]) => {
        row(type, count.toLocaleString('en-IN'));
      });
      y += 4;

      section('VEHICLE CATEGORY BREAKDOWN');
      report.violation_analytics.vehicle_breakdown.slice(0, 6).forEach(([type, count]) => {
        row(type, count.toLocaleString('en-IN'));
      });
      y += 4;

      // Predictions
      section('AI PREDICTIONS — NEXT 24 HOURS');
      report.predictions.slice(0, 6).forEach(p => {
        row(p.location, `${p.predicted_violations} violations  |  ${p.severity}  |  Conf: ${p.confidence_pct}%`);
      });
      y += 4;

      // Enforcement Recommendations
      section('ENFORCEMENT RECOMMENDATIONS');
      report.enforcement_recommendations.slice(0, 8).forEach(r => {
        row(`#${r.rank} ${r.zone}`, `${r.recommended_units} unit(s)  |  -${r.expected_congestion_reduction_pct}% congestion`);
      });

      // Footer
      doc.setFillColor(6, 12, 24);
      doc.rect(0, 285, W, 15, 'F');
      doc.setFontSize(7);
      doc.setTextColor(63, 95, 133);
      doc.text('BTP ParkSight AI — Confidential Intelligence Report — Bengaluru Traffic Police', margin, 292);
      doc.text(`Page 1 of ${doc.getNumberOfPages()}`, W - margin, 292, { align: 'right' });

      doc.save(`BTP_ParkSight_Report_${localFilters.dateFrom}_${localFilters.area.replace(/\s/g,'_')}.pdf`);
    } catch (e) {
      console.error('PDF export failed:', e);
    }
    setExporting(false);
  };

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => router.push('/reports')}>← Reports</button>
        <span style={{ color: 'var(--text-muted)' }}>/</span>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Generate Report</span>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '16px', marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>📋 Report Configuration</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>REPORT TYPE</div>
            <select className="input" value={localFilters.type} onChange={e => setLocalFilters(p => ({ ...p, type: e.target.value }))}>
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Report</option>
              <option value="area">Area Report</option>
              <option value="forecast">Forecast Report</option>
            </select>
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>DATE FROM</div>
            <input type="date" className="input" value={localFilters.dateFrom} onChange={e => setLocalFilters(p => ({ ...p, dateFrom: e.target.value }))} />
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>DATE TO</div>
            <input type="date" className="input" value={localFilters.dateTo} onChange={e => setLocalFilters(p => ({ ...p, dateTo: e.target.value }))} />
          </div>
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 5 }}>AREA / STATION</div>
            <select className="input" value={localFilters.area} onChange={e => setLocalFilters(p => ({ ...p, area: e.target.value }))}>
              {STATIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={handleGenerate} disabled={generating} style={{ minWidth: 160 }}>
            {generating ? '⏳ Generating…' : '⚡ Generate Report'}
          </button>
          {report && (
            <button className="btn btn-outline" onClick={handleExportPDF} disabled={exporting} style={{ minWidth: 140 }}>
              {exporting ? '⏳ Exporting…' : '⬇ Download PDF'}
            </button>
          )}
        </div>
      </div>

      {/* Report preview */}
      {report && (
        <div ref={reportRef} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Executive Summary */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">📌 Executive Summary</span>
              <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                {localFilters.dateFrom} → {localFilters.dateTo} · {localFilters.area}
              </span>
            </div>
            <div style={{ padding: '14px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {[
                { label: 'Total Violations', value: report.executive_summary.total_violations.toLocaleString('en-IN'), color: 'var(--accent)' },
                { label: 'High Risk Zones', value: report.executive_summary.high_risk_zones, color: 'var(--sev-high)' },
                { label: 'Avg Traffic Delay', value: `${report.executive_summary.avg_traffic_delay_min} min`, color: 'var(--sev-medium)' },
                { label: 'Capacity Loss', value: `${report.executive_summary.capacity_loss_pct}%`, color: 'var(--sev-critical)' },
                { label: 'Actions Recommended', value: report.executive_summary.enforcement_actions_recommended, color: '#a78bfa' },
                { label: 'Critical + High', value: report.executive_summary.critical_count.toLocaleString('en-IN'), color: 'var(--sev-critical)' },
                { label: 'Approval Rate', value: `${report.executive_summary.approval_rate_pct}%`, color: 'var(--sev-low)' },
              ].map(k => (
                <div key={k.label} style={{ background: 'var(--bg-raised)', borderRadius: 6, padding: '10px 12px' }}>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 4, letterSpacing: '0.07em' }}>{k.label.toUpperCase()}</div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 700, color: k.color }}>{k.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {/* Top Hotspots */}
            <div className="card">
              <div className="card-header"><span className="card-title">🔥 Top Hotspots</span></div>
              <div style={{ padding: '10px 14px' }}>
                {report.hotspot_summary.map(h => (
                  <div key={h.rank} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', minWidth: 20 }}>#{h.rank}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{h.location}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{h.violation_count} violations · {h.congestion_impact} · {h.trend}</div>
                    </div>
                    <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: h.risk_score >= 70 ? 'var(--sev-critical)' : h.risk_score >= 50 ? 'var(--sev-high)' : 'var(--sev-medium)' }}>{h.risk_score}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Peak Hours */}
            <div className="card">
              <div className="card-header"><span className="card-title">⏰ Peak Violation Hours</span></div>
              <div style={{ padding: '10px 14px' }}>
                {report.peak_hours.map(p => (
                  <div key={p.hour} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--accent)', minWidth: 50 }}>{p.hour}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ height: 6, background: 'var(--bg-hover)', borderRadius: 3 }}>
                        <div style={{ height: '100%', width: `${Math.min(100, (p.violation_count / 400) * 100)}%`, background: 'var(--accent)', borderRadius: 3 }} />
                      </div>
                    </div>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-secondary)', minWidth: 30 }}>{p.violation_count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Predictions */}
            <div className="card">
              <div className="card-header"><span className="card-title">🔮 AI Predictions — Next 24h</span></div>
              <div style={{ padding: '10px 14px' }}>
                {report.predictions.map((p, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 600 }}>{p.location}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>🕐 {p.patrol_window}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: '#a78bfa' }}>{p.predicted_violations}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{p.confidence_pct}% conf</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Enforcement Recommendations */}
            <div className="card">
              <div className="card-header"><span className="card-title">🚓 Enforcement Recommendations</span></div>
              <div style={{ padding: '10px 14px' }}>
                {report.enforcement_recommendations.slice(0, 8).map(r => (
                  <div key={r.rank} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', minWidth: 20 }}>#{r.rank}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{r.zone}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{r.recommended_units} unit(s) · -{r.expected_congestion_reduction_pct}% congestion</div>
                    </div>
                    <span style={{ fontSize: 9, color: 'var(--sev-low)', fontWeight: 700 }}>DEPLOY</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
