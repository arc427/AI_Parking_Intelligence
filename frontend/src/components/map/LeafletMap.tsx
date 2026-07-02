'use client';
import { useEffect, useRef, useState } from 'react';
import type { Hotspot, Prediction } from '../../types';
import { severityColor, priorityColor } from '../../lib/data';

interface LeafletMapProps {
  hotspots: Hotspot[];
  predictions: Prediction[];
  activeLayer: 'heatmap' | 'markers' | 'predictions' | 'all';
  onHotspotClick?: (h: Hotspot) => void;
}

// Severity → Leaflet circle color
function severityToHex(label: string): string {
  return label === 'CRITICAL' ? '#ff2d55'
    : label === 'HIGH'     ? '#ff8c00'
    : label === 'MEDIUM'   ? '#f5c400'
    : '#34c759';
}

// Build popup HTML for a hotspot
function buildPopupHTML(h: Hotspot): string {
  const color = severityToHex(h.severity_label);
  const pColor = priorityColor(h.enforcement_priority);
  return `
    <div style="
      background:#0f1f3a;color:#e8f4fd;
      padding:14px 16px;border-radius:8px;
      min-width:230px;font-family:Inter,sans-serif;
    ">
      <div style="font-size:13px;font-weight:700;color:${color};margin-bottom:10px;
        border-bottom:1px solid rgba(0,212,255,0.12);padding-bottom:8px;">
        ${h.name}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
        <div style="background:#152847;border-radius:5px;padding:6px 8px;">
          <div style="font-size:8px;color:#3f5f85;letter-spacing:.07em;margin-bottom:2px">RISK SCORE</div>
          <div style="font-size:18px;font-weight:700;color:${color};font-family:monospace">${h.risk_score}</div>
        </div>
        <div style="background:#152847;border-radius:5px;padding:6px 8px;">
          <div style="font-size:8px;color:#3f5f85;letter-spacing:.07em;margin-bottom:2px">VIOLATIONS</div>
          <div style="font-size:18px;font-weight:700;color:#e8f4fd;font-family:monospace">${h.violation_count}</div>
        </div>
        <div style="background:#152847;border-radius:5px;padding:6px 8px;">
          <div style="font-size:8px;color:#3f5f85;letter-spacing:.07em;margin-bottom:2px">TRAFFIC IMPACT</div>
          <div style="font-size:16px;font-weight:700;color:#ff8c00;font-family:monospace">${h.traffic_impact_score.toFixed(0)}</div>
        </div>
        <div style="background:#152847;border-radius:5px;padding:6px 8px;">
          <div style="font-size:8px;color:#3f5f85;letter-spacing:.07em;margin-bottom:2px">CAP. LOSS</div>
          <div style="font-size:16px;font-weight:700;color:#ff2d55;font-family:monospace">${h.capacity_loss_pct}%</div>
        </div>
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        📍 ${h.lat.toFixed(4)}, ${h.lng.toFixed(4)} · ${h.zone} Zone
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        ⏱ Avg delay: ${h.avg_delay_seconds}s · Queue: ${h.queue_length_m}m
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:8px">
        🕐 Peak: ${h.peak_hours} · ${h.top_violation}
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:8px">
        🔮 Predicted next 24h: <strong style="color:#a78bfa">${h.predicted_violations}</strong> violations
      </div>
      <div style="
        background:${pColor}18;border:1px solid ${pColor}44;
        border-radius:5px;padding:6px 10px;
        font-size:10px;font-weight:700;color:${pColor};
        letter-spacing:.06em;
      ">
        → ${h.enforcement_priority} ENFORCEMENT REQUIRED
      </div>
    </div>
  `;
}

