import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';

const EvidenceList = () => {
  const [evidence, setEvidence] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const navigate = useNavigate();

  const fetchEvidence = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: 20 });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const res = await api.get(`/evidence?${params}`);
      setEvidence(res.data.evidence);
      setTotal(res.data.total);
      setPages(res.data.pages);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => { fetchEvidence(); }, [fetchEvidence]);

  const getIntegrityColor = (score) => {
    if (score >= 70) return 'var(--green)';
    if (score >= 40) return 'var(--yellow)';
    return 'var(--red)';
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">⬡ Evidence Registry</div>
          <div className="page-subtitle">{total} total records</div>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/upload')}>
          ⬆ Upload Evidence
        </button>
      </div>

      <div className="page-content">
        {/* Search & Filters */}
        <div className="card" style={{ marginBottom: '20px' }}>
          <div className="search-bar">
            <div className="search-input-wrap" style={{ flex: 2 }}>
              <span className="search-icon">⌕</span>
              <input
                className="form-control search-input"
                placeholder="Search by code, title, case number..."
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <select
              className="form-control"
              style={{ width: '160px' }}
              value={status}
              onChange={e => { setStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="transferred">Transferred</option>
              <option value="verified">Verified</option>
              <option value="flagged">Flagged</option>
              <option value="closed">Closed</option>
            </select>
            <button className="btn btn-ghost" onClick={() => { setSearch(''); setStatus(''); setPage(1); }}>
              Clear
            </button>
          </div>
        </div>

        {/* Evidence Table */}
        <div className="card">
          {loading ? (
            <div className="loading"><div className="spinner" /></div>
          ) : evidence.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">⬡</div>
              <div className="empty-text">No evidence found</div>
            </div>
          ) : (
            <>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Evidence Code</th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Current Holder</th>
                      <th>Transfers</th>
                      <th>Anomalies</th>
                      <th>Integrity</th>
                      <th>Uploaded</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evidence.map(e => (
                      <tr key={e.id}>
                        <td>
                          <span className="hash-display">{e.evidence_code}</span>
                        </td>
                        <td>
                          <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{e.title}</div>
                          {e.case_number && (
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Case: {e.case_number}</div>
                          )}
                        </td>
                        <td><span className={`badge badge-${e.status}`}>{e.status}</span></td>
                        <td>
                          <div style={{ color: 'var(--text-primary)' }}>{e.holder_name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{e.holder_department}</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>{e.custody_transfers}</td>
                        <td style={{ textAlign: 'center' }}>
                          {parseInt(e.open_anomalies) > 0 ? (
                            <span style={{ color: 'var(--red)', fontWeight: 700 }}>{e.open_anomalies}</span>
                          ) : (
                            <span style={{ color: 'var(--green)' }}>✓</span>
                          )}
                        </td>
                        <td>
                          <div className="integrity-bar">
                            <div className="integrity-track">
                              <div className="integrity-fill" style={{
                                width: `${e.integrity_score}%`,
                                background: getIntegrityColor(e.integrity_score)
                              }} />
                            </div>
                            <span style={{ color: getIntegrityColor(e.integrity_score), fontWeight: 700, minWidth: '30px', fontSize: '12px' }}>
                              {e.integrity_score}
                            </span>
                          </div>
                        </td>
                        <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {new Date(e.created_at).toLocaleDateString()}
                        </td>
                        <td>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => navigate(`/evidence/${e.id}`)}
                          >
                            View →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pages > 1 && (
                <div className="pagination">
                  <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                    ← Prev
                  </button>
                  <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                    Page {page} of {pages}
                  </span>
                  <button className="btn btn-ghost btn-sm" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}>
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default EvidenceList;
