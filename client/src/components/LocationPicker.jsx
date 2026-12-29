import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { DEFAULT_CENTER } from './leafletFix.js';

function ClickHandler({ onChange }) {
  useMapEvents({
    click(event) {
      onChange({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

export default function LocationPicker({ latitude, longitude, onChange, heightClass = 'rw-map-box' }) {
  const hasPin = latitude != null && longitude != null && !Number.isNaN(Number(latitude)) && !Number.isNaN(Number(longitude));
  const center = hasPin ? [Number(latitude), Number(longitude)] : DEFAULT_CENTER;

  return (
    <div>
      <div className={heightClass}>
        <MapContainer center={center} zoom={12} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onChange={onChange} />
          {hasPin && <Marker position={[Number(latitude), Number(longitude)]} />}
        </MapContainer>
      </div>
      <div className="form-text mt-1">
        Click anywhere on the map to drop your pin. No address lookup service required.
        {hasPin && (
          <span className="ms-2 fw-semibold text-dark">
            Pin: {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}
          </span>
        )}
      </div>
    </div>
  );
}
