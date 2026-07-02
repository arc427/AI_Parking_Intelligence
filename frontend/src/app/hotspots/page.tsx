'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchSummary, fetchHotspotsGeo, deriveHotspots, severityColor, priorityColor } from '../../lib/data';
import type { Hotspot } from '../../types';
import { useAppContext } from '../../context/AppContext';

export default function HotspotsPage() {
  const router = useRouter();
  const { filters, setFilters } = useAppContext();
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'risk_score' | 'violation_count' | 'traffic_impact_score'>('risk_score');

  useEffect(() => {
    Promise.all([fetchSummary(), fetchHotspotsGeo()]).then(([s, g]) => {
      setHotspots(deriveHotspots(g, s));
      setLoading(false);
    });
  }, []);

  const filtered = hotspots
    .filter(h => filters.severity === 'ALL' || h.severity_label === filters.severity)
    .sort((a, b) => b[sortBy] - a[sortBy]);

  if (loading) return <div style={{ padding: 40, color: 'var(--accent)', fontFamily: 'monospace' }}>Loading hotspots…</div>;

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      {/* Header + controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>
            🔥 Hotspot Analytics
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {filtered.length} zones · {hotspots.filter(h => h.enforcement_priority === 'IMMEDIATE').length} requiring immediate action
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select className="input" value={filters.severity} onChange={e => setFilters({ severity: e.target.value })} style={{ width: 140 }}>
            <option value="ALL">All Severity</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select className="input" value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)} style={{ width: 160 }}>
            <option value="risk_score">Sort: Risk Score</option>
            <option value="violation_count">Sort: Violation Count</option>
            <option value="traffic_impact_score">Sort: Traffic Impact</option>
          </select>
          <button className="btn btn-primary" onClick={() => router.push('/live-command-center')}>
            🗺 Live Map
          </button>
        </div>
      </div>

      {/* Summary row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 16 }}>
        {[
          { label: 'IMMEDIATE', count: hotspots.filter(h=>h.enforcement_priority==='IMMEDIATE').length, color: '#ff2d55' },
          { label: 'HIGH PRIORITY', count: hotspots.filter(h=>h.enforcement_priority==='HIGH').length, color: '#ff8c00' },
          { label: 'MEDIUM', count: hotspots.filter(h=>h.enforcement_priority==='MEDIUM').length, color: '#f5c400' },
          { label: 'LOW', count: hotspots.filter(h=>h.enforcement_priority==='LOW').length, color: '#34c759' },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.09em', marginBottom: 5 }}>{s.label}</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: s.color }}>{s.count}</div>
          </div>
        ))}
      </div>

      {/* Hotspot grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {filtered.map((h, i) => {
          const color = severityColor(h.severity_label);
          return (
            <div key={h.id} onClick={() => router.push(`/hotspots/${h.id}`)}
              className="card"
              style={{
                padding: '14px',
                cursor: 'pointer',
                borderLeft: `3px solid ${color}`,
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-panel)')}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3 }}>#{i + 1} · {h.zone} Zone</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{h.name}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontSize: 22, fontWeight: 700, color, lineHeight: 1 }}>{h.risk_score}</div>
                  <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>risk score</div>
                </div>
              </div>

              {/* Metrics */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
                {[
                  { label: 'VIOLATIONS', value: h.violation_count, color: 'var(--text-primary)' },
                  { label: 'TRAFFIC IMP.', value: h.traffic_impact_score.toFixed(0), color: 'var(--sev-high)' },
                  { label: 'CAP. LOSS', value: `${h.capacity_loss_pct}%`, color: 'var(--sev-critical)' },
                ].map(m => (
                  <div key={m.label} style={{ background: 'var(--bg-surface)', borderRadius: 5, padding: '6px 8px' }}>
                    <div style={{ fontSize: 8, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>{m.label}</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: m.color }}>{m.value}</div>
                  </div>
                ))}
              </div>

              {/* Bar: capacity loss */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ height: 3, background: 'var(--bg-hover)', borderRadius: 2 }}>
                  <div style={{ height: '100%', width: `${h.capacity_loss_pct}%`, background: color, borderRadius: 2 }} />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>Peak: {h.peak_hours} · {h.top_violation}</div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <span className={`badge badge-${h.severity_label.toLowerCase()}`}>{h.severity_label}</span>
                  <span style={{ fontSize: 9, fontWeight: 700, color: priorityColor(h.enforcement_priority) }}>
                    {h.enforcement_priority}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
