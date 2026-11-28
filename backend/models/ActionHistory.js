const mongoose = require('mongoose');

const actionHistorySchema = new mongoose.Schema({
  poId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
  action: {
    type: String,
    enum: ['SUBMIT', 'APPROVE', 'REJECT', 'RESUBMIT'],
    required: true
  },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  performedByUsername: { type: String, required: true },
  remark: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ActionHistory', actionHistorySchema);