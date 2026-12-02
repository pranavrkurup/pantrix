import { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('pantrix_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('pantrix_token'));
  const [loading, setLoading] = useState(false);

  // Sync latest household profile when a token exists
  useEffect(() => {
    const fetchProfile = async () => {
      if (!token) return;
      try {
        const res = await api.get('/auth/profile');
        const profileData = res.data.user || res.data;
        setUser(profileData);
        localStorage.setItem('pantrix_user', JSON.stringify(profileData));
      } catch {
        setUser(null);
        setToken(null);
      }
    };
    fetchProfile();
  }, [token]);

  const saveSession = (data) => {
    const { token: newToken, user: userData, ...rest } = data;
    const normalizedUser = userData || rest;
    localStorage.setItem('pantrix_token', newToken);
    localStorage.setItem('pantrix_user', JSON.stringify(normalizedUser));
    setToken(newToken);
    setUser(normalizedUser);
  };

  const login = async (email, password) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      saveSession(res.data);
      return res.data;
    } finally {
      setLoading(false);
    }
  };

  const register = async (formData) => {
    setLoading(true);
    try {
      const res = await api.post('/auth/register', formData);
      saveSession(res.data);
      return res.data;
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (profileData) => {
    setLoading(true);
    try {
      const res = await api.put('/auth/profile', profileData);
      const updatedUser = res.data.user || res.data;
      localStorage.setItem('pantrix_user', JSON.stringify(updatedUser));
      setUser(updatedUser);
      return updatedUser;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('pantrix_token');
    localStorage.removeItem('pantrix_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};