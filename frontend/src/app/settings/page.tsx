'use client';
import { useState } from 'react';

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const settings = [
    {
      section: 'Google Maps Integration',
      fields: [
        { label: 'Google Maps API Key', key: 'maps_key', type: 'password', placeholder: 'AIza…', hint: 'Required for Live Command Center. Enable Maps JavaScript API, Directions API, Places API and Visualization library.' },
        { label: 'Default Map Center (Lat)', key: 'map_lat', type: 'text', placeholder: '12.9716', hint: 'Default map latitude for Bengaluru' },
        { label: 'Default Map Center (Lng)', key: 'map_lng', type: 'text', placeholder: '77.5946', hint: 'Default map longitude for Bengaluru' },
      ],
    },
    {
      section: 'ML Engine',
      fields: [
        { label: 'ML Engine URL', key: 'ml_url', type: 'text', placeholder: 'http://localhost:5001', hint: 'FastAPI inference server URL' },
        { label: 'Prediction Confidence Threshold', key: 'conf_threshold', type: 'text', placeholder: '0.70', hint: 'Minimum confidence to show predictions (0.0–1.0)' },
      ],
    },
    {
      section: 'Data Pipeline',
      fields: [
        { label: 'Dataset Path', key: 'dataset_path', type: 'text', placeholder: 'C:\\path\\to\\violations.csv', hint: 'Path to the processed violations_clean.csv' },
        { label: 'Auto-refresh Interval (seconds)', key: 'refresh', type: 'text', placeholder: '30', hint: 'How often the live feed refreshes' },
      ],
    },
    {
      section: 'Reporting',
      fields: [
        { label: 'Report Organization Name', key: 'org_name', type: 'text', placeholder: 'Bengaluru Traffic Police', hint: 'Appears in PDF report headers' },
        { label: 'Report Footer Text', key: 'footer', type: 'text', placeholder: 'Confidential — BTP Internal Use Only', hint: 'Footer text for exported PDF reports' },
      ],
    },
  ];

  return (
    <div className="page-enter scrollable" style={{ height: '100%', padding: '16px 20px' }}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>⚙ Settings</div>
        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Configure API keys, data sources and platform preferences</div>
      </div>

      {settings.map(s => (
        <div key={s.section} className="card" style={{ marginBottom: 14 }}>
          <div className="card-header"><span className="card-title">{s.section}</span></div>
          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {s.fields.map(f => (
              <div key={f.key}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>{f.label}</div>
                <input type={f.type} className="input" placeholder={f.placeholder} defaultValue={f.key === 'map_lat' ? '12.9716' : f.key === 'map_lng' ? '77.5946' : ''} />
                <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 4 }}>{f.hint}</div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Google Maps setup instructions */}
      <div className="card" style={{ marginBottom: 14, borderLeft: '3px solid var(--accent)' }}>
        <div className="card-header"><span className="card-title">💡 How to Set Up Google Maps</span></div>
        <div style={{ padding: '14px', fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
          <div style={{ marginBottom: 8 }}>1. Go to <span style={{ color: 'var(--accent)' }}>console.cloud.google.com</span> and create a project</div>
          <div style={{ marginBottom: 8 }}>2. Enable: <strong>Maps JavaScript API</strong>, <strong>Directions API</strong>, <strong>Places API</strong></div>
          <div style={{ marginBottom: 8 }}>3. Create an API key under Credentials → restrict it to your domain</div>
          <div style={{ marginBottom: 8 }}>4. Create a file <code style={{ color: 'var(--accent)', background: 'var(--bg-raised)', padding: '1px 5px', borderRadius: 3 }}>frontend/.env.local</code> and add:</div>
          <div style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 6, padding: '10px 14px', fontFamily: 'monospace', fontSize: 11, color: 'var(--accent)' }}>
            NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_api_key_here
          </div>
          <div style={{ marginTop: 8 }}>5. Restart the dev server — the Live Command Center will automatically use Google Maps</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-primary" onClick={handleSave} style={{ minWidth: 140 }}>
          {saved ? '✓ Saved!' : 'Save Settings'}
        </button>
        <button className="btn btn-ghost">Reset to Defaults</button>
      </div>
    </div>
  );
}
