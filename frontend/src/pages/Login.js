import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Login = () => {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(form.username, form.password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-primary)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px'
    }}>
      {/* Background grid effect */}
      <div style={{
        position: 'fixed', inset: 0,
        backgroundImage: 'linear-gradient(rgba(0,212,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,255,0.03) 1px, transparent 1px)',
        backgroundSize: '40px 40px',
        pointerEvents: 'none'
      }} />

      <div style={{ width: '100%', maxWidth: '400px', position: 'relative' }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{
            fontSize: '48px', marginBottom: '16px',
            filter: 'drop-shadow(0 0 20px rgba(0,212,255,0.5))'
          }}>⬡</div>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: '28px', fontWeight: 800,
            color: 'var(--accent)',
            letterSpacing: '4px'
          }}>CHAINGUARD AI</div>
          <div style={{
            fontSize: '11px', color: 'var(--text-muted)',
            letterSpacing: '3px', marginTop: '4px', textTransform: 'uppercase'
          }}>Temporal Evidence Integrity System</div>
        </div>

        {/* Login card */}
        <div className="card" style={{
          border: '1px solid var(--border-bright)',
          boxShadow: '0 0 40px rgba(0,0,0,0.5), 0 0 80px rgba(0,212,255,0.05)'
        }}>
          <div style={{
            fontSize: '10px', color: 'var(--text-muted)',
            textTransform: 'uppercase', letterSpacing: '3px',
            marginBottom: '24px', textAlign: 'center'
          }}>
            Authorized Personnel Only
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Username or Email</label>
              <input
                className="form-control"
                type="text"
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                placeholder="Enter your username"
                required
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                className="form-control"
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="Enter your password"
                required
              />
            </div>

            {error && (
              <div style={{
                background: 'rgba(255,64,96,0.1)',
                border: '1px solid rgba(255,64,96,0.3)',
                color: 'var(--red)',
                padding: '10px 14px',
                borderRadius: 'var(--radius)',
                fontSize: '13px',
                marginBottom: '16px'
              }}>
                ⚠ {error}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
              disabled={loading}
            >
              {loading ? '⟳ Authenticating...' : '→ Secure Login'}
            </button>
          </form>

          <div style={{
            marginTop: '24px',
            padding: '12px',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius)',
            fontSize: '11px',
            color: 'var(--text-muted)'
          }}>
            <div style={{ marginBottom: '4px', color: 'var(--text-secondary)', fontWeight: '600' }}>Demo Accounts:</div>
            <div>admin / Admin@123 (Administrator)</div>
            <div>officer_jane / Admin@123 (Officer)</div>
            <div>analyst_alice / Admin@123 (Analyst)</div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '20px', fontSize: '11px', color: 'var(--text-muted)' }}>
          All access is monitored and logged · v1.0.0
        </div>
      </div>
    </div>
  );
};

export default Login;
