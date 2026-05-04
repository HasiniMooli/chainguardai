import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import EvidenceList from './pages/EvidenceList';
import EvidenceDetail from './pages/EvidenceDetail';
import UploadEvidence from './pages/UploadEvidence';
import VerifyEvidence from './pages/VerifyEvidence';
import CustodyTransfer from './pages/CustodyTransfer';
import AuditLogs from './pages/AuditLogs';
import Anomalies from './pages/Anomalies';
import Reports from './pages/Reports';
import Notifications from './pages/Notifications';
import UserManagement from './pages/UserManagement';
import './index.css';

const ProtectedRoute = ({ children, roles }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading"><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
};

const AppLayout = ({ children }) => (
  <div className="app-layout">
    <Sidebar />
    <main className="main-content">{children}</main>
  </div>
);

const AppRoutes = () => {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
      
      <Route path="/dashboard" element={
        <ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>
      } />
      <Route path="/evidence" element={
        <ProtectedRoute><AppLayout><EvidenceList /></AppLayout></ProtectedRoute>
      } />
      <Route path="/evidence/:id" element={
        <ProtectedRoute><AppLayout><EvidenceDetail /></AppLayout></ProtectedRoute>
      } />
      <Route path="/upload" element={
        <ProtectedRoute roles={['admin','officer']}><AppLayout><UploadEvidence /></AppLayout></ProtectedRoute>
      } />
      <Route path="/verify" element={
        <ProtectedRoute><AppLayout><VerifyEvidence /></AppLayout></ProtectedRoute>
      } />
      <Route path="/custody" element={
        <ProtectedRoute roles={['admin','officer']}><AppLayout><CustodyTransfer /></AppLayout></ProtectedRoute>
      } />
      <Route path="/logs" element={
        <ProtectedRoute roles={['admin','analyst']}><AppLayout><AuditLogs /></AppLayout></ProtectedRoute>
      } />
      <Route path="/anomalies" element={
        <ProtectedRoute roles={['admin','analyst']}><AppLayout><Anomalies /></AppLayout></ProtectedRoute>
      } />
      <Route path="/reports" element={
        <ProtectedRoute roles={['admin','analyst']}><AppLayout><Reports /></AppLayout></ProtectedRoute>
      } />
      <Route path="/notifications" element={
        <ProtectedRoute><AppLayout><Notifications /></AppLayout></ProtectedRoute>
      } />
      <Route path="/users" element={
        <ProtectedRoute roles={['admin']}><AppLayout><UserManagement /></AppLayout></ProtectedRoute>
      } />
      
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
};

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
