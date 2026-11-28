import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function CreatePO() {
  const navigate = useNavigate();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [validationErrors, setValidationErrors] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});

  const [pdfStoragePath, setPdfStoragePath] = useState('');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [extractionMethod, setExtractionMethod] = useState('manual');

  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [documentTotal, setDocumentTotal] = useState('');
  const [lineItems, setLineItems] = useState([]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setError('');
    setWarning('');
    setValidationErrors([]);
    setUploading(true);
    const formData = new FormData();
    formData.append('pdf', file);

    try {
      const res = await api.post('/api/pos/upload', formData);
      setPdfStoragePath(res.data.pdfStoragePath);
      setPdfPreviewUrl(res.data.pdfPreviewUrl);
      setExtractionMethod(res.data.extractionMethod);

      if (!res.data.readable) {
        setWarning(res.data.message);
        setPoNumber('');
        setPoDate('');
        setVendorName('');
        setDocumentTotal('');
        setLineItems([]);
      } else if (res.data.extracted) {
        const ex = res.data.extracted;
        setPoNumber(ex.poNumber || '');
        setPoDate(ex.poDate || '');
        setVendorName(ex.vendorName || '');
        setDocumentTotal(ex.documentTotalPaise ? (ex.documentTotalPaise / 100).toFixed(2) : '');
        setLineItems(
          (ex.lineItems || []).map((item) => ({
            sku: item.sku,
            description: item.description,
            quantity: item.quantity,
            unitPrice: (item.unitPricePaise / 100).toFixed(2),
            lineTotal: (item.lineTotalPaise / 100).toFixed(2)
          }))
        );
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to upload PDF');
    } finally {
      setUploading(false);
    }
  };

  const addLineItem = () => {
    setLineItems([...lineItems, { sku: '', description: '', quantity: 1, unitPrice: '0.00', lineTotal: '0.00' }]);
  };

  const updateLineItem = (idx, key, val) => {
    const copy = [...lineItems];
    copy[idx][key] = val;
    setLineItems(copy);
  };

  const removeLineItem = (idx) => {
    setLineItems(lineItems.filter((_, i) => i !== idx));
  };

  const toPaise = (val) => {
    const num = Number(String(val).replace(/,/g, ''));
    return Number.isFinite(num) ? Math.round(num * 100) : 0;
  };

  const validateForm = () => {
    const errs = [];
    if (!poNumber.trim()) errs.push('PO Number is required.');
    if (!poDate) errs.push('PO Date is required.');
    if (!vendorName.trim()) errs.push('Vendor Name is required.');

    const cleanTotal = Number(String(documentTotal).replace(/,/g, ''));
    if (!documentTotal || isNaN(cleanTotal) || cleanTotal <= 0) {
      errs.push('PO Total must be a valid positive number.');
    }

    lineItems.forEach((item, idx) => {
      const row = `Line ${idx + 1}`;
      if (!item.sku?.trim()) errs.push(`${row}: SKU is required.`);
      if (!item.description?.trim()) errs.push(`${row}: Description is required.`);

      const qty = Number(item.quantity);
      if (item.quantity === '' || isNaN(qty) || qty <= 0) {
        errs.push(`${row}: Qty must be a valid positive number.`);
      }

      const price = Number(String(item.unitPrice).replace(/,/g, ''));
      if (item.unitPrice === '' || isNaN(price) || price < 0) {
        errs.push(`${row}: Unit Price must be a valid number.`);
      }

      const total = Number(String(item.lineTotal).replace(/,/g, ''));
      if (item.lineTotal === '' || isNaN(total) || total < 0) {
        errs.push(`${row}: Line Total must be a valid number.`);
      }
    });

    return errs;
  };

  const handleSave = async (submitImmediately) => {
    setError('');
    setFieldErrors({});
    setValidationErrors([]);

    const clientErrors = validateForm();
    if (clientErrors.length > 0) {
      setValidationErrors(clientErrors);
      return;
    }

    setSaving(true);

    const payload = {
      poNumber: poNumber.trim(),
      poDate,
      vendorName: vendorName.trim(),
      documentTotalPaise: toPaise(documentTotal),
      extractionMethod,
      pdfStoragePath: pdfStoragePath || 'manual-entry',
      lineItems: lineItems.map((item) => ({
        sku: item.sku.trim(),
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unitPricePaise: toPaise(item.unitPrice),
        lineTotalPaise: toPaise(item.lineTotal)
      }))
    };

    try {
      const createRes = await api.post('/api/pos', payload);
      const poId = createRes.data.po._id;

      if (submitImmediately) {
        try {
          await api.post(`/api/pos/${poId}/submit`);
          navigate(`/pos/${poId}`);
        } catch (subErr) {
          const details = subErr.response?.data?.details || [];
          const errMap = {};
          details.forEach((d) => { errMap[d.field] = d.message; });
          setFieldErrors(errMap);
          setError(subErr.response?.data?.error || 'Saved as DRAFT, but validation failed on submit.');
          navigate(`/pos/${poId}`);
        }
      } else {
        navigate(`/pos/${poId}`);
      }
    } catch (err) {
      const data = err.response?.data;
      if (Array.isArray(data?.details) && data.details.length > 0) {
        setValidationErrors(data.details.map((d) => d.message || d));
      } else {
        setError(data?.error || data?.message || 'Failed to save PO');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Upload & Create Purchase Order</h2>
        <div className="form-group">
          <label>Upload PO PDF (Max 5MB)</label>
          <input type="file" accept="application/pdf" onChange={handleFileUpload} disabled={uploading} />
          {uploading && <p>Uploading and reading PDF...</p>}
        </div>
        {warning && <div className="alert-warning">{warning}</div>}
        {error && <div className="alert-error">{error}</div>}
        {validationErrors.length > 0 && (
          <div className="alert-error">
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {validationErrors.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className={pdfPreviewUrl ? 'split-layout' : ''}>
        {pdfPreviewUrl && (
          <div className="card">
            <h3>Original PDF Preview</h3>
            <iframe src={pdfPreviewUrl} title="PO PDF" className="pdf-frame" />
          </div>
        )}

        <div className="card">
          <h3>PO Details ({extractionMethod})</h3>
          <div className="form-group">
            <label>PO Number *</label>
            <input
              value={poNumber}
              onChange={(e) => setPoNumber(e.target.value)}
              className={fieldErrors.poNumber ? 'input-error' : ''}
            />
          </div>
          <div className="form-group">
            <label>PO Date (YYYY-MM-DD) *</label>
            <input
              type="date"
              value={poDate}
              onChange={(e) => setPoDate(e.target.value)}
              className={fieldErrors.poDate ? 'input-error' : ''}
            />
          </div>
          <div className="form-group">
            <label>Vendor Name *</label>
            <input
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              className={fieldErrors.vendorName ? 'input-error' : ''}
            />
          </div>
          <div className="form-group">
            <label>PO Total (₹) *</label>
            <input
              type="number"
              step="0.01"
              value={documentTotal}
              onChange={(e) => setDocumentTotal(e.target.value)}
              className={fieldErrors.documentTotalPaise ? 'input-error' : ''}
            />
          </div>

          <h4>Line Items</h4>
          {lineItems.length === 0 && (
            <div className="alert-warning">Line items not checked (no line items added yet).</div>
          )}
          <table className="data-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Description</th>
                <th>Qty</th>
                <th>Unit Price (₹)</th>
                <th>Line Total (₹)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((item, idx) => (
                <tr key={idx}>
                  <td><input value={item.sku} onChange={(e) => updateLineItem(idx, 'sku', e.target.value)} /></td>
                  <td><input value={item.description} onChange={(e) => updateLineItem(idx, 'description', e.target.value)} /></td>
                  <td><input type="number" value={item.quantity} onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)} /></td>
                  <td><input type="number" step="0.01" value={item.unitPrice} onChange={(e) => updateLineItem(idx, 'unitPrice', e.target.value)} /></td>
                  <td><input type="number" step="0.01" value={item.lineTotal} onChange={(e) => updateLineItem(idx, 'lineTotal', e.target.value)} /></td>
                  <td><button type="button" className="btn btn-danger" onClick={() => removeLineItem(idx)}>X</button></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="actions-row">
            <button type="button" className="btn btn-secondary" onClick={addLineItem}>+ Add Line Item</button>
          </div>

          <div className="actions-row">
            <button type="button" className="btn btn-secondary" onClick={() => handleSave(false)} disabled={saving}>
              Save as Draft
            </button>
            <button type="button" className="btn btn-primary" onClick={() => handleSave(true)} disabled={saving}>
              Save & Submit for Approval
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}