'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, topN, severityColor } from '../../lib/data';
import type { DataSummary, Hotspot, Prediction } from '../../types';

export default function DashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      setSummary(s);
      const hs = deriveHotspots(g, s);
      setHotspots(hs);
      setPredictions(derivePredictions(hs));
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 28 }}>🛰️</div>
      <div className="mono" style={{ color: 'var(--accent)', fontSize: 12, letterSpacing: '0.1em' }}>LOADING INTELLIGENCE PLATFORM…</div>
    </div>
  );

  if (!summary) return null;

  const critical = summary.by_severity['CRITICAL'] || 0;
  const high = summary.by_severity['HIGH'] || 0;
  const approved = summary.by_validation_status['approved'] || 0;
  const rejected = summary.by_validation_status['rejected'] || 0;

  const kpis = [
    { label: 'Total Violations', value: summary.total_violations.toLocaleString('en-IN'), color: 'var(--accent)', sub: `${summary.date_range.start} → ${summary.date_range.end}` },
    { label: 'Critical + High', value: (critical + high).toLocaleString('en-IN'), color: 'var(--sev-critical)', sub: `${(((critical + high) / summary.total_violations) * 100).toFixed(1)}% of total` },
    { label: 'Approval Rate', value: `${((approved / (approved + rejected)) * 100).toFixed(1)}%`, color: 'var(--sev-low)', sub: `${approved.toLocaleString('en-IN')} approved` },
    { label: 'SCITA Reported', value: `${(((summary.scita_sent['true'] || 0) / summary.total_violations) * 100).toFixed(1)}%`, color: '#a78bfa', sub: `${(summary.scita_sent['true'] || 0).toLocaleString('en-IN')} forwarded` },
    { label: 'Active Hotspots', value: hotspots.filter(h => h.risk_score >= 50).length, color: 'var(--sev-high)', sub: 'High + Critical risk zones' },
    { label: 'Predictions Today', value: predictions.length, color: '#a78bfa', sub: 'AI-forecast violations' },
  ];

  const quickActions = [
    { label: '🗺 Live Monitoring', sub: 'Real-time Google Maps view', href: '/live-command-center', color: 'var(--accent)' },
    { label: '🔥 View Hotspots', sub: `${hotspots.filter(h=>h.enforcement_priority==='IMMEDIATE').length} requiring immediate action`, href: '/hotspots', color: 'var(--sev-critical)' },
    { label: '🔮 Predictions', sub: `${predictions.filter(p=>p.predicted_severity==='CRITICAL').length} critical zones forecast`, href: '/predictions', color: '#a78bfa' },
    { label: '📊 Generate Report', sub: 'Daily intelligence report + PDF', href: '/reports/generate', color: 'var(--sev-low)' },
  ];

  return (
    <div className="scrollable page-enter" style={{ height: '100%', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10 }}>
        {kpis.map(k => (
          <div key={k.label} className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 6 }}>{k.label}</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: k.color, lineHeight: 1 }}>{k.value}</div>
            <div style={{ fontSize: 9, color: 'var(--text-secondary)', marginTop: 4 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Quick action cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {quickActions.map(a => (
          <div key={a.href} onClick={() => router.push(a.href)} className="card" style={{
            padding: '16px', cursor: 'pointer',
            border: `1px solid ${a.color}22`,
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.borderColor = a.color + '55')}
          onMouseLeave={e => (e.currentTarget.style.borderColor = a.color + '22')}
          >
            <div style={{ fontSize: 18, marginBottom: 8 }}>{a.label.split(' ')[0]}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: a.color, marginBottom: 4 }}>{a.label.slice(2)}</div>
            <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{a.sub}</div>
            <div style={{ marginTop: 10, fontSize: 10, color: a.color }}>Open →</div>
          </div>
        ))}
      </div>

      {/* Bottom: top hotspots + top violations */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, flex: 1, minHeight: 0 }}>
        {/* Top hotspots */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div className="card-header">
            <span className="card-title">🔥 Top Risk Hotspots</span>
            <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => router.push('/hotspots')}>View All →</button>
          </div>
          <div className="scrollable" style={{ flex: 1, padding: '8px 12px' }}>
            {hotspots.slice(0, 8).map((h, i) => (
              <div key={h.id} onClick={() => router.push(`/hotspots/${h.id}`)} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 10px', borderRadius: 6, marginBottom: 5,
                background: 'var(--bg-raised)', cursor: 'pointer', transition: 'background 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
              >
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 16 }}>#{i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{h.name}</div>
                  <div style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{h.violation_count} violations · {h.zone} Zone</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: severityColor(h.severity_label) }}>{h.risk_score}</div>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>risk</div>
                </div>
                <span className={`badge badge-${h.severity_label.toLowerCase()}`}>{h.enforcement_priority}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Violation breakdown */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div className="card-header">
            <span className="card-title">📋 Violation Breakdown</span>
            <button className="btn btn-ghost" style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => router.push('/reports')}>Reports →</button>
          </div>
          <div className="scrollable" style={{ flex: 1, padding: '12px' }}>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, letterSpacing: '0.07em' }}>BY VIOLATION TYPE</div>
              {topN(summary.by_primary_violation, 6).map(([name, count]) => {
                const pct = (count / summary.total_violations) * 100;
                return (
                  <div key={name} style={{ marginBottom: 7 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{name}</span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--accent)' }}>{count.toLocaleString('en-IN')}</span>
                    </div>
                    <div style={{ height: 4, background: 'var(--bg-hover)', borderRadius: 2 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)', borderRadius: 2 }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, letterSpacing: '0.07em' }}>BY VEHICLE TYPE</div>
              {topN(summary.by_vehicle_type, 5).map(([name, count]) => {
                const pct = (count / summary.total_violations) * 100;
                return (
                  <div key={name} style={{ marginBottom: 7 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{name}</span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--sev-medium)' }}>{pct.toFixed(1)}%</span>
                    </div>
                    <div style={{ height: 4, background: 'var(--bg-hover)', borderRadius: 2 }}>
                      <div style={{ height: '100%', width: `${pct}%`, background: 'var(--sev-medium)', borderRadius: 2 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
