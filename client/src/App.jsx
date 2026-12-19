import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';

function PublicRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/" replace /> : children;
}

function ComingSoon({ title, description }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8">
      <h1 className="text-2xl font-bold text-white">{title}</h1>
      <p className="mt-2 text-sm text-slate-400">{description}</p>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicRoute>
                <Register />
              </PublicRoute>
            }
          />

          {/* Protected Routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route
              path="/"
              element={
                <ComingSoon
                  title="Dashboard"
                  description="Pantry overview, expiry alerts, and efficiency summary."
                />
              }
            />
            <Route
              path="/inventory"
              element={
                <ComingSoon
                  title="Pantry Inventory"
                  description="Add, edit, filter, and track household grocery items."
                />
              }
            />
            <Route
              path="/analytics"
              element={
                <ComingSoon
                  title="Consumption & Waste Analytics"
                  description="Track consumed vs. wasted items, household efficiency, and ₹ savings."
                />
              }
            />
            <Route
              path="/predictions"
              element={
                <ComingSoon
                  title="ML Restocking Predictions"
                  description="Depletion timelines and smart restocking recommendations."
                />
              }
            />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
