import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

const Anomalies = () => {
  const { user } = useAuth();
  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('false'); // 'false' = open, 'true' = resolved, '' = all
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchAnomalies = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== '') params.set('resolved', filter);
      const res = await api.get(`/dashboard/anomalies?${params}`);
      setAnomalies(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAnomalies(); }, [filter]);

  const resolve = async (id) => {
    try {
      await api.put(`/dashboard/anomalies/${id}/resolve`);
      showToast('Anomaly resolved');
      fetchAnomalies();
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to resolve', 'error');
    }
  };

  const severityBars = (n) => (
    <div style={{ display: 'flex', gap: '3px', alignItems: 'center' }}>
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} style={{
          width: '10px', height: '10px', borderRadius: '2px',
          background: i <= n
            ? n >= 4 ? 'var(--red)' : n >= 3 ? 'var(--yellow)' : 'var(--accent)'
            : 'var(--border)'
        }} />
      ))}
      <span style={{ marginLeft: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>{n}/5</span>
    </div>
  );

  const anomalyLabel = {
    unusual_hours: { icon: '🌙', label: 'Unusual Hours', color: 'var(--yellow)' },
    rapid_transfer: { icon: '⚡', label: 'Rapid Transfer', color: 'var(--red)' },
    long_delay: { icon: '⏳', label: 'Long Delay', color: 'var(--yellow)' },
    unauthorized_action: { icon: '🚨', label: 'Unauthorized Action', color: 'var(--red)' },
  };

  const open = anomalies.filter(a => !a.resolved).length;
  const resolved = anomalies.filter(a => a.resolved).length;

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <div className="page-header">
        <div>
          <div className="page-title">◉ Anomaly Detection</div>
          <div className="page-subtitle">Rule-based heuristic anomaly monitoring</div>
        </div>
      </div>

      <div className="page-content">
        {/* Summary */}
        <div className="stats-grid" style={{ marginBottom: '20px' }}>
          <div className="stat-card">
            <div className="stat-label">Open Anomalies</div>
            <div className="stat-value red">{open}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Resolved</div>
            <div className="stat-value green">{resolved}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Detected</div>
            <div className="stat-value">{open + resolved}</div>
          </div>
        </div>

        {/* Detection Rules Info */}
        <div className="card" style={{ marginBottom: '20px' }}>
          <div className="card-header"><div className="card-title">Active Detection Rules</div></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {Object.entries(anomalyLabel).map(([key, { icon, label, color }]) => (
              <div key={key} style={{
                padding: '12px', background: 'var(--bg-secondary)',
                border: `1px solid ${color}30`, borderRadius: 'var(--radius)'
              }}>
                <div style={{ fontSize: '20px', marginBottom: '6px' }}>{icon}</div>
                <div style={{ color, fontWeight: 600, fontSize: '13px' }}>{label}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {key === 'unusual_hours' && 'Activity before 6AM or after 11PM'}
                  {key === 'rapid_transfer' && '3+ transfers in 1 hour (ping-pong)'}
                  {key === 'long_delay' && 'No transfer for 30+ days'}
                  {key === 'unauthorized_action' && 'Failed logins, hash mismatch'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Filter */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
          {[['false', 'Open'], ['true', 'Resolved'], ['', 'All']].map(([val, label]) => (
            <button
              key={val}
              className={`btn ${filter === val ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setFilter(val)}
            >{label}</button>
          ))}
        </div>

        {/* Anomalies Table */}
        <div className="card">
          {loading ? (
            <div className="loading"><div className="spinner" /></div>
          ) : anomalies.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontSize: '40px', color: 'var(--green)' }}>✓</div>
              <div className="empty-text" style={{ color: 'var(--green)', marginTop: '12px' }}>No anomalies found</div>
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Evidence</th>
                    <th>User</th>
                    <th>Description</th>
                    <th>Severity</th>
                    <th>Detected</th>
                    <th>Status</th>
                    {['admin', 'analyst'].includes(user?.role) && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {anomalies.map(a => {
                    const info = anomalyLabel[a.anomaly_type] || {};
                    return (
                      <tr key={a.id}>
                        <td>
                          <span style={{ color: info.color || 'var(--text-muted)', fontWeight: 600, fontSize: '13px' }}>
                            {info.icon} {info.label || a.anomaly_type}
                          </span>
                        </td>
                        <td>
                          {a.evidence_code
                            ? <span className="hash-display" style={{ padding: '2px 8px', fontSize: '11px' }}>{a.evidence_code}</span>
                            : '—'}
                        </td>
                        <td style={{ color: 'var(--text-primary)' }}>{a.user_name || '—'}</td>
                        <td style={{ fontSize: '12px', maxWidth: '250px', color: 'var(--text-secondary)' }}>
                          {a.description}
                        </td>
                        <td>{severityBars(a.severity)}</td>
                        <td style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {new Date(a.detected_at).toLocaleString()}
                        </td>
                        <td>
                          {a.resolved
                            ? <span className="badge badge-verified">Resolved</span>
                            : <span className="badge badge-flagged">Open</span>}
                        </td>
                        {['admin', 'analyst'].includes(user?.role) && (
                          <td>
                            {!a.resolved && (
                              <button className="btn btn-outline btn-sm" onClick={() => resolve(a.id)}>
                                ✓ Resolve
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Anomalies;
