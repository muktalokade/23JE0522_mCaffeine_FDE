import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

function formatDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}-${m}-${y}` : iso;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/pos')
      .then((res) => setPos(res.data.pos || []))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load POs'))
      .finally(() => setLoading(false));
  }, []);

  const isCreator = user?.roles?.includes('CREATOR');

  return (
    <div className="container">
      <div className="card">
        <div className="actions-row">
          <h2>Purchase Orders</h2>
          {isCreator && (
            <Link to="/create" className="btn btn-primary">
              + Upload New PO
            </Link>
          )}
        </div>

        {error && <div className="alert-error">{error}</div>}
        {loading ? (
          <p>Loading purchase orders...</p>
        ) : pos.length === 0 ? (
          <p>No Purchase Orders found.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>PO Number</th>
                <th>Vendor</th>
                <th>PO Date</th>
                <th>Total (₹)</th>
                <th>Created By</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pos.map((po) => (
                <tr key={po._id}>
                  <td><strong>{po.poNumber}</strong></td>
                  <td>{po.vendorName}</td>
                  <td>{formatDate(po.poDate)}</td>
                  <td>₹{(po.documentTotalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                  <td>{po.createdBy?.username || '-'}</td>
                  <td><span className={`badge badge-${po.status}`}>{po.status}</span></td>
                  <td>
                    <Link to={`/pos/${po._id}`} className="btn btn-secondary">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}