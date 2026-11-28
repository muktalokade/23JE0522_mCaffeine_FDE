const mongoose = require('mongoose');

const lineItemSchema = new mongoose.Schema({
  sku: { type: String, trim: true, default: '' },
  description: { type: String, trim: true, default: '' },
  quantity: { type: Number, required: true },
  unitPricePaise: { type: Number, required: true },
  lineTotalPaise: { type: Number, required: true }
}, { _id: false });

const purchaseOrderSchema = new mongoose.Schema({
  poNumber: { type: String, required: true, unique: true, trim: true },
  poDate: { type: String, required: true }, // ISO: YYYY-MM-DD
  vendorName: { type: String, required: true, trim: true },
  lineItems: { type: [lineItemSchema], default: [] },
  documentTotalPaise: { type: Number, required: true },
  calculatedTotalPaise: { type: Number, default: 0 },
  totalsMatch: { type: Boolean, default: false },
  extractionMethod: {
    type: String,
    enum: ['text_layer', 'manual', 'ocr'],
    default: 'manual'
  },
  status: {
    type: String,
    enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'],
    default: 'DRAFT'
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  pdfStoragePath: { type: String, required: true },
  rejectionReason: { type: String, default: null }
}, { timestamps: true });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);