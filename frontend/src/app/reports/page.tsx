'use client';
import { useRouter } from 'next/navigation';

export default function ReportsPage() {
  const router = useRouter();

  const reportTypes = [
    { icon: '📅', label: 'Daily Intelligence Report', desc: 'Full violation summary, hotspot rankings, predictions and enforcement recommendations for a specific date.', href: '/reports/generate?type=daily', color: 'var(--accent)' },
    { icon: '📆', label: 'Weekly Summary Report', desc: 'Week-over-week trends, top offenders, zone comparisons and patrol efficiency metrics.', href: '/reports/generate?type=weekly', color: 'var(--sev-low)' },
    { icon: '📊', label: 'Area-Based Report', desc: 'Deep-dive into a specific police station zone — violations, hotspots, vehicle types, and predictions.', href: '/reports/generate?type=area', color: 'var(--sev-high)' },
    { icon: '🔮', label: 'Predictive Forecast Report', desc: 'Next 7-day hotspot forecasts, predicted violation counts, severity levels and patrol deployment plan.', href: '/reports/generate?type=forecast', color: '#a78bfa' },
  ];

  const recentReports = [
    { name: 'Daily Report — 08 Apr 2024', type: 'Daily', zone: 'All Areas', generated: '2 hours ago' },
    { name: 'Weekly Report — W14 2024', type: 'Weekly', zone: 'All Areas', generated: '1 day ago' },
    { name: 'Area Report — Upparpet', type: 'Area', zone: 'Upparpet', generated: '2 days ago' },
    { name: 'Forecast — Apr 09–15 2024', type: 'Forecast', zone: 'All Areas', generated: '3 days ago' },
  ];

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>📊 Intelligence Reports</div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Generate, download and export BTP violation reports</div>
        </div>
        <button className="btn btn-primary" onClick={() => router.push('/reports/generate')}>+ Generate New Report</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 24 }}>
        {reportTypes.map(r => (
          <div key={r.href} onClick={() => router.push(r.href)} className="card"
            style={{ padding: '18px', cursor: 'pointer', transition: 'all 0.15s', borderLeft: `3px solid ${r.color}` }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-panel)')}
          >
            <div style={{ fontSize: 24, marginBottom: 8 }}>{r.icon}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: r.color, marginBottom: 6 }}>{r.label}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 12 }}>{r.desc}</div>
            <div style={{ fontSize: 10, color: r.color }}>Generate →</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-header"><span className="card-title">🕐 Recent Reports</span></div>
        {recentReports.map((r, i) => (
          <div key={i} onClick={() => router.push('/reports/generate')}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '12px 16px',
              borderBottom: i < recentReports.length - 1 ? '1px solid var(--border)' : 'none',
              cursor: 'pointer', transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-raised)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--bg-raised)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📄</div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{r.name}</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{r.type} · {r.zone} · {r.generated}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-ghost" style={{ fontSize: 10, padding: '4px 10px' }}>View</button>
              <button className="btn btn-outline" style={{ fontSize: 10, padding: '4px 10px' }}>⬇ PDF</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
