import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { formatLabel } from '../api.js';
import { DEFAULT_CENTER } from './leafletFix.js';

export const ORG_TYPE_META = {
  orphanage: {
    label: 'Orphanage',
    color: '#b85324',
    pillClass: 'rw-pill-orphanage',
  },
  old_age_home: {
    label: 'Old-Age Home',
    color: '#2d5a8a',
    pillClass: 'rw-pill-old-age',
  },
  community_shelter: {
    label: 'Community Shelter',
    color: '#1f5a45',
    pillClass: 'rw-pill-shelter',
  },
};

function createPinIcon(orgType) {
  const meta = ORG_TYPE_META[orgType] || ORG_TYPE_META.community_shelter;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" aria-hidden="true">
      <path d="M16 1C7.7 1 1 7.7 1 16c0 10.7 15 23 15 23s15-12.3 15-23C31 7.7 24.3 1 16 1z" fill="${meta.color}" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="16" cy="15.5" r="5.5" fill="#FFFFFF"/>
    </svg>
  `;
  return L.divIcon({
    className: 'rw-custom-marker',
    html: svg,
    iconSize: [32, 40],
    iconAnchor: [16, 39],
    popupAnchor: [0, -34],
  });
}

const ICONS_BY_TYPE = {
  orphanage: createPinIcon('orphanage'),
  old_age_home: createPinIcon('old_age_home'),
  community_shelter: createPinIcon('community_shelter'),
};

function FitBoundsHelper({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView([Number(points[0].latitude), Number(points[0].longitude)], 13, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(
      points.map((pt) => [Number(pt.latitude), Number(pt.longitude)])
    );
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14, animate: false });
  }, [map, points]);
  return null;
}

export default function CollectionMap({ points = [], heightClass = 'rw-map-box-lg' }) {
  const center =
    points.length > 0 ? [Number(points[0].latitude), Number(points[0].longitude)] : DEFAULT_CENTER;

  return (
    <div className={heightClass}>
      <MapContainer center={center} zoom={12} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper points={points} />
        {points.map((pt) => {
          const typeKey = pt.organization_type || 'community_shelter';
          const meta = ORG_TYPE_META[typeKey] || ORG_TYPE_META.community_shelter;
          return (
            <Marker
              key={pt.id}
              position={[Number(pt.latitude), Number(pt.longitude)]}
              icon={ICONS_BY_TYPE[typeKey] || ICONS_BY_TYPE.community_shelter}
            >
              <Popup>
                <div style={{ minWidth: 210 }}>
                  <span className={`badge rounded-pill mb-2 px-2 py-1 ${meta.pillClass}`}>
                    {meta.label}
                  </span>
                  <div className="fw-bold">{pt.organization_name}</div>
                  <div className="small text-muted mb-1">{pt.name}</div>
                  <div className="small mb-1">{pt.address}</div>
                  <div className="small mb-1">
                    <strong>Hours:</strong> {pt.hours}
                  </div>
                  {Array.isArray(pt.accepted_conditions) && (
                    <div className="small">
                      <strong>Accepts:</strong> {pt.accepted_conditions.map(formatLabel).join(', ')}
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
