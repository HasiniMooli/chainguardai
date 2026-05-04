import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';

const Notifications = () => {
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetch = async () => {
    try {
      const res = await api.get('/dashboard/notifications');
      setData(res.data);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetch(); }, []);

  const markAllRead = async () => {
    await api.put('/dashboard/notifications/read-all');
    fetch();
  };

  const markRead = async (id) => {
    await api.put(`/dashboard/notifications/${id}/read`);
    fetch();
  };

  const typeConfig = {
    assignment: { icon: '⬡', color: 'var(--accent)' },
    transfer: { icon: '⬢', color: 'var(--yellow)' },
    suspicious: { icon: '⚠', color: 'var(--red)' },
    verification: { icon: '✓', color: 'var(--green)' },
    alert: { icon: '🚨', color: 'var(--red)' },
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">◇ Notifications</div>
          <div className="page-subtitle">{data.unread} unread messages</div>
        </div>
        {data.unread > 0 && (
          <button className="btn btn-outline" onClick={markAllRead}>✓ Mark All Read</button>
        )}
      </div>

      <div className="page-content">
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
          {loading ? (
            <div className="loading"><div className="spinner" /></div>
          ) : data.notifications.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">◇</div>
                <div className="empty-text">No notifications yet</div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.notifications.map(n => {
                const cfg = typeConfig[n.type] || { icon: '◇', color: 'var(--text-muted)' };
                return (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex', gap: '14px', alignItems: 'flex-start',
                      padding: '16px',
                      background: !n.is_read ? 'rgba(0,212,255,0.05)' : 'var(--bg-card)',
                      border: `1px solid ${!n.is_read ? 'rgba(0,212,255,0.2)' : 'var(--border)'}`,
                      borderRadius: 'var(--radius)',
                      cursor: 'pointer',
                      transition: 'all 0.15s'
                    }}
                    onClick={() => {
                      if (!n.is_read) markRead(n.id);
                      if (n.related_evidence_id) navigate(`/evidence/${n.related_evidence_id}`);
                    }}
                  >
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '50%', flexShrink: 0,
                      background: `${cfg.color}20`, border: `1px solid ${cfg.color}40`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '18px'
                    }}>{cfg.icon}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ fontWeight: 600, color: !n.is_read ? 'var(--text-primary)' : 'var(--text-secondary)', marginBottom: '4px' }}>
                          {n.title}
                          {!n.is_read && (
                            <span style={{
                              marginLeft: '8px', width: '7px', height: '7px',
                              borderRadius: '50%', background: 'var(--accent)',
                              display: 'inline-block'
                            }} />
                          )}
                        </div>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', marginLeft: '16px' }}>
                          {new Date(n.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                        {n.message}
                      </div>
                      {n.evidence_code && (
                        <div style={{ marginTop: '6px' }}>
                          <span className="hash-display" style={{ padding: '2px 8px', fontSize: '11px' }}>{n.evidence_code}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Notifications;
