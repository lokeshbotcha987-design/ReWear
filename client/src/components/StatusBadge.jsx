import { formatLabel } from '../api.js';

const STYLE_BY_STATUS = {
  listed: 'bg-secondary-subtle text-secondary-emphasis',
  accepted: 'bg-info-subtle text-info-emphasis',
  collected: 'bg-primary-subtle text-primary-emphasis',
  received: 'bg-warning-subtle text-warning-emphasis',
  inspected: 'bg-warning-subtle text-warning-emphasis',
  sorted: 'bg-success-subtle text-success-emphasis',
  distributed: 'text-bg-success',
  declined: 'bg-danger-subtle text-danger-emphasis',
  cancelled: 'bg-dark-subtle text-dark-emphasis',
  unsuitable: 'bg-danger-subtle text-danger-emphasis',
  pending: 'bg-warning-subtle text-warning-emphasis',
  verified: 'text-bg-success',
  approved: 'text-bg-success',
  rejected: 'text-bg-danger',
  open: 'bg-success-subtle text-success-emphasis',
  fulfilled: 'text-bg-success',
  closed: 'bg-secondary-subtle text-secondary-emphasis',
};

export default function StatusBadge({ status }) {
  const cls = STYLE_BY_STATUS[status] || 'text-bg-secondary';
  return (
    <span className={`badge rounded-pill px-3 py-2 rw-status-badge ${cls}`}>
      <span className="rw-status-dot" aria-hidden="true" />
      <span>{formatLabel(status)}</span>
    </span>
  );
}
