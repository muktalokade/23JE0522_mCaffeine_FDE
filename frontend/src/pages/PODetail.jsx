import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function PODetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [po, setPo] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState([]);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Editable state for DRAFT / REJECTED
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [documentTotal, setDocumentTotal] = useState('');
  const [lineItems, setLineItems] = useState([]);

  const loadPO = async () => {
    try {
      const res = await api.get(`/api/pos/${id}`);
      const p = res.data.po;
      setPo(p);
      setHistory(res.data.history || []);
      setPoNumber(p.poNumber);
      setPoDate(p.poDate);
      setVendorName(p.vendorName);
      setDocumentTotal((p.documentTotalPaise / 100).toFixed(2));
      setLineItems(
        (p.lineItems || []).map((item) => ({
          sku: item.sku,
          description: item.description,
          quantity: item.quantity,
          unitPrice: (item.unitPricePaise / 100).toFixed(2),
          lineTotal: (item.lineTotalPaise / 100).toFixed(2)
        }))
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load Purchase Order');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPO(); }, [id]);

  const openOriginalPdf = async () => {
    try {
      const res = await api.get(`/api/pos/${id}/pdf`);
      window.open(res.data.url, '_blank');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not open PDF');
    }
  };

  const handleUpdateAndSubmit = async (shouldSubmit) => {
    setError('');
    setValidationErrors([]);
    setBusy(true);
    try {
      const payload = {
        poNumber,
        poDate,
        vendorName,
        documentTotalPaise: Math.round((parseFloat(documentTotal) || 0) * 100),
        lineItems: lineItems.map((item) => ({
          sku: item.sku,
          description: item.description,
          quantity: Number(item.quantity),
          unitPricePaise: Math.round((parseFloat(item.unitPrice) || 0) * 100),
          lineTotalPaise: Math.round((parseFloat(item.lineTotal) || 0) * 100)
        }))
      };
      await api.put(`/api/pos/${id}`, payload);
      if (shouldSubmit) {
        await api.post(`/api/pos/${id}/submit`);
      }
      await loadPO();
    } catch (err) {
      setError(err.response?.data?.error || 'Action failed');
      setValidationErrors(err.response?.data?.details || []);
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    setError('');
    setBusy(true);
    try {
      await api.post(`/api/pos/${id}/approve`, {});
      await loadPO();
    } catch (err) {
      setError(err.response?.data?.error || 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      setError('Please enter a rejection reason.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await api.post(`/api/pos/${id}/reject`, { reason: rejectReason });
      setRejectReason('');
      await loadPO();
    } catch (err) {
      setError(err.response?.data?.error || 'Rejection failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="container"><p>Loading...</p></div>;
  if (!po) return <div className="container"><div className="alert-error">{error || 'Not found'}</div></div>;

  const isOwner = po.createdBy?._id === user?.id;
  const isApprover = user?.roles?.includes('APPROVER');
  const canEdit = isOwner && ['DRAFT', 'REJECTED'].includes(po.status);
  const canDecide = isApprover && !isOwner && po.status === 'SUBMITTED';

  return (
    <div className="container">
      <div className="card">
        <div className="actions-row">
          <h2>PO: {po.poNumber}</h2>
          <span className={`badge badge-${po.status}`}>{po.status}</span>
          {po.pdfStoragePath && po.pdfStoragePath !== 'manual-entry' && (
            <button className="btn btn-secondary" onClick={openOriginalPdf}>View Original PDF</button>
          )}
          <button className="btn btn-secondary" onClick={() => navigate('/')}>Back</button>
        </div>

        <p>Created by: <strong>{po.createdBy?.username}</strong> | Extraction: <strong>{po.extractionMethod}</strong></p>
        {po.rejectionReason && (
          <div className="alert-error"><strong>Rejection Reason:</strong> {po.rejectionReason}</div>
        )}
        {error && <div className="alert-error">{error}</div>}
        {validationErrors.length > 0 && (
          <div className="alert-error">
            <ul>
              {validationErrors.map((e, i) => <li key={i}>{e.message}</li>)}
            </ul>
          </div>
        )}

        <div className="form-group">
          <label>PO Number</label>
          <input value={poNumber} onChange={(e) => setPoNumber(e.target.value)} disabled={!canEdit} />
        </div>
        <div className="form-group">
          <label>PO Date</label>
          <input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} disabled={!canEdit} />
        </div>
        <div className="form-group">
          <label>Vendor Name</label>
          <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} disabled={!canEdit} />
        </div>
        <div className="form-group">
          <label>PO Total (₹)</label>
          <input type="number" step="0.01" value={documentTotal} onChange={(e) => setDocumentTotal(e.target.value)} disabled={!canEdit} />
        </div>

        <h4>Line Items</h4>
        {lineItems.length === 0 ? (
          <div className="alert-warning">Line items not checked (none present).</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Description</th>
                <th>Qty</th>
                <th>Unit Price (₹)</th>
                <th>Line Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((item, idx) => (
                <tr key={idx}>
                  <td><input value={item.sku} disabled={!canEdit} onChange={(e) => { const c = [...lineItems]; c[idx].sku = e.target.value; setLineItems(c); }} /></td>
                  <td><input value={item.description} disabled={!canEdit} onChange={(e) => { const c = [...lineItems]; c[idx].description = e.target.value; setLineItems(c); }} /></td>
                  <td><input type="number" value={item.quantity} disabled={!canEdit} onChange={(e) => { const c = [...lineItems]; c[idx].quantity = e.target.value; setLineItems(c); }} /></td>
                  <td><input type="number" step="0.01" value={item.unitPrice} disabled={!canEdit} onChange={(e) => { const c = [...lineItems]; c[idx].unitPrice = e.target.value; setLineItems(c); }} /></td>
                  <td><input type="number" step="0.01" value={item.lineTotal} disabled={!canEdit} onChange={(e) => { const c = [...lineItems]; c[idx].lineTotal = e.target.value; setLineItems(c); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {canEdit && (
          <div className="actions-row">
            <button className="btn btn-secondary" onClick={() => handleUpdateAndSubmit(false)} disabled={busy}>
              Save Changes
            </button>
            <button className="btn btn-primary" onClick={() => handleUpdateAndSubmit(true)} disabled={busy}>
              {po.status === 'REJECTED' ? 'Resubmit for Approval' : 'Submit for Approval'}
            </button>
          </div>
        )}

        {canDecide && (
          <div className="card">
            <h4>Approver Decision</h4>
            <div className="form-group">
              <label>Rejection Reason (required only if rejecting)</label>
              <textarea
                rows="2"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain what needs to be fixed..."
              />
            </div>
            <div className="actions-row">
              <button className="btn btn-success" onClick={handleApprove} disabled={busy}>Approve PO</button>
              <button className="btn btn-danger" onClick={handleReject} disabled={busy}>Reject PO</button>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Action History (Audit Log)</h3>
        {history.length === 0 ? (
          <p>No actions recorded yet.</p>
        ) : (
          <ul className="history-list">
            {history.map((h) => (
              <li key={h._id} className="history-item">
                <strong>{h.action}</strong> by <strong>{h.performedByUsername}</strong> on {new Date(h.timestamp).toLocaleString('en-IN')}
                {h.remark && <div>Remark: {h.remark}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}