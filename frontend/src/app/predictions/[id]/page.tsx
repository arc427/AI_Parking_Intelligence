'use client';
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, severityColor } from '../../../lib/data';
import type { Prediction } from '../../../types';

export default function PredictionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [related, setRelated] = useState<Prediction[]>([]);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      const hs = deriveHotspots(g, s);
      const preds = derivePredictions(hs);
      const found = preds.find(p => p.id === id);
      setPrediction(found || null);
      setRelated(preds.filter(p => p.id !== id).slice(0, 4));
    });
  }, [id]);

  if (!prediction) return (
    <div style={{ padding: 40 }}>
      <button className="btn btn-ghost" onClick={() => router.back()}>← Back</button>
      <div style={{ color: 'var(--text-muted)', marginTop: 20 }}>Prediction not found.</div>
    </div>
  );

  const color = severityColor(prediction.predicted_severity);

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => router.push('/predictions')}>← Predictions</button>
        <span style={{ color: 'var(--text-muted)' }}>/</span>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{prediction.location}</span>
      </div>

      <div className="card" style={{ padding: '18px 20px', marginBottom: 16, borderLeft: `4px solid ${color}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{prediction.location}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
              📅 {prediction.predicted_date} · 🕐 {prediction.predicted_hour_range}
            </div>
            <span className={`badge badge-${prediction.predicted_severity.toLowerCase()}`}>{prediction.predicted_severity}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="mono" style={{ fontSize: 40, fontWeight: 700, color, lineHeight: 1 }}>{prediction.predicted_violations}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>predicted violations</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div className="card">
          <div className="card-header"><span className="card-title">📊 Forecast Details</span></div>
          <div style={{ padding: '14px' }}>
            {[
              { label: 'Confidence Level', value: `${Math.round(prediction.confidence * 100)}%`, color: 'var(--sev-low)' },
              { label: 'Risk Probability', value: `${Math.round(prediction.risk_probability * 100)}%`, color },
              { label: 'Historical Average', value: prediction.historical_avg, color: 'var(--text-secondary)' },
              { label: 'vs Baseline', value: `${prediction.baseline_comparison_pct > 0 ? '+' : ''}${prediction.baseline_comparison_pct}%`, color: prediction.baseline_comparison_pct > 0 ? '#ff2d55' : '#34c759' },
              { label: 'Trigger Event', value: prediction.trigger_event, color: '#a78bfa' },
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{m.label}</span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: m.color }}>{m.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header"><span className="card-title">🚓 Recommended Action</span></div>
          <div style={{ padding: '14px' }}>
            <div style={{ background: `${color}15`, border: `1px solid ${color}30`, borderRadius: 7, padding: '14px', marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color, marginBottom: 6 }}>Patrol Window</div>
              <div className="mono" style={{ fontSize: 16, color: 'var(--text-primary)', marginBottom: 8 }}>{prediction.patrol_window}</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{prediction.recommended_action}</div>
            </div>
            <button className="btn btn-primary" style={{ width: '100%', marginBottom: 8 }} onClick={() => router.push('/live-command-center')}>
              🗺 View on Live Map
            </button>
            <button className="btn btn-outline" style={{ width: '100%' }} onClick={() => router.push(`/hotspots`)}>
              🔥 View Hotspot Analytics
            </button>
          </div>
        </div>

        <div className="card" style={{ gridColumn: '1 / -1' }}>
          <div className="card-header"><span className="card-title">🔮 Other High-Risk Predictions</span></div>
          <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {related.map(p => (
              <div key={p.id} onClick={() => router.push(`/predictions/${p.id}`)}
                style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 6, padding: '10px', cursor: 'pointer' }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>{p.location}</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: severityColor(p.predicted_severity) }}>{p.predicted_violations}</div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{Math.round(p.confidence * 100)}% conf</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
