import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { formatLabel } from '../api.js';
import { DEFAULT_CENTER } from './leafletFix.js';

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
        {points.map((pt) => (
          <Marker key={pt.id} position={[Number(pt.latitude), Number(pt.longitude)]}>
            <Popup>
              <div style={{ minWidth: 190 }}>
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
        ))}
      </MapContainer>
    </div>
  );
}
