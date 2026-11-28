function validatePOData({ poNumber, poDate, vendorName, documentTotalPaise, lineItems = [] }) {
  const errors = [];

  if (!poNumber || !String(poNumber).trim()) errors.push({ field: 'poNumber', message: 'PO number is required' });
  if (!poDate || !/^\d{4}-\d{2}-\d{2}$/.test(poDate)) errors.push({ field: 'poDate', message: 'Valid PO date (YYYY-MM-DD) is required' });
  if (!vendorName || !String(vendorName).trim()) errors.push({ field: 'vendorName', message: 'Vendor name is required' });
  if (typeof documentTotalPaise !== 'number' || documentTotalPaise <= 0) {
    errors.push({ field: 'documentTotalPaise', message: 'PO total must be greater than 0' });
  }

  let calculatedTotalPaise = 0;

  if (Array.isArray(lineItems) && lineItems.length > 0) {
    lineItems.forEach((item, idx) => {
      if (typeof item.quantity !== 'number' || item.quantity <= 0) {
        errors.push({ field: `lineItems[${idx}].quantity`, message: `Row ${idx + 1}: Quantity must be positive` });
      }
      if (typeof item.unitPricePaise !== 'number' || item.unitPricePaise <= 0) {
        errors.push({ field: `lineItems[${idx}].unitPricePaise`, message: `Row ${idx + 1}: Unit price must be positive` });
      }
      if (typeof item.lineTotalPaise !== 'number' || item.lineTotalPaise <= 0) {
        errors.push({ field: `lineItems[${idx}].lineTotalPaise`, message: `Row ${idx + 1}: Line total must be positive` });
      }

      const expectedLineTotal = Math.round(item.quantity * item.unitPricePaise);
      if (Math.abs(expectedLineTotal - item.lineTotalPaise) > 100) { // ₹1 = 100 paise tolerance
        errors.push({
          field: `lineItems[${idx}].lineTotalPaise`,
          message: `Row ${idx + 1}: Qty × Unit Price does not match Line Total`
        });
      }
      calculatedTotalPaise += item.lineTotalPaise;
    });

    const totalsMatch = Math.abs(calculatedTotalPaise - documentTotalPaise) <= 100;
    if (!totalsMatch) {
      errors.push({
        field: 'documentTotalPaise',
        message: `Sum of line items (₹${(calculatedTotalPaise / 100).toFixed(2)}) does not match PO total (₹${(documentTotalPaise / 100).toFixed(2)})`
      });
    }

    return { valid: errors.length === 0, errors, calculatedTotalPaise, totalsMatch };
  }

  // No line items: allowed to save/submit, but flagged as not checked
  return { valid: errors.length === 0, errors, calculatedTotalPaise: 0, totalsMatch: false };
}

module.exports = { validatePOData };