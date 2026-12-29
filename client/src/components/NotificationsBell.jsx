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
        className="btn btn-sm btn-outline-secondary position-relative"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
      >
        Alerts
        {unread > 0 && (
          <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="rw-card position-absolute end-0 mt-2 p-2"
          style={{ width: 320, maxHeight: 360, overflowY: 'auto', zIndex: 1050 }}
        >
          <div className="d-flex justify-content-between align-items-center px-2 py-1 border-bottom mb-1">
            <span className="fw-semibold small">Notifications</span>
            <button type="button" className="btn-close btn-sm" onClick={() => setOpen(false)} />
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
                  <span className="text-muted" style={{ fontSize: '0.72rem' }}>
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