function buildPredictionPopupHTML(p: Prediction): string {
  const color = severityToHex(p.predicted_severity);
  return `
    <div style="
      background:#0f1f3a;color:#e8f4fd;
      padding:14px 16px;border-radius:8px;
      min-width:210px;font-family:Inter,sans-serif;
    ">
      <div style="font-size:12px;font-weight:700;color:#a78bfa;margin-bottom:8px;
        border-bottom:1px solid rgba(0,212,255,0.12);padding-bottom:6px;">
        🔮 ${p.location}
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">📅 ${p.predicted_date}</div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        Predicted: <strong style="color:#a78bfa;font-family:monospace">${p.predicted_violations}</strong> violations
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        Severity: <strong style="color:${color}">${p.predicted_severity}</strong>
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        Confidence: <strong style="color:#34c759">${Math.round(p.confidence * 100)}%</strong>
      </div>
      <div style="font-size:10px;color:#7ca5c9;margin-bottom:4px">
        ⚡ ${p.trigger_event}
      </div>
      <div style="font-size:10px;color:#a78bfa;margin-top:6px">🕐 Patrol: ${p.patrol_window}</div>
    </div>
  `;
}

export default function LeafletMap({ hotspots, predictions, activeLayer, onHotspotClick }: LeafletMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const heatLayerRef = useRef<any>(null);
  const predLayerRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);

  // Initialize map once
  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    // Dynamic import so SSR doesn't break
    import('leaflet').then(L => {
      // Fix default icon paths (common Next.js issue with Leaflet)
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const map = L.map(mapRef.current!, {
        center: [12.9716, 77.5946], // Bengaluru
        zoom: 12,
        zoomControl: true,
        attributionControl: true,
      });

      // OpenStreetMap tile layer
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);
      predLayerRef.current  = L.layerGroup().addTo(map);
      mapInstance.current   = map;

      // Inject Leaflet CSS
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      setMapReady(true);
    });

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  // Re-render layers when data or activeLayer changes
  useEffect(() => {
    if (!mapReady || !mapInstance.current) return;

    import('leaflet').then(async L => {
      const map = mapInstance.current;

      // Clear existing layers
      layerGroupRef.current?.clearLayers();
      predLayerRef.current?.clearLayers();
      if (heatLayerRef.current) {
        map.removeLayer(heatLayerRef.current);
        heatLayerRef.current = null;
      }

      const maxCount = Math.max(...hotspots.map(h => h.violation_count), 1);

      // ── Heatmap layer ──────────────────────────────────────────────────────
      if (activeLayer === 'heatmap' || activeLayer === 'all') {
        try {
          // Try to load leaflet.heat
          const heatPoints = hotspots.map(h => [
            h.lat, h.lng, h.violation_count / maxCount
          ]);

          // Dynamically load leaflet.heat from CDN
          if (!(L as any).heatLayer) {
            await new Promise<void>((resolve, reject) => {
              const s = document.createElement('script');
              s.src = 'https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js';
              s.onload = () => resolve();
              s.onerror = () => reject();
              document.head.appendChild(s);
            });
          }

          if ((L as any).heatLayer) {
            heatLayerRef.current = (L as any).heatLayer(heatPoints, {
              radius: 35,
              blur: 25,
              maxZoom: 15,
              max: 1.0,
              gradient: {
                0.0: '#34c759',
                0.3: '#f5c400',
                0.6: '#ff8c00',
                1.0: '#ff2d55',
              },
            }).addTo(map);
          }
        } catch {
          // Fallback: draw circles as heatmap approximation
          hotspots.forEach(h => {
            const color = severityToHex(h.severity_label);
            const norm  = h.violation_count / maxCount;
            L.circle([h.lat, h.lng], {
              radius: 300 + norm * 700,
              color: 'transparent',
              fillColor: color,
              fillOpacity: 0.08 + norm * 0.22,
            }).addTo(layerGroupRef.current);
          });
        }
      }

      // ── Hotspot markers ────────────────────────────────────────────────────
      if (activeLayer === 'markers' || activeLayer === 'all' || activeLayer === 'heatmap') {
        hotspots.forEach(h => {
          const color  = severityToHex(h.severity_label);
          const norm   = h.violation_count / maxCount;
          const radius = 6 + norm * 14;

          // Outer pulse ring
          const pulseRing = L.circleMarker([h.lat, h.lng], {
            radius: radius * 2.2,
            color,
            fillColor: color,
            fillOpacity: 0.1,
            weight: 1,
            opacity: 0.4,
            className: 'hotspot-pulse-ring',
          }).addTo(layerGroupRef.current);

          // Main dot
          const marker = L.circleMarker([h.lat, h.lng], {
            radius,
            color: '#ffffff',
            fillColor: color,
            fillOpacity: 0.92,
            weight: 1.5,
          }).addTo(layerGroupRef.current);

          // Popup
          const popup = L.popup({ className: 'btp-popup', maxWidth: 260 })
            .setContent(buildPopupHTML(h));
          marker.bindPopup(popup);

          // Tooltip (on hover)
          marker.bindTooltip(
            `<div style="background:#0f1f3a;color:#e8f4fd;border:1px solid rgba(0,212,255,0.3);
              border-radius:5px;padding:4px 9px;font-size:10px;font-weight:600;white-space:nowrap;">
              ${h.name} · Risk ${h.risk_score}
            </div>`,
            { className: 'btp-tooltip', direction: 'top', offset: [0, -radius] }
          );

          marker.on('click', () => {
            onHotspotClick?.(h);
          });

          // Label for top hotspots
          if (norm > 0.5) {
            L.tooltip({
              permanent: true,
              direction: 'top',
              offset: [0, -(radius + 4)],
              className: 'btp-label',
            })
              .setContent(`<span style="font-size:9px;color:${color};font-weight:700;
                background:rgba(6,12,24,0.8);padding:1px 5px;border-radius:3px;">
                ${h.name.slice(0, 12)}
              </span>`)
              .setLatLng([h.lat, h.lng])
              .addTo(layerGroupRef.current);
          }
        });
      }

      // ── Prediction layer ───────────────────────────────────────────────────
      if (activeLayer === 'predictions' || activeLayer === 'all') {
        predictions.slice(0, 12).forEach(p => {
          const color = severityToHex(p.predicted_severity);

          // Dashed circle
          const circle = L.circle([p.lat, p.lng], {
            radius: 400,
            color: '#a78bfa',
            fillColor: '#a78bfa',
            fillOpacity: 0.08,
            weight: 1.5,
            dashArray: '6 8',
          }).addTo(predLayerRef.current);

          // Prediction marker
          const icon = L.divIcon({
            html: `<div style="
              width:22px;height:22px;border-radius:50%;
              background:rgba(167,139,250,0.2);
              border:2px solid #a78bfa;
              display:flex;align-items:center;justify-content:center;
              font-size:11px;
            ">🔮</div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            className: '',
          });

          const marker = L.marker([p.lat, p.lng], { icon })
            .addTo(predLayerRef.current);

          marker.bindPopup(
            L.popup({ className: 'btp-popup', maxWidth: 240 })
              .setContent(buildPredictionPopupHTML(p))
          );
        });
      }

      // ── Enforcement zone rectangles (critical zones) ───────────────────────
      if (activeLayer === 'all') {
        hotspots
          .filter(h => h.enforcement_priority === 'IMMEDIATE')
          .forEach(h => {
            const delta = 0.008;
            L.rectangle(
              [[h.lat - delta, h.lng - delta], [h.lat + delta, h.lng + delta]],
              {
                color: '#ff2d55',
                fillColor: '#ff2d55',
                fillOpacity: 0.04,
                weight: 1,
                dashArray: '4 6',
              }
            ).addTo(layerGroupRef.current)
              .bindTooltip(
                `<span style="font-size:9px;color:#ff2d55;background:rgba(6,12,24,0.9);padding:2px 6px;border-radius:3px;">
                  🚨 ENFORCEMENT ZONE
                </span>`,
                { className: 'btp-tooltip', sticky: true }
              );
          });
      }
    });
  }, [mapReady, hotspots, predictions, activeLayer]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={mapRef} style={{ width: '100%', height: '100%' }} />

      {/* Map attribution overlay */}
      <div style={{
        position: 'absolute', bottom: 30, left: 8, zIndex: 1000,
        background: 'rgba(6,12,24,0.75)', border: '1px solid var(--border)',
        borderRadius: 4, padding: '4px 8px', fontSize: 9, color: 'var(--text-muted)',
        pointerEvents: 'none',
      }}>
        🗺 OpenStreetMap · No API key required
      </div>
    </div>
  );
}
