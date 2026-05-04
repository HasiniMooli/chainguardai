import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';

const CustodyTransfer = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [evidenceList, setEvidenceList] = useState([]);
  const [users, setUsers] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [toast, setToast] = useState(null);

  const [form, setForm] = useState({
    evidence_id: searchParams.get('evidence_id') || '',
    to_user: '',
    transfer_reason: '',
    location: '',
    notes: ''
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Fetch evidence WHERE current user is the holder + all active users
  useEffect(() => {
    const fetchData = async () => {
      setLoadingData(true);
      setFetchError('');
      try {
        // Fetch evidence held by current user
        const evRes = await api.get('/evidence?limit=200');
        const allEvidence = evRes.data.evidence || [];

        // Filter to only evidence the current user currently holds
        // (admins can transfer any; officers only what they hold)
        const myEvidence = user?.role === 'admin'
          ? allEvidence
          : allEvidence.filter(e => e.current_holder === user?.id);

        setEvidenceList(myEvidence);

        // If came from evidence detail page, check that evidence is in the list
        const preselected = searchParams.get('evidence_id');
        if (preselected && myEvidence.length > 0) {
          const found = myEvidence.find(e => e.id === preselected);
          if (!found && user?.role !== 'admin') {
            setFetchError('You are not the current holder of the pre-selected evidence.');
          }
        }

        // Fetch active users (works for all roles via /active-users endpoint)
        const usersRes = await api.get('/auth/active-users');
        setUsers(usersRes.data || []);
      } catch (err) {
        console.error('Fetch error:', err);
        setFetchError('Failed to load data. Please refresh the page.');
      } finally {
        setLoadingData(false);
      }
    };
    fetchData();
  }, [user, searchParams]);

  const selectedEvidence = evidenceList.find(e => e.id === form.evidence_id) || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.evidence_id) return showToast('Please select an evidence item', 'error');
    if (!form.to_user) return showToast('Please select a recipient', 'error');
    if (!form.transfer_reason.trim()) return showToast('Transfer reason is required', 'error');

    setLoadingSubmit(true);
    try {
      await api.post(`/evidence/${form.evidence_id}/transfer`, {
        to_user: form.to_user,
        transfer_reason: form.transfer_reason,
        location: form.location,
        notes: form.notes
      });
      showToast('Custody transferred successfully!');
      setTimeout(() => navigate(`/evidence/${form.evidence_id}`), 1500);
    } catch (err) {
      showToast(err.response?.data?.error || 'Transfer failed', 'error');
    } finally {
      setLoadingSubmit(false);
    }
  };

  const getIntegrityColor = (score) => {
    if (score >= 70) return 'var(--green)';
    if (score >= 40) return 'var(--yellow)';
    return 'var(--red)';
  };

  return (
    <div>
      {toast && (
        <div className={`toast toast-${toast.type}`}>{toast.msg}</div>
      )}

      <div className="page-header">
        <div>
          <div className="page-title">⬢ Custody Transfer</div>
          <div className="page-subtitle">Transfer evidence custody with full validation and audit logging</div>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate('/evidence')}>← Back</button>
      </div>

      <div className="page-content">
        {loadingData ? (
          <div className="loading"><div className="spinner" /></div>
        ) : fetchError ? (
          <div style={{
            background: 'rgba(255,64,96,0.1)', border: '1px solid rgba(255,64,96,0.3)',
            color: 'var(--red)', padding: '16px', borderRadius: 'var(--radius)',
            marginBottom: '20px'
          }}>
            ⚠ {fetchError}
          </div>
        ) : null}

        {!loadingData && (
          <div className="grid-2">
            {/* ── Form ── */}
            <div className="card">
              <div className="card-header"><div className="card-title">Transfer Details</div></div>

              <form onSubmit={handleSubmit}>
                {/* Evidence selector */}
                <div className="form-group">
                  <label className="form-label">
                    Evidence you currently hold *
                    {evidenceList.length === 0 && (
                      <span style={{ color: 'var(--red)', marginLeft: '8px', textTransform: 'none', fontSize: '11px' }}>
                        (no evidence in your custody)
                      </span>
                    )}
                  </label>

                  {evidenceList.length === 0 ? (
                    <div style={{
                      padding: '20px', textAlign: 'center',
                      background: 'var(--bg-secondary)', borderRadius: 'var(--radius)',
                      border: '1px dashed var(--border)', color: 'var(--text-muted)', fontSize: '13px'
                    }}>
                      <div style={{ fontSize: '24px', marginBottom: '8px' }}>⬡</div>
                      No evidence is currently in your custody.
                      <br />
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ marginTop: '12px' }}
                        onClick={() => navigate('/evidence')}
                      >
                        View All Evidence →
                      </button>
                    </div>
                  ) : (
                    <select
                      className="form-control"
                      value={form.evidence_id}
                      onChange={e => setForm(f => ({ ...f, evidence_id: e.target.value, to_user: '' }))}
                      required
                    >
                      <option value="">-- Select Evidence --</option>
                      {evidenceList.map(e => (
                        <option key={e.id} value={e.id}>
                          {e.evidence_code} — {e.title}
                          {e.status === 'flagged' ? ' ⚠' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Recipient selector */}
                <div className="form-group">
                  <label className="form-label">
                    Transfer To *
                    <span style={{ color: 'var(--text-muted)', marginLeft: '6px', textTransform: 'none', fontSize: '11px' }}>
                      ({users.length} active users available)
                    </span>
                  </label>
                  <select
                    className="form-control"
                    value={form.to_user}
                    onChange={e => setForm(f => ({ ...f, to_user: e.target.value }))}
                    required
                    disabled={!form.evidence_id}
                  >
                    <option value="">-- Select Recipient --</option>
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} · {u.role}{u.badge_number ? ` · ${u.badge_number}` : ''}{u.department ? ` · ${u.department}` : ''}
                      </option>
                    ))}
                  </select>
                  {!form.evidence_id && (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Select evidence first
                    </div>
                  )}
                </div>

                {/* Reason */}
                <div className="form-group">
                  <label className="form-label">Transfer Reason *</label>
                  <textarea
                    className="form-control"
                    placeholder="Explain why this custody transfer is necessary..."
                    rows={3}
                    value={form.transfer_reason}
                    onChange={e => setForm(f => ({ ...f, transfer_reason: e.target.value }))}
                    required
                    style={{ resize: 'vertical' }}
                  />
                </div>

                {/* Location */}
                <div className="form-group">
                  <label className="form-label">Location <span style={{ color: 'var(--text-muted)' }}>(optional)</span></label>
                  <input
                    className="form-control"
                    placeholder="e.g. Evidence Room B, Forensics Lab 3"
                    value={form.location}
                    onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                  />
                </div>

                {/* Notes */}
                <div className="form-group">
                  <label className="form-label">Notes <span style={{ color: 'var(--text-muted)' }}>(optional)</span></label>
                  <textarea
                    className="form-control"
                    placeholder="Additional notes or instructions for the recipient..."
                    rows={2}
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
                  disabled={loadingSubmit || evidenceList.length === 0 || !form.evidence_id || !form.to_user}
                >
                  {loadingSubmit ? '⟳ Processing Transfer...' : '⬢ Execute Custody Transfer'}
                </button>
              </form>
            </div>

            {/* ── Right panel ── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

              {/* Selected evidence preview */}
              {selectedEvidence ? (
                <div className="card" style={{
                  border: selectedEvidence.status === 'flagged'
                    ? '1px solid rgba(255,64,96,0.4)' : '1px solid var(--border)'
                }}>
                  <div className="card-header">
                    <div className="card-title">Selected Evidence</div>
                    <span className={`badge badge-${selectedEvidence.status}`}>{selectedEvidence.status}</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                    {[
                      ['Code', <span className="hash-display" style={{ padding: '2px 8px', fontSize: '11px' }}>{selectedEvidence.evidence_code}</span>],
                      ['Title', selectedEvidence.title],
                      ['Case #', selectedEvidence.case_number || '—'],
                      ['Current Holder', selectedEvidence.holder_name],
                      ['Department', selectedEvidence.holder_department || '—'],
                      ['Transfers So Far', selectedEvidence.custody_transfers || 0],
                    ].map(([label, value]) => (
                      <div key={label} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <span style={{ color: 'var(--text-muted)', minWidth: '120px', flexShrink: 0 }}>{label}</span>
                        <span style={{ color: 'var(--text-primary)' }}>{value}</span>
                      </div>
                    ))}

                    {/* Integrity score bar */}
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <span style={{ color: 'var(--text-muted)', minWidth: '120px' }}>Integrity</span>
                      <div style={{ flex: 1, height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%',
                          width: `${selectedEvidence.integrity_score}%`,
                          background: getIntegrityColor(selectedEvidence.integrity_score),
                          borderRadius: '3px'
                        }} />
                      </div>
                      <span style={{
                        color: getIntegrityColor(selectedEvidence.integrity_score),
                        fontWeight: 700, fontSize: '13px', minWidth: '36px'
                      }}>
                        {selectedEvidence.integrity_score}/100
                      </span>
                    </div>
                  </div>

                  {selectedEvidence.status === 'flagged' && (
                    <div style={{
                      marginTop: '12px', padding: '10px 12px',
                      background: 'rgba(255,64,96,0.1)', borderRadius: 'var(--radius)',
                      color: 'var(--red)', fontSize: '12px'
                    }}>
                      ⚠ This evidence is flagged. Transfer will be logged with extra scrutiny.
                    </div>
                  )}
                </div>
              ) : (
                <div className="card" style={{ borderStyle: 'dashed' }}>
                  <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: '32px', marginBottom: '8px' }}>⬡</div>
                    <div style={{ fontSize: '13px' }}>Select evidence to see details</div>
                  </div>
                </div>
              )}

              {/* Validation rules */}
              <div className="card">
                <div className="card-header"><div className="card-title">Validation Rules</div></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                  {[
                    { icon: '✓', text: 'You must be the current holder to transfer', color: 'var(--green)' },
                    { icon: '✓', text: 'Recipient must be an active verified user', color: 'var(--green)' },
                    { icon: '✗', text: 'Self-transfer is not allowed', color: 'var(--red)' },
                    { icon: '⚠', text: 'Transfers 11PM–6AM flagged as unusual hours', color: 'var(--yellow)' },
                    { icon: '⚠', text: '3+ transfers/hour flagged as rapid transfer', color: 'var(--yellow)' },
                    { icon: '⚠', text: 'No transfer in 30+ days flagged as long delay', color: 'var(--yellow)' },
                    { icon: '≡', text: 'All transfers are permanently logged', color: 'var(--accent)' },
                  ].map(({ icon, text, color }) => (
                    <div key={text} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <span style={{ color, fontSize: '15px', minWidth: '18px', marginTop: '1px' }}>{icon}</span>
                      <span style={{ color: 'var(--text-secondary)' }}>{text}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick stats */}
              <div className="card">
                <div className="card-header"><div className="card-title">Your Custody</div></div>
                <div style={{ display: 'flex', gap: '20px' }}>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--accent)', fontFamily: 'var(--font-display)' }}>
                      {evidenceList.length}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Items in your custody
                    </div>
                  </div>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--red)', fontFamily: 'var(--font-display)' }}>
                      {evidenceList.filter(e => e.status === 'flagged').length}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Flagged items
                    </div>
                  </div>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-secondary)', fontFamily: 'var(--font-display)' }}>
                      {users.length}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Available recipients
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CustodyTransfer;
