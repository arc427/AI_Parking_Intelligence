'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppContext } from '../../context/AppContext';

const NAV_ITEMS = [
  { label: 'Dashboard',           href: '/dashboard',             icon: '⬡' },
  { label: 'Live Command Center', href: '/live-command-center',   icon: '🗺' },
  { label: 'Hotspot Analytics',   href: '/hotspots',              icon: '🔥' },
  { label: 'Predictions',         href: '/predictions',           icon: '🔮' },
  { label: 'Reports',             href: '/reports',               icon: '📊' },
  { label: 'Settings',            href: '/settings',              icon: '⚙' },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, setSidebarCollapsed } = useAppContext();
  const w = sidebarCollapsed ? 56 : 220;

  return (
    <aside style={{
      width: w,
      minWidth: w,
      background: 'var(--bg-panel)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      transition: 'width 0.2s ease',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{
        padding: '14px 12px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        minHeight: 52,
      }}>
        <div style={{
          width: 30, height: 30, borderRadius: 7, flexShrink: 0,
          background: 'var(--accent-glow)',
          border: '1px solid var(--accent-dim)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 15,
        }}>🛰️</div>
        {!sidebarCollapsed && (
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>
              ParkSight <span style={{ color: 'var(--accent)' }}>AI</span>
            </div>
            <div style={{ fontSize: 8, color: 'var(--text-muted)', letterSpacing: '0.08em', marginTop: 2 }}>BTP INTELLIGENCE v3</div>
          </div>
        )}
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: '10px 8px' }}>
        {NAV_ITEMS.map(item => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link key={item.href} href={item.href} style={{ textDecoration: 'none' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: sidebarCollapsed ? '10px 0' : '9px 10px',
                justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                borderRadius: 7,
                marginBottom: 3,
                background: active ? 'var(--accent-glow)' : 'transparent',
                border: active ? '1px solid var(--accent-dim)' : '1px solid transparent',
                cursor: 'pointer',
                transition: 'all 0.15s',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
              }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>{item.icon}</span>
                {!sidebarCollapsed && (
                  <span style={{ fontSize: 12, fontWeight: active ? 600 : 400, whiteSpace: 'nowrap' }}>
                    {item.label}
                  </span>
                )}
                {!sidebarCollapsed && active && (
                  <div style={{ marginLeft: 'auto', width: 5, height: 5, borderRadius: '50%', background: 'var(--accent)' }} />
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Collapse toggle */}
      <button
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        style={{
          margin: '8px',
          padding: '8px',
          background: 'transparent',
          border: '1px solid var(--border)',
          borderRadius: 6,
          color: 'var(--text-muted)',
          cursor: 'pointer',
          fontSize: 12,
          textAlign: 'center',
        }}
        title={sidebarCollapsed ? 'Expand' : 'Collapse'}
      >
        {sidebarCollapsed ? '→' : '←'}
      </button>
    </aside>
  );
}
