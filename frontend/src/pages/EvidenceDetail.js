import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';

const EvidenceDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    api.get(`/evidence/${id}`)
      .then(res => setData(res.data))
      .catch(() => navigate('/evidence'))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const getIntegrityColor = (score) => {
    if (score >= 70) return 'var(--green)';
    if (score >= 40) return 'var(--yellow)';
    return 'var(--red)';
  };

  if (loading) return <div className="loading"><div className="spinner" /></div>;
  if (!data) return null;

  const { evidence, custodyChain, anomalies, history } = data;

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'custody', label: `Custody Chain (${custodyChain.length})` },
    { id: 'history', label: `History (${history.length})` },
    { id: 'anomalies', label: `Anomalies (${anomalies.length})` },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/evidence')}>← Back</button>
            <div className="page-title">{evidence.evidence_code}</div>
            <span className={`badge badge-${evidence.status}`}>{evidence.status}</span>
          </div>
          <div className="page-subtitle">{evidence.title}</div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-outline" onClick={() => navigate(`/verify?evidence_id=${id}`)}>⬡ Verify</button>
          <button className="btn btn-primary" onClick={() => navigate(`/custody?evidence_id=${id}`)}>⬢ Transfer</button>
        </div>
      </div>

      <div className="page-content">
        {/* Key metrics */}
        <div className="stats-grid" style={{ marginBottom: '20px' }}>
          <div className="stat-card">
            <div className="stat-label">Integrity Score</div>
            <div className="stat-value" style={{ color: getIntegrityColor(evidence.integrity_score) }}>
              {evidence.integrity_score}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Custody Transfers</div>
            <div className="stat-value">{custodyChain.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Open Anomalies</div>
            <div className="stat-value red">{anomalies.filter(a => !a.resolved).length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">History Records</div>
            <div className="stat-value">{history.length}</div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '2px', marginBottom: '16px' }}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              className={`btn ${activeTab === tab.id ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setActiveTab(tab.id)}
            >{tab.label}</button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="grid-2">
            <div className="card">
              <div className="card-header"><div className="card-title">Evidence Details</div></div>
              <table style={{ fontSize: '13px' }}>
                <tbody>
                  {[
                    ['Code', evidence.evidence_code],
                    ['Title', evidence.title],
                    ['Case #', evidence.case_number || '—'],
                    ['File Name', evidence.file_name],
                    ['File Size', `${(evidence.file_size / 1024).toFixed(1)} KB`],
                    ['File Type', evidence.file_type || '—'],
                    ['Status', <span className={`badge badge-${evidence.status}`}>{evidence.status}</span>],
                    ['Uploaded By', evidence.uploader_name],
                    ['Uploaded At', new Date(evidence.created_at).toLocaleString()],
                    ['Current Holder', evidence.holder_name],
                    ['Department', evidence.holder_department || '—'],
                  ].map(([label, value]) => (
                    <tr key={label}>
                      <td style={{ color: 'var(--text-muted)', paddingRight: '20px', paddingTop: '8px', whiteSpace: 'nowrap' }}>{label}</td>
                      <td style={{ color: 'var(--text-primary)', paddingTop: '8px' }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <div className="card-header"><div className="card-title">Cryptographic Hash</div></div>
              <div style={{ marginBottom: '16px' }}>
                <div className="form-label">SHA-256 Hash</div>
                <div className="hash-display" style={{ padding: '12px', fontSize: '12px', wordBreak: 'break-all' }}>
                  {evidence.sha256_hash}
                </div>
              </div>
              <div className="form-label">Description</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.6' }}>
                {evidence.description || 'No description provided.'}
              </div>
              {evidence.tags && evidence.tags.length > 0 && (
                <div style={{ marginTop: '16px' }}>
                  <div className="form-label">Tags</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {evidence.tags.map(tag => (
                      <span key={tag} className="badge badge-active">{tag}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Custody Chain Tab */}
        {activeTab === 'custody' && (
          <div className="card">
            <div className="card-header"><div className="card-title">Chain of Custody</div></div>
            <div className="timeline">
              {custodyChain.map((c, idx) => (
                <div key={c.id} className="timeline-item">
                  <div className={`timeline-dot ${c.anomaly_flag !== 'none' ? 'anomaly' : ''}`}>
                    {idx === 0 ? '⬆' : '⬢'}
                  </div>
                  <div className="timeline-content">
                    <div className="timeline-title">
                      {c.from_name ? `${c.from_name} → ${c.to_name}` : `Initial Upload by ${c.to_name}`}
                    </div>
                    <div className="timeline-meta">
                      {new Date(c.transfer_at).toLocaleString()} · Step #{c.sequence_number}
                      {c.location && ` · ${c.location}`}
                    </div>
                    <div style={{ marginTop: '6px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                      {c.transfer_reason}
                    </div>
                    {c.anomaly_flag !== 'none' && (
                      <div style={{
                        marginTop: '8px', padding: '6px 10px',
                        background: 'rgba(255,64,96,0.1)', borderRadius: 'var(--radius)',
                        color: 'var(--red)', fontSize: '12px'
                      }}>
                        ⚠ Anomaly: {c.anomaly_flag}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* History Tab (SCD Type 2) */}
        {activeTab === 'history' && (
          <div className="card">
            <div className="card-header">
              <div className="card-title">Temporal History (SCD Type 2)</div>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Status</th><th>Holder</th><th>Integrity Score</th><th>Valid From</th><th>Valid To</th><th>Current</th><th>Changed By</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(h => (
                    <tr key={h.id}>
                      <td><span className={`badge badge-${h.status}`}>{h.status}</span></td>
                      <td>{h.changed_by_name}</td>
                      <td style={{ color: getIntegrityColor(h.integrity_score) }}>{h.integrity_score}</td>
                      <td style={{ fontSize: '12px' }}>{new Date(h.valid_from).toLocaleString()}</td>
                      <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {h.valid_to ? new Date(h.valid_to).toLocaleString() : '—'}
                      </td>
                      <td>
                        {h.is_current
                          ? <span className="badge badge-active">Current</span>
                          : <span className="badge badge-closed">Historical</span>}
                      </td>
                      <td>{h.changed_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Anomalies Tab */}
        {activeTab === 'anomalies' && (
          <div className="card">
            <div className="card-header"><div className="card-title">Detected Anomalies</div></div>
            {anomalies.length === 0 ? (
              <div className="empty-state">
                <div style={{ fontSize: '32px', color: 'var(--green)' }}>✓</div>
                <div className="empty-text" style={{ color: 'var(--green)', marginTop: '8px' }}>No anomalies detected</div>
              </div>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Type</th><th>Description</th><th>Severity</th><th>Detected</th><th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalies.map(a => (
                      <tr key={a.id}>
                        <td><span className={`anomaly-${a.anomaly_type}`}>{a.anomaly_type}</span></td>
                        <td style={{ maxWidth: '300px', fontSize: '12px' }}>{a.description}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '2px' }}>
                            {[1,2,3,4,5].map(i => (
                              <div key={i} style={{
                                width: '8px', height: '8px', borderRadius: '50%',
                                background: i <= a.severity ? 'var(--red)' : 'var(--border)'
                              }} />
                            ))}
                          </div>
                        </td>
                        <td style={{ fontSize: '12px' }}>{new Date(a.detected_at).toLocaleString()}</td>
                        <td>
                          {a.resolved
                            ? <span className="badge badge-verified">Resolved</span>
                            : <span className="badge badge-flagged">Open</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default EvidenceDetail;
