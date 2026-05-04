import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const res = await api.get('/dashboard/notifications');
        setUnreadCount(res.data.unread || 0);
      } catch {}
    };
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  const navItems = [
    { path: '/dashboard', icon: '◈', label: 'Dashboard', roles: ['admin', 'officer', 'analyst'] },
    { path: '/evidence', icon: '⬡', label: 'Evidence', roles: ['admin', 'officer', 'analyst'] },
    { path: '/upload', icon: '⬆', label: 'Upload Evidence', roles: ['admin', 'officer'] },
    { path: '/verify', icon: '⬡', label: 'Verify Evidence', roles: ['admin', 'officer', 'analyst'] },
    { path: '/custody', icon: '⬢', label: 'Custody Transfer', roles: ['admin', 'officer'] },
    { path: '/logs', icon: '≡', label: 'Audit Logs', roles: ['admin', 'analyst'] },
    { path: '/anomalies', icon: '◉', label: 'Anomalies', roles: ['admin', 'analyst'] },
    { path: '/reports', icon: '⊞', label: 'Reports', roles: ['admin', 'analyst'] },
    { path: '/users', icon: '◎', label: 'User Management', roles: ['admin'] },
    { path: '/notifications', icon: '◇', label: 'Notifications', roles: ['admin', 'officer', 'analyst'], badge: unreadCount },
  ];

  const filtered = navItems.filter(item => item.roles.includes(user?.role));

  return (
    <div className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-text">⬡ CHAINGUARD</div>
        <div className="logo-sub">EVIDENCE INTEGRITY SYSTEM</div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section">Navigation</div>
        {filtered.map(item => (
          <button
            key={item.path}
            className={`nav-item ${isActive(item.path) ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
            {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
          </button>
        ))}
      </nav>

      <div className="sidebar-user">
        <div className="user-info">
          <span className="user-name">{user?.full_name}</span>
          <span className="user-role">{user?.role} · {user?.badge_number || 'N/A'}</span>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={logout} style={{ width: '100%' }}>
          ⬡ Sign Out
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
