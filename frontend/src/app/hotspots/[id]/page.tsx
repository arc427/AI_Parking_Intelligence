'use client';
import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, severityColor, priorityColor } from '../../../lib/data';
import type { Hotspot, Prediction } from '../../../types';

const LeafletMap = dynamic(() => import('../../../components/map/LeafletMap'), {
  ssr: false,
  loading: () => (
    <div style={{ width:'100%',height:'100%',display:'flex',alignItems:'center',
      justifyContent:'center',background:'#060c18',color:'var(--accent)',fontFamily:'monospace',fontSize:11 }}>
      Loading map…
    </div>
  ),
});

export default function HotspotDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const [hotspot, setHotspot]       = useState<Hotspot | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [allHotspots, setAllHotspots] = useState<Hotspot[]>([]);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      const hs = deriveHotspots(g, s);
      setAllHotspots(hs);
      const found = hs.find(h => h.id === id) || null;
      setHotspot(found);
      setPredictions(derivePredictions(hs).filter(p => p.location === found?.name));
    });
  }, [id]);

  if (!hotspot) return (
    <div style={{ padding: 40 }}>
      <button className="btn btn-ghost" onClick={() => router.back()}>← Back</button>
      <div style={{ color: 'var(--text-muted)', marginTop: 20 }}>Hotspot not found.</div>
    </div>
  );

  const color = severityColor(hotspot.severity_label);

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <button className="btn btn-ghost" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => router.push('/hotspots')}>
          ← Hotspots
        </button>
        <span style={{ color: 'var(--text-muted)' }}>/</span>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{hotspot.name}</span>
      </div>

      {/* Header */}
      <div className="card" style={{ padding: '16px 20px', marginBottom: 14, borderLeft: `4px solid ${color}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{hotspot.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
              📍 {hotspot.lat.toFixed(5)}, {hotspot.lng.toFixed(5)} · {hotspot.zone} Zone · Peak: {hotspot.peak_hours}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <span className={`badge badge-${hotspot.severity_label.toLowerCase()}`}>{hotspot.severity_label}</span>
              <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4,
                color: priorityColor(hotspot.enforcement_priority),
                border: `1px solid ${priorityColor(hotspot.enforcement_priority)}40`,
                background: `${priorityColor(hotspot.enforcement_priority)}15` }}>
                {hotspot.enforcement_priority} PRIORITY
              </span>
              <span style={{ fontSize: 9, color: hotspot.trend === 'rising' ? '#ff2d55' : hotspot.trend === 'falling' ? '#34c759' : '#f5c400' }}>
                {hotspot.trend === 'rising' ? '↑ Rising' : hotspot.trend === 'falling' ? '↓ Falling' : '→ Stable'}
              </span>
            </div>
          </div>
          <div className="mono" style={{ fontSize: 48, fontWeight: 700, color, lineHeight: 1, textAlign: 'right' }}>
            {hotspot.risk_score}
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'Inter' }}>risk score</div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        {/* Leaflet mini-map for this hotspot */}
        <div className="card" style={{ gridColumn: '1 / -1', height: 280, overflow: 'hidden' }}>
          <div className="card-header"><span className="card-title">🗺 Location Map — OpenStreetMap</span></div>
          <div style={{ height: 230 }}>
            <LeafletMap
              hotspots={[hotspot, ...allHotspots.filter(h => h.id !== hotspot.id && h.zone === hotspot.zone).slice(0,4)]}
              predictions={predictions}
              activeLayer="all"
            />
          </div>
        </div>

        {/* Traffic Impact */}
        <div className="card">
          <div className="card-header"><span className="card-title">🚦 Traffic Impact Intelligence</span></div>
          <div style={{ padding: '14px' }}>
            {[
              { label: 'Traffic Impact Score', value: hotspot.traffic_impact_score.toFixed(1), color: 'var(--sev-high)', unit: '/100', note: '0.4×Delay + 0.3×CapLoss + 0.2×Queue + 0.1×Safety' },
              { label: 'Road Capacity Loss', value: `${hotspot.capacity_loss_pct}%`, color: 'var(--sev-critical)', unit: '' },
              { label: 'Avg Delay Per Vehicle', value: `${hotspot.avg_delay_seconds}s`, color: 'var(--sev-medium)', unit: '' },
              { label: 'Queue Length', value: `${hotspot.queue_length_m}m`, color: '#a78bfa', unit: '' },
              { label: 'Violation Count', value: hotspot.violation_count, color: 'var(--text-primary)', unit: '' },
              { label: 'Predicted Next 24h', value: hotspot.predicted_violations, color: 'var(--accent)', unit: 'violations' },
            ].map(m => (
              <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{m.label}</div>
                  {m.note && <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>{m.note}</div>}
                </div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: m.color }}>
                  {m.value} <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>{m.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Enforcement + Predictions */}
        <div className="card">
          <div className="card-header"><span className="card-title">🚓 Enforcement & Predictions</span></div>
          <div style={{ padding: '14px' }}>
            <div style={{ background: `${color}15`, border: `1px solid ${color}30`, borderRadius: 7, padding: '12px', marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color, marginBottom: 6 }}>Recommended Action</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                {hotspot.enforcement_priority === 'IMMEDIATE'
                  ? '🚨 Deploy tow van + 2 traffic officers immediately. Set up temporary no-parking signage.'
                  : hotspot.enforcement_priority === 'HIGH'
                  ? '⚡ Pre-position 1–2 officers during peak hours. Conduct visible patrolling.'
                  : '📋 Schedule regular patrol windows. Issue notices. Consider permanent signage upgrade.'}
              </div>
            </div>

            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, letterSpacing: '0.07em' }}>
              AI PREDICTIONS FOR THIS ZONE
            </div>
            {predictions.length === 0 ? (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>No specific predictions for this zone.</div>
            ) : predictions.map(p => (
              <div key={p.id} style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 6, padding: '10px', marginBottom: 7 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{p.predicted_date}</span>
                  <span className={`badge badge-${p.predicted_severity.toLowerCase()}`}>{p.predicted_severity}</span>
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                  {p.predicted_violations} violations · {Math.round(p.confidence * 100)}% conf · {p.patrol_window}
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 3 }}>⚡ {p.trigger_event}</div>
              </div>
            ))}

            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => router.push('/live-command-center')}>
                🗺 Live Map
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => router.push('/reports/generate')}>
                📊 Report
              </button>
            </div>
          </div>
        </div>

        {/* Nearby hotspots */}
        <div className="card" style={{ gridColumn: '1 / -1' }}>
          <div className="card-header"><span className="card-title">📍 Nearby Zones — {hotspot.zone} Zone</span></div>
          <div style={{ padding: '12px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {allHotspots.filter(h => h.id !== hotspot.id && h.zone === hotspot.zone).slice(0, 8).map(h => (
              <div key={h.id} onClick={() => router.push(`/hotspots/${h.id}`)}
                style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', borderLeft: `3px solid ${severityColor(h.severity_label)}`,
                  borderRadius: 6, padding: '10px', cursor: 'pointer', transition: 'background 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
              >
                <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>{h.name}</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: severityColor(h.severity_label) }}>{h.risk_score}</div>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{h.violation_count} violations</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
