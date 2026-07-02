'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, derivePredictions, severityColor, priorityColor } from '../../lib/data';
import type { Hotspot, Prediction } from '../../types';

// Dynamic import — Leaflet requires browser APIs (no SSR)
const LeafletMap = dynamic(() => import('../../components/map/LeafletMap'), {
  ssr: false,
  loading: () => (
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#060c18', flexDirection: 'column', gap: 12,
    }}>
      <div style={{ fontSize: 28 }}>🗺</div>
      <div style={{ fontFamily: 'monospace', color: 'var(--accent)', fontSize: 12, letterSpacing: '0.1em' }}>
        LOADING MAP…
      </div>
    </div>
  ),
});

type LayerKey = 'heatmap' | 'markers' | 'predictions' | 'all';

const LAYERS: { key: LayerKey; label: string; icon: string }[] = [
  { key: 'heatmap',     label: 'Heat Map',    icon: '🔥' },
  { key: 'markers',     label: 'Hotspots',    icon: '📍' },
  { key: 'predictions', label: 'Predictions', icon: '🔮' },
  { key: 'all',         label: 'All Layers',  icon: '⬡' },
];

export default function LiveCommandCenter() {
  const [hotspots, setHotspots]       = useState<Hotspot[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading]         = useState(true);
  const [activeLayer, setActiveLayer] = useState<LayerKey>('heatmap');
  const [selected, setSelected]       = useState<Hotspot | null>(null);

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      const hs = deriveHotspots(g, s);
      setHotspots(hs);
      setPredictions(derivePredictions(hs));
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: 'var(--accent)', fontFamily: 'monospace', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 28 }}>🛰️</div>
      <div>Loading live intelligence…</div>
    </div>
  );

  const criticalCount  = hotspots.filter(h => h.enforcement_priority === 'IMMEDIATE').length;
  const totalPredicted = predictions.reduce((a, p) => a + p.predicted_violations, 0);

  return (
    <div className="page-enter" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Top control bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 14px', background: 'var(--bg-panel)',
        borderBottom: '1px solid var(--border)', flexShrink: 0,
      }}>
        {/* Live badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6,
          background: 'var(--bg-raised)', border: '1px solid var(--border)',
          borderRadius: 5, padding: '4px 10px' }}>
          <span className="live-dot" />
          <span style={{ fontSize: 10, color: 'var(--accent)', fontWeight: 700, letterSpacing: '0.06em' }}>LIVE</span>
        </div>

        {/* Layer toggles */}
        <div style={{ display: 'flex', gap: 5 }}>
          {LAYERS.map(l => (
            <button key={l.key} onClick={() => setActiveLayer(l.key)} style={{
              padding: '5px 12px', borderRadius: 5, fontSize: 11, fontWeight: 600,
              cursor: 'pointer', transition: 'all 0.15s',
              background: activeLayer === l.key ? 'var(--accent)' : 'var(--bg-raised)',
              border: `1px solid ${activeLayer === l.key ? 'var(--accent)' : 'var(--border)'}`,
              color: activeLayer === l.key ? '#060c18' : 'var(--text-secondary)',
            }}>
              {l.icon} {l.label}
            </button>
          ))}
        </div>

        {/* Quick stats */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          {[
            { label: 'Zones Monitored', value: hotspots.length, color: 'var(--accent)' },
            { label: 'Immediate Action', value: criticalCount, color: 'var(--sev-critical)' },
            { label: 'Predicted 24h', value: totalPredicted, color: '#a78bfa' },
          ].map(s => (
            <div key={s.label} style={{
              background: 'var(--bg-raised)', border: '1px solid var(--border)',
              borderRadius: 5, padding: '4px 12px', textAlign: 'center',
            }}>
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 8, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>{s.label.toUpperCase()}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>

        {/* ── Map ──────────────────────────────────────────────────────────── */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <LeafletMap
            hotspots={hotspots}
            predictions={predictions}
            activeLayer={activeLayer}
            onHotspotClick={h => setSelected(selected?.id === h.id ? null : h)}
          />

          {/* Legend overlay */}
          <div style={{
            position: 'absolute', top: 10, right: 10, zIndex: 1000,
            background: 'rgba(6,12,24,0.88)', border: '1px solid var(--border)',
            borderRadius: 7, padding: '10px 12px', minWidth: 130,
          }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em', marginBottom: 8 }}>
              SEVERITY LEGEND
            </div>
            {[
              { label: 'CRITICAL', color: '#ff2d55' },
              { label: 'HIGH',     color: '#ff8c00' },
              { label: 'MEDIUM',   color: '#f5c400' },
              { label: 'LOW',      color: '#34c759' },
            ].map(s => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: s.color, flexShrink: 0 }} />
                <span style={{ fontSize: 9, color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>{s.label}</span>
              </div>
            ))}
            {activeLayer === 'predictions' || activeLayer === 'all' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 4 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#a78bfa', flexShrink: 0 }} />
                <span style={{ fontSize: 9, color: 'var(--text-secondary)' }}>PREDICTED</span>
              </div>
            ) : null}
          </div>

          {/* Selected hotspot detail card (bottom-left overlay) */}
          {selected && (
            <div style={{
              position: 'absolute', bottom: 40, left: 10, zIndex: 1000,
              background: 'rgba(10,22,40,0.97)', border: `1px solid ${severityColor(selected.severity_label)}44`,
              borderLeft: `3px solid ${severityColor(selected.severity_label)}`,
              borderRadius: 8, padding: '12px 14px', minWidth: 260,
              boxShadow: `0 4px 20px rgba(0,0,0,0.5)`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{selected.name}</div>
                <button onClick={() => setSelected(null)} style={{
                  background: 'transparent', border: 'none', color: 'var(--text-muted)',
                  cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 2px',
                }}>✕</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 8 }}>
                {[
                  { l: 'RISK', v: selected.risk_score, c: severityColor(selected.severity_label) },
                  { l: 'VIOLATIONS', v: selected.violation_count, c: 'var(--text-primary)' },
                  { l: 'TRAFFIC', v: selected.traffic_impact_score.toFixed(0), c: 'var(--sev-high)' },
                ].map(m => (
                  <div key={m.l} style={{ background: 'var(--bg-raised)', borderRadius: 5, padding: '5px 7px' }}>
                    <div style={{ fontSize: 7, color: 'var(--text-muted)', letterSpacing: '.06em' }}>{m.l}</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: m.c }}>{m.v}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 9, color: 'var(--text-secondary)', marginBottom: 4 }}>
                ⏱ Delay: {selected.avg_delay_seconds}s · Queue: {selected.queue_length_m}m · Cap. loss: {selected.capacity_loss_pct}%
              </div>
              <div style={{ fontSize: 9, color: 'var(--text-secondary)', marginBottom: 8 }}>
                🕐 Peak: {selected.peak_hours} · 🔮 Predicted: {selected.predicted_violations}
              </div>
              <div style={{
                fontSize: 9, fontWeight: 700, padding: '5px 10px', borderRadius: 4, textAlign: 'center',
                color: priorityColor(selected.enforcement_priority),
                background: `${priorityColor(selected.enforcement_priority)}15`,
                border: `1px solid ${priorityColor(selected.enforcement_priority)}40`,
              }}>
                → {selected.enforcement_priority} ENFORCEMENT
              </div>
            </div>
          )}
        </div>

        {/* ── Right panel: ranked hotspot list ─────────────────────────────── */}
        <div style={{
          width: 280, background: 'var(--bg-panel)',
          borderLeft: '1px solid var(--border)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0,
        }}>
          <div className="card-header">
            <span className="card-title">🚨 RISK RANKINGS</span>
            <span className="mono" style={{ fontSize: 9, color: 'var(--sev-critical)' }}>
              {criticalCount} CRITICAL
            </span>
          </div>

          <div className="scrollable" style={{ flex: 1, padding: '8px' }}>
            {hotspots.map((h, i) => {
              const color = severityColor(h.severity_label);
              const isSelected = selected?.id === h.id;
              return (
                <div key={h.id}
                  onClick={() => setSelected(isSelected ? null : h)}
                  style={{
                    background: isSelected ? 'var(--bg-hover)' : 'var(--bg-raised)',
                    border: `1px solid ${isSelected ? 'var(--accent-dim)' : 'var(--border)'}`,
                    borderLeft: `3px solid ${color}`,
                    borderRadius: 6, padding: '9px 10px', marginBottom: 5,
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}
                  onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-hover)'; }}
                  onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-raised)'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ fontSize: 9, color: 'var(--text-muted)' }}>#{i + 1}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {h.name.length > 18 ? h.name.slice(0, 17) + '…' : h.name}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: 14, fontWeight: 700, color }}>{h.risk_score}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <span style={{ fontSize: 9, color: 'var(--text-secondary)' }}>{h.violation_count} violations</span>
                    <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>·</span>
                    <span style={{ fontSize: 9, fontWeight: 600, color: priorityColor(h.enforcement_priority) }}>
                      {h.enforcement_priority}
                    </span>
                  </div>

                  {/* Mini severity bar */}
                  <div style={{ marginTop: 5, height: 2, background: 'var(--bg-hover)', borderRadius: 1 }}>
                    <div style={{ height: '100%', width: `${h.risk_score}%`, background: color, borderRadius: 1 }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom summary */}
          <div style={{
            padding: '10px 12px', borderTop: '1px solid var(--border)',
            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, flexShrink: 0,
          }}>
            <div style={{ background: 'var(--bg-raised)', borderRadius: 5, padding: '7px 9px', textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)' }}>{hotspots.length}</div>
              <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>ZONES</div>
            </div>
            <div style={{ background: 'var(--bg-raised)', borderRadius: 5, padding: '7px 9px', textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--sev-critical)' }}>{criticalCount}</div>
              <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>CRITICAL</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
