import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import CreatePO from './pages/CreatePO';
import PODetail from './pages/PODetail';

function Navbar() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <nav className="navbar">
      <Link to="/" className="navbar-brand">PEP Brands PO Portal</Link>
      <div className="navbar-right">
        <span>{user.username} ({user.roles.join(', ')})</span>
        <button className="btn btn-secondary" onClick={logout}>Logout</button>
      </div>
    </nav>
  );
}

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="container">Loading...</div>;
  return user ? children : <Navigate to="/login" />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Protected><Dashboard /></Protected>} />
          <Route path="/create" element={<Protected><CreatePO /></Protected>} />
          <Route path="/pos/:id" element={<Protected><PODetail /></Protected>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}