import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

export function LoginPage() {
  const { agent, login, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && agent) navigate('/', { replace: true });
  }, [agent, loading, navigate]);

  const handleLogin = async () => {
    try {
      await login();
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Login failed');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-800/80 backdrop-blur border border-gray-700/50 rounded-2xl p-8 text-center shadow-2xl">
          <div className="mx-auto mb-6 text-center">
            <img src="/nourison-logo-white.png" alt="Nourison Home" className="h-[108px] mx-auto" />
          </div>

          <button onClick={handleLogin} className="btn-primary w-full py-3 text-base gap-3">
            <svg className="w-5 h-5" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
              <rect x="1" y="1" width="9" height="9" fill="#f25022"/>
              <rect x="11" y="1" width="9" height="9" fill="#7fba00"/>
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef"/>
              <rect x="11" y="11" width="9" height="9" fill="#ffb900"/>
            </svg>
            Sign in with Microsoft 365
          </button>

          <p className="text-xs text-gray-500 mt-6">
            You need access? email itsupport@nourison.com
          </p>
        </div>
      </div>
    </div>
  );
}
