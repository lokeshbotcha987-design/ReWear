import { formatDateTime, formatLabel } from '../api.js';

export default function StatusTimeline({ history = [] }) {
  if (history.length === 0) {
    return <p className="text-muted small mb-0">No status history recorded yet.</p>;
  }

  return (
    <div className="rw-timeline mt-2">
      {history.map((entry) => (
        <div className="rw-timeline-item" key={entry.id}>
          <span className="rw-timeline-dot" />
          <div className="d-flex flex-wrap align-items-baseline gap-2">
            <span className="fw-semibold">{formatLabel(entry.to_status)}</span>
            <span className="badge text-bg-light border small">{formatLabel(entry.changed_by_role)}</span>
            <span className="text-muted small ms-auto">{formatDateTime(entry.changed_at)}</span>
          </div>
          {entry.note && <div className="text-muted small mt-1">{entry.note}</div>}
          {entry.changed_by_name && (
            <div className="text-muted" style={{ fontSize: '0.78rem' }}>
              Updated by {entry.changed_by_name}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
