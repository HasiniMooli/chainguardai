import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';

const UploadEvidence = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef();
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', case_number: '', tags: '' });
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return showToast('Please select a file to upload', 'error');
    if (!form.title.trim()) return showToast('Title is required', 'error');

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('evidence_file', file);
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('case_number', form.case_number);
      if (form.tags.trim()) {
        fd.append('tags', JSON.stringify(form.tags.split(',').map(t => t.trim()).filter(Boolean)));
      }
      const res = await api.post('/evidence/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showToast(`Evidence ${res.data.evidence.evidence_code} uploaded successfully!`);
      setTimeout(() => navigate(`/evidence/${res.data.evidence.id}`), 1500);
    } catch (err) {
      showToast(err.response?.data?.error || 'Upload failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <div className="page-header">
        <div>
          <div className="page-title">⬆ Upload Evidence</div>
          <div className="page-subtitle">Register new forensic evidence with SHA-256 verification</div>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate('/evidence')}>← Cancel</button>
      </div>

      <div className="page-content">
        <form onSubmit={handleSubmit}>
          <div className="grid-2">
            {/* Left: File Upload */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="card">
                <div className="card-header"><div className="card-title">Evidence File</div></div>

                <div
                  className={`drop-zone ${dragOver ? 'drag-over' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    style={{ display: 'none' }}
                    onChange={e => setFile(e.target.files[0])}
                  />
                  {file ? (
                    <>
                      <div className="drop-icon">📁</div>
                      <div className="drop-text" style={{ color: 'var(--accent)' }}>{file.name}</div>
                      <div className="drop-hint">{(file.size / 1024).toFixed(1)} KB · Click to change</div>
                    </>
                  ) : (
                    <>
                      <div className="drop-icon">⬆</div>
                      <div className="drop-text">Drop file here or click to select</div>
                      <div className="drop-hint">All file types accepted · Max 50MB</div>
                    </>
                  )}
                </div>

                {file && (
                  <div style={{
                    marginTop: '16px', padding: '12px',
                    background: 'var(--bg-secondary)', borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)', fontSize: '12px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>File Name</span>
                      <span style={{ color: 'var(--text-primary)' }}>{file.name}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Size</span>
                      <span style={{ color: 'var(--text-primary)' }}>{(file.size / 1024).toFixed(2)} KB</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Type</span>
                      <span style={{ color: 'var(--text-primary)' }}>{file.type || 'Unknown'}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card-header"><div className="card-title">Security Info</div></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                  {[
                    ['⬡', 'SHA-256 hash generated automatically on upload'],
                    ['⬢', 'Initial custody record created for you as uploader'],
                    ['≡', 'Upload action logged to immutable audit trail'],
                    ['◉', 'Anomaly detection monitoring begins immediately'],
                  ].map(([icon, text]) => (
                    <div key={text} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <span style={{ color: 'var(--accent)', fontSize: '16px' }}>{icon}</span>
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Metadata */}
            <div className="card">
              <div className="card-header"><div className="card-title">Evidence Metadata</div></div>

              <div className="form-group">
                <label className="form-label">Title *</label>
                <input
                  className="form-control"
                  placeholder="Brief title for this evidence"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea
                  className="form-control"
                  placeholder="Detailed description of the evidence..."
                  rows={4}
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Case Number</label>
                <input
                  className="form-control"
                  placeholder="e.g. CASE-2024-001"
                  value={form.case_number}
                  onChange={e => setForm(f => ({ ...f, case_number: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Tags (comma-separated)</label>
                <input
                  className="form-control"
                  placeholder="e.g. digital, photograph, critical"
                  value={form.tags}
                  onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
                />
              </div>

              <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1, justifyContent: 'center', padding: '12px' }}
                  disabled={loading || !file}
                >
                  {loading ? '⟳ Uploading & Hashing...' : '⬆ Upload Evidence'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UploadEvidence;
