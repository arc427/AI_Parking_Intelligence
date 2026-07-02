'use client';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';

const PAGE_TITLES: Record<string, string> = {
  '/dashboard':           'Dashboard Overview',
  '/live-command-center': 'Live Command Center',
  '/hotspots':            'Hotspot Analytics',
  '/predictions':         'Predictive Intelligence',
  '/reports':             'Intelligence Reports',
  '/settings':            'Settings',
};

export default function Topbar() {
  const [time, setTime] = useState('');
  const pathname = usePathname();
  const title = PAGE_TITLES[pathname] || 'BTP ParkSight';

  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <header style={{
      height: 48,
      background: 'var(--bg-panel)',
      borderBottom: '1px solid var(--border)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 20px',
      flexShrink: 0,
    }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{title}</div>
        <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>
          BENGALURU TRAFFIC POLICE · PARKING VIOLATION INTELLIGENCE PLATFORM
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6,
          background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 5, padding: '4px 10px' }}>
          <span className="live-dot" />
          <span style={{ fontSize: 9, color: 'var(--accent)', fontWeight: 600, letterSpacing: '0.06em' }}>LIVE</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6,
          background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 5, padding: '4px 10px' }}>
          <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>DATASET</span>
          <span style={{ fontSize: 9, color: 'var(--sev-low)', fontWeight: 600 }}>2.5L RECORDS</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="mono" style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>{time}</div>
          <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>IST</div>
        </div>
      </div>
    </header>
  );
}
