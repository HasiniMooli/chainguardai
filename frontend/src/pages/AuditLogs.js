import React, { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ table_name: '', action: '', anomaly: '', date_from: '', date_to: '' });

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 50 });
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
      const res = await api.get(`/dashboard/logs?${params}`);
      setLogs(res.data.logs);
      setTotal(res.data.total);
      setPages(res.data.pages);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleFilterChange = (key, val) => {
    setFilters(f => ({ ...f, [key]: val }));
    setPage(1);
  };

  const anomalyClass = (type) => {
    if (!type || type === 'none') return 'var(--text-muted)';
    if (type === 'rapid_transfer' || type === 'unauthorized_action') return 'var(--red)';
    return 'var(--yellow)';
  };

  const exportCSV = async () => {
    try {
      const params = new URLSearchParams({ format: 'csv' });
      if (filters.date_from) params.set('date_from', filters.date_from);
      if (filters.date_to) params.set('date_to', filters.date_to);
      const res = await api.get(`/dashboard/reports/audit-trail?${params}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `audit-trail-${Date.now()}.csv`; a.click();
    } catch (err) {
      alert('Export failed');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">≡ Audit Logs</div>
          <div className="page-subtitle">{total} total records — Immutable system audit trail</div>
        </div>
        <button className="btn btn-outline" onClick={exportCSV}>⬇ Export CSV</button>
      </div>

      <div className="page-content">
        {/* Filters */}
        <div className="card" style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="form-label">Table</label>
              <select className="form-control" value={filters.table_name} onChange={e => handleFilterChange('table_name', e.target.value)}>
                <option value="">All Tables</option>
                <option value="evidence">Evidence</option>
                <option value="custody_chain">Custody Chain</option>
                <option value="users">Users</option>
              </select>
            </div>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label className="form-label">Action</label>
              <select className="form-control" value={filters.action} onChange={e => handleFilterChange('action', e.target.value)}>
                <option value="">All Actions</option>
                <option value="INSERT">INSERT</option>
                <option value="UPDATE">UPDATE</option>
                <option value="VERIFY">VERIFY</option>
                <option value="FAILED_LOGIN">FAILED LOGIN</option>
              </select>
            </div>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="form-label">Anomaly</label>
              <select className="form-control" value={filters.anomaly} onChange={e => handleFilterChange('anomaly', e.target.value)}>
                <option value="">All</option>
                <option value="unusual_hours">Unusual Hours</option>
                <option value="rapid_transfer">Rapid Transfer</option>
                <option value="long_delay">Long Delay</option>
                <option value="unauthorized_action">Unauthorized</option>
              </select>
            </div>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="form-label">From Date</label>
              <input type="date" className="form-control" value={filters.date_from} onChange={e => handleFilterChange('date_from', e.target.value)} />
            </div>
            <div style={{ flex: 1, minWidth: '140px' }}>
              <label className="form-label">To Date</label>
              <input type="date" className="form-control" value={filters.date_to} onChange={e => handleFilterChange('date_to', e.target.value)} />
            </div>
            <button className="btn btn-ghost" onClick={() => { setFilters({ table_name: '', action: '', anomaly: '', date_from: '', date_to: '' }); setPage(1); }}>
              Clear
            </button>
          </div>
        </div>

        {/* Logs Table */}
        <div className="card">
          {loading ? (
            <div className="loading"><div className="spinner" /></div>
          ) : logs.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">≡</div>
              <div className="empty-text">No logs found</div>
            </div>
          ) : (
            <>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Table</th>
                      <th>Action</th>
                      <th>User</th>
                      <th>Role</th>
                      <th>Anomaly</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map(log => (
                      <tr key={log.id} style={{
                        background: log.anomaly_detected !== 'none'
                          ? 'rgba(255,64,96,0.03)' : undefined
                      }}>
                        <td style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td>
                          <span style={{
                            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                            padding: '2px 8px', borderRadius: '4px', fontSize: '11px',
                            fontFamily: 'var(--font-mono)'
                          }}>{log.table_name}</span>
                        </td>
                        <td>
                          <span style={{
                            color: log.action === 'INSERT' ? 'var(--green)'
                              : log.action === 'UPDATE' ? 'var(--yellow)'
                              : log.action === 'VERIFY' ? 'var(--accent)'
                              : 'var(--red)',
                            fontWeight: 600, fontSize: '12px'
                          }}>{log.action}</span>
                        </td>
                        <td style={{ color: 'var(--text-primary)' }}>{log.user_name || '—'}</td>
                        <td>
                          {log.user_role && (
                            <span className={`badge badge-${log.user_role}`}>{log.user_role}</span>
                          )}
                        </td>
                        <td>
                          <span style={{ color: anomalyClass(log.anomaly_detected), fontSize: '12px' }}>
                            {log.anomaly_detected === 'none' ? '—' : `⚠ ${log.anomaly_detected}`}
                          </span>
                        </td>
                        <td style={{ fontSize: '11px', color: 'var(--text-muted)', maxWidth: '200px' }}>
                          {log.anomaly_details
                            ? <span style={{ color: 'var(--red)' }}>{log.anomaly_details.slice(0, 60)}...</span>
                            : log.new_values
                              ? JSON.stringify(log.new_values).slice(0, 60) + '...'
                              : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {pages > 1 && (
                <div className="pagination">
                  <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>← Prev</button>
                  <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Page {page} of {pages}</span>
                  <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}>Next →</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuditLogs;
