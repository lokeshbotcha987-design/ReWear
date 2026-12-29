import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, formatDateTime } from '../api.js';

export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);

  async function load() {
    try {
      const data = await apiRequest('/api/auth/notifications');
      setItems(data.notifications || []);
    } catch {
      // ignore transient errors
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const unread = items.filter((n) => !n.is_read).length;

  async function markRead(id) {
    try {
      await apiRequest(`/api/auth/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch {
      // ignore
    }
  }

  return (
    <div className="position-relative">
      <button
        type="button"
        className="btn btn-sm btn-outline-secondary rw-touch-btn position-relative d-inline-flex align-items-center gap-1 px-3"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications, no unread alerts'}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span>Alerts</span>
        {unread > 0 && (
          <span
            className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
            role="status"
            aria-atomic="true"
          >
            {unread}
            <span className="visually-hidden"> unread notifications</span>
          </span>
        )}
      </button>

      {open && (
        <div
          className="rw-card position-absolute end-0 mt-2 p-2"
          style={{ width: 320, maxHeight: 360, overflowY: 'auto', zIndex: 1050 }}
          role="region"
          aria-label="Recent notifications"
        >
          <div className="d-flex justify-content-between align-items-center px-2 py-1 border-bottom mb-1">
            <span className="fw-semibold small">Notifications</span>
            <button
              type="button"
              className="btn-close btn-sm"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
            />
          </div>
          {items.length === 0 ? (
            <p className="text-muted small px-2 py-3 mb-0 text-center">No notifications yet.</p>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`p-2 rounded mb-1 ${n.is_read ? 'bg-light' : 'bg-success-subtle'}`}
              >
                <div className="fw-semibold small">{n.title}</div>
                <div className="small text-muted">{n.message}</div>
                <div className="d-flex justify-content-between align-items-center mt-1">
                  <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                    {formatDateTime(n.created_at)}
                  </span>
                  <div className="d-flex gap-2">
                    {n.link_path && (
                      <Link
                        to={n.link_path}
                        className="small fw-semibold text-decoration-none"
                        onClick={() => {
                          markRead(n.id);
                          setOpen(false);
                        }}
                      >
                        Open
                      </Link>
                    )}
                    {!n.is_read && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 small text-decoration-none"
                        onClick={() => markRead(n.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
