import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../utils/api';

const VerifyEvidence = () => {
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef();
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [evidenceId, setEvidenceId] = useState(searchParams.get('evidence_id') || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [evidenceList, setEvidenceList] = useState([]);

  useEffect(() => {
    api.get('/evidence?limit=100')
      .then(res => setEvidenceList(res.data.evidence || []))
      .catch(() => {});
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!file) return alert('Please select a file to verify');
    if (!evidenceId) return alert('Please select or enter an Evidence ID');
    setLoading(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('evidence_file', file);
      fd.append('evidence_id', evidenceId);
      const res = await api.post('/evidence/verify', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setFile(null); setResult(null); };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">⬡ Evidence Verification</div>
          <div className="page-subtitle">Re-upload file to verify SHA-256 hash integrity</div>
        </div>
      </div>

      <div className="page-content">
        {!result ? (
          <div style={{ maxWidth: '700px', margin: '0 auto' }}>
            <div className="card" style={{ marginBottom: '20px' }}>
              <div style={{
                padding: '16px', background: 'rgba(0,212,255,0.05)',
                border: '1px solid rgba(0,212,255,0.2)', borderRadius: 'var(--radius)',
                marginBottom: '20px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.8'
              }}>
                <strong style={{ color: 'var(--accent)' }}>How Verification Works:</strong><br />
                Upload the original file you want to verify. The system will compute its SHA-256 hash and compare it against the stored hash. A mismatch indicates the file has been tampered with or corrupted.
              </div>

              <form onSubmit={handleVerify}>
                <div className="form-group">
                  <label className="form-label">Select Evidence Record *</label>
                  <select
                    className="form-control"
                    value={evidenceId}
                    onChange={e => setEvidenceId(e.target.value)}
                    required
                  >
                    <option value="">-- Select Evidence --</option>
                    {evidenceList.map(e => (
                      <option key={e.id} value={e.id}>
                        {e.evidence_code} — {e.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Upload File for Verification *</label>
                  <div
                    className={`drop-zone ${dragOver ? 'drag-over' : ''}`}
                    onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current.click()}
                    style={{ padding: '32px' }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      style={{ display: 'none' }}
                      onChange={e => setFile(e.target.files[0])}
                    />
                    {file ? (
                      <>
                        <div className="drop-icon">📄</div>
                        <div className="drop-text" style={{ color: 'var(--accent)' }}>{file.name}</div>
                        <div className="drop-hint">{(file.size / 1024).toFixed(1)} KB · Click to change</div>
                      </>
                    ) : (
                      <>
                        <div className="drop-icon">⬆</div>
                        <div className="drop-text">Drop file or click to select</div>
                        <div className="drop-hint">Upload the file to verify its integrity</div>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
                  disabled={loading || !file || !evidenceId}
                >
                  {loading ? '⟳ Computing Hash & Verifying...' : '⬡ Verify Integrity'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Verification Result */
          <div style={{ maxWidth: '700px', margin: '0 auto' }}>
            <div className="card" style={{
              border: result.tampered ? '2px solid var(--red)' : '2px solid var(--green)',
              boxShadow: result.tampered
                ? '0 0 30px rgba(255,64,96,0.2)'
                : '0 0 30px rgba(0,255,157,0.2)'
            }}>
              {/* Result Banner */}
              <div style={{
                textAlign: 'center', padding: '24px',
                background: result.tampered ? 'rgba(255,64,96,0.1)' : 'rgba(0,255,157,0.1)',
                borderRadius: 'var(--radius)', marginBottom: '24px'
              }}>
                <div style={{ fontSize: '48px', marginBottom: '12px' }}>
                  {result.tampered ? '🚨' : '✅'}
                </div>
                <div style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '24px', fontWeight: 800,
                  color: result.tampered ? 'var(--red)' : 'var(--green)'
                }}>
                  {result.tampered ? 'TAMPERED — HASH MISMATCH' : 'VERIFIED — INTEGRITY INTACT'}
                </div>
                <div style={{ color: 'var(--text-muted)', marginTop: '8px', fontSize: '13px' }}>
                  {result.tampered
                    ? 'The file does NOT match the stored hash. Evidence may have been altered.'
                    : 'The file matches the stored hash exactly. Evidence is authentic.'}
                </div>
              </div>

              {/* Hash Comparison */}
              <div style={{ marginBottom: '20px' }}>
                <div className="form-label">Stored Hash (Original)</div>
                <div className="hash-display" style={{ marginBottom: '12px', padding: '12px' }}>
                  {result.stored_hash}
                </div>
                <div className="form-label">Computed Hash (Your File)</div>
                <div className="hash-display" style={{
                  padding: '12px',
                  borderColor: result.tampered ? 'var(--red)' : 'var(--green)',
                  color: result.tampered ? 'var(--red)' : 'var(--green)'
                }}>
                  {result.computed_hash}
                </div>
              </div>

              {/* Details */}
              <div style={{
                background: 'var(--bg-secondary)', borderRadius: 'var(--radius)',
                padding: '16px', fontSize: '13px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Evidence Code</span>
                  <span className="hash-display" style={{ padding: '2px 8px' }}>{result.evidence_code}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Title</span>
                  <span style={{ color: 'var(--text-primary)' }}>{result.title}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Verified At</span>
                  <span style={{ color: 'var(--text-primary)' }}>{new Date(result.verified_at).toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Match</span>
                  <span style={{ color: result.tampered ? 'var(--red)' : 'var(--green)', fontWeight: 700 }}>
                    {result.tampered ? '✗ NO MATCH' : '✓ MATCH'}
                  </span>
                </div>
              </div>

              <div style={{ marginTop: '20px', display: 'flex', gap: '12px' }}>
                <button className="btn btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={reset}>
                  ⟳ Verify Another
                </button>
                <button
                  className="btn btn-outline"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => window.location.href = `/evidence/${result.evidence_id}`}
                >
                  View Evidence →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyEvidence;
