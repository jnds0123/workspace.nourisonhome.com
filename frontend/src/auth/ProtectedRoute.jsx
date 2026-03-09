import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';

export function ProtectedRoute({ children, adminOnly = false, superAdminOnly = false, roles }) {
  const { agent, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!agent) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Explicit roles whitelist takes precedence
  if (roles && !roles.includes(agent.role)) {
    return <Navigate to="/" replace />;
  }

  if (superAdminOnly && agent.role !== 'super_admin') {
    return <Navigate to="/" replace />;
  }

  if (adminOnly && !['super_admin', 'admin', 'supervisor'].includes(agent.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
