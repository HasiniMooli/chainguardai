import React, { useState, useEffect } from 'react';
import api from '../utils/api';

const Dashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard/stats')
      .then(res => setData(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const getIntegrityColor = (score) => {
    if (score >= 70) return 'var(--green)';
    if (score >= 40) return 'var(--yellow)';
    return 'var(--red)';
  };

  const getAnomalyLabel = (type) => {
    const labels = {
      unusual_hours: '🌙 Unusual Hours',
      rapid_transfer: '⚡ Rapid Transfer',
      long_delay: '⏳ Long Delay',
      unauthorized_action: '🚨 Unauthorized',
    };
    return labels[type] || type;
  };

  if (loading) return (
    <div>
      <div className="page-header">
        <div><div className="page-title">Dashboard</div><div className="page-subtitle">System Overview</div></div>
      </div>
      <div className="loading"><div className="spinner" /></div>
    </div>
  );

  const s = data?.stats || {};

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">◈ Dashboard</div>
          <div className="page-subtitle">Real-time evidence & integrity overview</div>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {new Date().toLocaleString()}
        </div>
      </div>

      <div className="page-content">
        {/* Stat cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-icon">⬡</span>
            <div className="stat-label">Total Evidence</div>
            <div className="stat-value">{s.total_evidence || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">◉</span>
            <div className="stat-label">Active Evidence</div>
            <div className="stat-value green">{s.active_evidence || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">⚠</span>
            <div className="stat-label">Flagged Evidence</div>
            <div className="stat-value red">{s.flagged_evidence || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">⬢</span>
            <div className="stat-label">Transfers Today</div>
            <div className="stat-value">{s.transfers_today || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">◉</span>
            <div className="stat-label">Open Anomalies</div>
            <div className="stat-value red">{s.open_anomalies || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">◎</span>
            <div className="stat-label">Active Users</div>
            <div className="stat-value">{s.active_users || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">≡</span>
            <div className="stat-label">Actions Today</div>
            <div className="stat-value">{s.actions_today || 0}</div>
          </div>
          <div className="stat-card">
            <span className="stat-icon">⊛</span>
            <div className="stat-label">Avg. Integrity</div>
            <div className="stat-value" style={{ color: getIntegrityColor(Math.round(s.avg_integrity_score || 0)) }}>
              {Math.round(s.avg_integrity_score || 0)}
            </div>
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: '20px' }}>
          {/* Evidence by Status */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">Evidence by Status</div>
            </div>
            {data?.byStatus?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {data.byStatus.map(s => (
                  <div key={s.status} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '80px', fontSize: '12px' }}>
                      <span className={`badge badge-${s.status}`}>{s.status}</span>
                    </div>
                    <div style={{ flex: 1, height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${(s.count / (data?.stats?.total_evidence || 1)) * 100}%`,
                        background: 'var(--accent)',
                        borderRadius: '3px'
                      }} />
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-primary)', width: '30px', textAlign: 'right' }}>{s.count}</div>
                  </div>
                ))}
              </div>
            ) : <div className="empty-state"><div className="empty-text">No evidence yet</div></div>}
          </div>

          {/* Anomaly Breakdown */}
          <div className="card">
            <div className="card-header">
              <div className="card-title">Open Anomalies</div>
            </div>
            {data?.anomalyBreakdown?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {data.anomalyBreakdown.map(a => (
                  <div key={a.anomaly_type} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={`anomaly-${a.anomaly_type}`} style={{ fontSize: '13px' }}>
                      {getAnomalyLabel(a.anomaly_type)}
                    </span>
                    <span style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border)',
                      padding: '2px 10px',
                      borderRadius: '100px',
                      fontSize: '12px',
                      color: 'var(--text-primary)'
                    }}>{a.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div style={{ fontSize: '32px', color: 'var(--green)' }}>✓</div>
                <div className="empty-text" style={{ color: 'var(--green)', marginTop: '8px' }}>No open anomalies</div>
              </div>
            )}
          </div>
        </div>

        {/* Flagged Evidence */}
        {data?.flaggedEvidence?.length > 0 && (
          <div className="card" style={{ marginBottom: '20px' }}>
            <div className="card-header">
              <div className="card-title">⚠ Low Integrity / Flagged Evidence</div>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Code</th><th>Title</th><th>Status</th><th>Holder</th><th>Integrity Score</th>
                  </tr>
                </thead>
                <tbody>
                  {data.flaggedEvidence.map(e => (
                    <tr key={e.evidence_code}>
                      <td><span className="hash-display">{e.evidence_code}</span></td>
                      <td style={{ color: 'var(--text-primary)' }}>{e.title}</td>
                      <td><span className={`badge badge-${e.status}`}>{e.status}</span></td>
                      <td>{e.holder_name}</td>
                      <td>
                        <div className="integrity-bar">
                          <div className="integrity-track">
                            <div className="integrity-fill" style={{
                              width: `${e.integrity_score}%`,
                              background: getIntegrityColor(e.integrity_score)
                            }} />
                          </div>
                          <span style={{ color: getIntegrityColor(e.integrity_score), fontWeight: 700, minWidth: '35px' }}>
                            {e.integrity_score}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Recent Activity */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">Recent Activity</div>
          </div>
          {data?.recentActivity?.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {data.recentActivity.map(log => (
                <div key={log.id} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '10px 12px',
                  background: 'var(--bg-secondary)',
                  borderRadius: 'var(--radius)',
                  border: log.anomaly_detected !== 'none' ? '1px solid rgba(255,64,96,0.2)' : '1px solid var(--border)'
                }}>
                  <span style={{ fontSize: '18px' }}>
                    {log.action === 'INSERT' ? '＋' : log.action === 'UPDATE' ? '✎' : log.action === 'VERIFY' ? '⬡' : '≡'}
                  </span>
                  <div style={{ flex: 1 }}>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{log.user_name || 'System'}</span>
                    <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>·</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{log.action} on {log.table_name}</span>
                    {log.anomaly_detected !== 'none' && (
                      <span className={`anomaly-${log.anomaly_detected}`} style={{ marginLeft: '8px', fontSize: '11px' }}>
                        ⚠ {log.anomaly_detected}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(log.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-text">No recent activity</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
