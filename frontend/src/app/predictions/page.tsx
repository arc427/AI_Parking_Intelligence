'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, severityColor } from '../../lib/data';
import type { Prediction } from '../../types';

export default function PredictionsPage() {
  const router = useRouter();
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'risk_probability' | 'predicted_violations' | 'confidence'>('risk_probability');

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      const hs = deriveHotspots(g, s);
      setPredictions(derivePredictions(hs));
      setLoading(false);
    });
  }, []);

  const sorted = [...predictions].sort((a, b) => b[sortBy] - a[sortBy]);

  if (loading) return <div style={{ padding: 40, color: 'var(--accent)', fontFamily: 'monospace' }}>Loading predictions…</div>;

  const criticalPreds = predictions.filter(p => p.predicted_severity === 'CRITICAL');
  const highConf = predictions.filter(p => p.confidence >= 0.85);

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>🔮 Predictive Intelligence</div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            LightGBM-based next-day violation forecasts · {predictions.length} zones analysed
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select className="input" value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)} style={{ width: 180 }}>
            <option value="risk_probability">Sort: Risk Probability</option>
            <option value="predicted_violations">Sort: Predicted Count</option>
            <option value="confidence">Sort: Confidence</option>
          </select>
          <button className="btn btn-primary" onClick={() => router.push('/reports/generate')}>📊 Generate Report</button>
        </div>
      </div>

      {/* KPI summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
        {[
          { label: 'Total Predicted', value: predictions.reduce((a, p) => a + p.predicted_violations, 0).toLocaleString('en-IN'), color: 'var(--accent)' },
          { label: 'Critical Zones', value: criticalPreds.length, color: 'var(--sev-critical)' },
          { label: 'High Confidence', value: highConf.length, color: 'var(--sev-low)' },
          { label: 'Avg Confidence', value: `${Math.round(predictions.reduce((a, p) => a + p.confidence, 0) / predictions.length * 100)}%`, color: '#a78bfa' },
        ].map(k => (
          <div key={k.label} className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 5 }}>{k.label}</div>
            <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: k.color }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Prediction cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {sorted.map((p, i) => {
          const color = severityColor(p.predicted_severity);
          return (
            <div key={p.id} onClick={() => router.push(`/predictions/${p.id}`)}
              className="card"
              style={{ padding: '14px', cursor: 'pointer', borderLeft: `3px solid ${color}`, transition: 'all 0.15s' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-panel)')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <div className="mono" style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 3 }}>#{i + 1} · {p.predicted_date}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{p.location}</div>
                </div>
                <span className={`badge badge-${p.predicted_severity.toLowerCase()}`}>{p.predicted_severity}</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
                <div style={{ background: 'var(--bg-surface)', borderRadius: 5, padding: '6px 8px' }}>
                  <div style={{ fontSize: 7, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>PREDICTED</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700, color }}>{p.predicted_violations}</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', borderRadius: 5, padding: '6px 8px' }}>
                  <div style={{ fontSize: 7, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>CONFIDENCE</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--sev-low)' }}>{Math.round(p.confidence * 100)}%</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', borderRadius: 5, padding: '6px 8px' }}>
                  <div style={{ fontSize: 7, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>VS BASELINE</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: p.baseline_comparison_pct > 0 ? '#ff2d55' : '#34c759' }}>
                    {p.baseline_comparison_pct > 0 ? '+' : ''}{p.baseline_comparison_pct}%
                  </div>
                </div>
              </div>

              {/* Confidence bar */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ height: 3, background: 'var(--bg-hover)', borderRadius: 2 }}>
                  <div style={{ height: '100%', width: `${p.confidence * 100}%`, background: 'var(--sev-low)', borderRadius: 2 }} />
                </div>
              </div>

              <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 4 }}>⚡ {p.trigger_event}</div>
              <div style={{ fontSize: 9, color: '#a78bfa' }}>🕐 Patrol: {p.patrol_window}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
