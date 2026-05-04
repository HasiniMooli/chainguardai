import React, { useState, useEffect } from 'react';
import api from '../utils/api';

const Reports = () => {
  const [reportType, setReportType] = useState('audit');
  const [evidenceId, setEvidenceId] = useState('');
  const [evidenceList, setEvidenceList] = useState([]);
  const [preview, setPreview] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    api.get('/evidence?limit=200')
      .then(res => setEvidenceList(res.data.evidence || []))
      .catch(() => {});
  }, []);

  const loadPreview = async () => {
    setLoading(true);
    try {
      const endpoint = reportType === 'audit' ? '/dashboard/reports/audit-trail' : '/dashboard/reports/custody';
      const params = evidenceId ? `?evidence_id=${evidenceId}` : '';
      const res = await api.get(`${endpoint}${params}`);
      setPreview(Array.isArray(res.data) ? res.data : []);
    } catch {
      showToast('Failed to load report', 'error');
    } finally {
      setLoading(false);
    }
  };

  const downloadCSV = async () => {
    try {
      const endpoint = reportType === 'audit' ? '/dashboard/reports/audit-trail' : '/dashboard/reports/custody';
      const params = new URLSearchParams({ format: 'csv' });
      if (evidenceId) params.set('evidence_id', evidenceId);
      const res = await api.get(`${endpoint}?${params}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chainguard-${reportType}-report-${Date.now()}.csv`;
      a.click();
      showToast('CSV downloaded successfully');
    } catch {
      showToast('Export failed', 'error');
    }
  };

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}
      <div className="page-header">
        <div>
          <div className="page-title">⊞ Reports & Analytics</div>
          <div className="page-subtitle">Generate and export audit trails and custody reports</div>
        </div>
      </div>

      <div className="page-content">
        <div className="grid-2" style={{ marginBottom: '20px' }}>
          {/* Report config */}
          <div className="card">
            <div className="card-header"><div className="card-title">Report Configuration</div></div>

            <div className="form-group">
              <label className="form-label">Report Type</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[
                  { val: 'audit', label: '≡ Audit Trail', desc: 'All system actions and logs' },
                  { val: 'custody', label: '⬢ Custody Chain', desc: 'Full chain of custody records' }
                ].map(({ val, label, desc }) => (
                  <div
                    key={val}
                    onClick={() => setReportType(val)}
                    style={{
                      flex: 1, padding: '14px', borderRadius: 'var(--radius)',
                      border: `1px solid ${reportType === val ? 'var(--accent)' : 'var(--border)'}`,
                      background: reportType === val ? 'var(--accent-glow)' : 'var(--bg-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ color: reportType === val ? 'var(--accent)' : 'var(--text-primary)', fontWeight: 600, marginBottom: '4px' }}>
                      {label}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Filter by Evidence (optional)</label>
              <select
                className="form-control"
                value={evidenceId}
                onChange={e => setEvidenceId(e.target.value)}
              >
                <option value="">All Evidence</option>
                {evidenceList.map(e => (
                  <option key={e.id} value={e.id}>{e.evidence_code} — {e.title}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={loadPreview} disabled={loading}>
                {loading ? '⟳ Loading...' : '⊞ Preview Report'}
              </button>
              <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={downloadCSV}>
                ⬇ Export CSV
              </button>
            </div>
          </div>

          {/* Report info */}
          <div className="card">
            <div className="card-header"><div className="card-title">Report Information</div></div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '2' }}>
              {reportType === 'audit' ? (
                <>
                  <p style={{ marginBottom: '12px' }}><strong style={{ color: 'var(--text-primary)' }}>Audit Trail Report</strong> — A comprehensive, immutable log of every system action.</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {['Timestamp of every action', 'Table and action type', 'User who performed the action', 'Anomaly flags and descriptions', 'Before/after values for changes'].map(t => (
                      <div key={t} style={{ display: 'flex', gap: '8px' }}><span style={{ color: 'var(--accent)' }}>✓</span><span>{t}</span></div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p style={{ marginBottom: '12px' }}><strong style={{ color: 'var(--text-primary)' }}>Chain of Custody Report</strong> — Complete evidence transfer history.</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {['Evidence code and SHA-256 hash', 'Every custody transfer step', 'From/To users with badge numbers', 'Transfer reasons and locations', 'Anomaly flags per transfer', 'Current integrity score'].map(t => (
                      <div key={t} style={{ display: 'flex', gap: '8px' }}><span style={{ color: 'var(--accent)' }}>✓</span><span>{t}</span></div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Preview */}
        {preview.length > 0 && (
          <div className="card">
            <div className="card-header">
              <div className="card-title">Report Preview ({preview.length} records)</div>
              <button className="btn btn-primary btn-sm" onClick={downloadCSV}>⬇ Export CSV</button>
            </div>
            <div className="table-wrapper" style={{ maxHeight: '500px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {reportType === 'audit' ? (
                      <>
                        <th>Timestamp</th><th>Table</th><th>Action</th>
                        <th>User</th><th>Anomaly</th><th>Details</th>
                      </>
                    ) : (
                      <>
                        <th>Evidence Code</th><th>Step</th><th>Transfer Time</th>
                        <th>From</th><th>To</th><th>Reason</th><th>Anomaly</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 100).map((row, idx) => (
                    <tr key={idx}>
                      {reportType === 'audit' ? (
                        <>
                          <td style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>{new Date(row.created_at).toLocaleString()}</td>
                          <td style={{ fontSize: '12px' }}>{row.table_name}</td>
                          <td style={{ fontSize: '12px', color: 'var(--accent)' }}>{row.action}</td>
                          <td>{row.user_name || '—'}</td>
                          <td style={{ color: row.anomaly_detected !== 'none' ? 'var(--red)' : 'var(--text-muted)', fontSize: '12px' }}>
                            {row.anomaly_detected !== 'none' ? `⚠ ${row.anomaly_detected}` : '—'}
                          </td>
                          <td style={{ fontSize: '11px', color: 'var(--text-muted)', maxWidth: '200px' }}>
                            {row.anomaly_details || '—'}
                          </td>
                        </>
                      ) : (
                        <>
                          <td><span className="hash-display" style={{ padding: '2px 8px', fontSize: '11px' }}>{row.evidence_code}</span></td>
                          <td style={{ textAlign: 'center' }}>#{row.sequence_number}</td>
                          <td style={{ fontSize: '11px', whiteSpace: 'nowrap' }}>{new Date(row.transfer_at).toLocaleString()}</td>
                          <td>{row.from_user || 'Initial Upload'}</td>
                          <td style={{ color: 'var(--text-primary)' }}>{row.to_user}</td>
                          <td style={{ fontSize: '12px', maxWidth: '180px' }}>{row.transfer_reason}</td>
                          <td style={{ color: row.anomaly_flag !== 'none' ? 'var(--red)' : 'var(--text-muted)', fontSize: '12px' }}>
                            {row.anomaly_flag !== 'none' ? `⚠ ${row.anomaly_flag}` : '—'}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.length > 100 && (
              <div style={{ textAlign: 'center', padding: '12px', color: 'var(--text-muted)', fontSize: '12px' }}>
                Showing first 100 of {preview.length} records. Export CSV for full data.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;
