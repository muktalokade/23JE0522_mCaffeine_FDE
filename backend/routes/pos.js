const express = require('express');
const PurchaseOrder = require('../models/PurchaseOrder');
const ActionHistory = require('../models/ActionHistory');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validatePOData } = require('../utils/validatePO');


const router = express.Router();
router.use(requireAuth);


const multer = require('multer');
const { uploadPdfBuffer, getSignedPdfUrl } = require('../utils/supabase');
const { parsePOPdf } = require('../utils/pdfParser');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(Object.assign(new Error('Only PDF files are allowed'), { status: 400, publicMessage: 'Only PDF files are allowed.' }));
    }
    cb(null, true);
  }
});



// GET /api/pos — List POs based on role
router.get('/', async (req, res, next) => {
  try {
    const isCreator = req.user.roles.includes('CREATOR');
    const isApprover = req.user.roles.includes('APPROVER');

    let filter = {};
    if (isCreator && isApprover) {
      // lead1 sees own POs (any status) + all non-DRAFT POs from others
      filter = { $or: [{ createdBy: req.user.id }, { status: { $ne: 'DRAFT' } }] };
    } else if (isApprover) {
      filter = { status: { $ne: 'DRAFT' } };
    } else {
      filter = { createdBy: req.user.id };
    }

    const pos = await PurchaseOrder.find(filter)
      .populate('createdBy', 'username')
      .sort({ updatedAt: -1 });

    res.json({ pos });
  } catch (err) {
    next(err);
  }
});

// POST /api/pos — Create a DRAFT PO (Creators only)
router.post('/', requireRole('CREATOR'), async (req, res, next) => {
  try {
    const { poNumber, poDate, vendorName, lineItems = [], documentTotalPaise, extractionMethod = 'manual', pdfStoragePath = 'manual-entry' } = req.body;

    const { calculatedTotalPaise, totalsMatch } = validatePOData({
      poNumber, poDate, vendorName, documentTotalPaise, lineItems
    });

    const po = await PurchaseOrder.create({
      poNumber: poNumber?.trim(),
      poDate,
      vendorName: vendorName?.trim(),
      lineItems,
      documentTotalPaise,
      calculatedTotalPaise,
      totalsMatch,
      extractionMethod,
      pdfStoragePath,
      status: 'DRAFT',
      createdBy: req.user.id
    });

    res.status(201).json({ po });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A Purchase Order with this PO number already exists.' });
    }
    next(err);
  }
});


// POST /api/pos/upload — Upload PDF to Supabase & parse text layer (Creators only)
router.post('/upload', requireRole('CREATOR'), upload.single('pdf'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please upload a PDF file' });

    const pdfStoragePath = await uploadPdfBuffer(req.file.buffer, req.file.originalname);
    const parsed = await parsePOPdf(req.file.buffer);
    const signedUrl = await getSignedPdfUrl(pdfStoragePath);

    res.json({
      pdfStoragePath,
      pdfPreviewUrl: signedUrl,
      ...parsed
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/pos/:id/pdf — Get 60-second signed URL for original PDF (RBAC checked)
router.get('/:id/pdf', async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ error: 'Purchase Order not found' });

    const isOwner = po.createdBy.toString() === req.user.id;
    const isApprover = req.user.roles.includes('APPROVER');
    if (!isOwner && (!isApprover || po.status === 'DRAFT')) {
      return res.status(403).json({ error: 'Forbidden: you do not have access to this PDF' });
    }

    const url = await getSignedPdfUrl(po.pdfStoragePath);
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

// GET /api/pos/:id — View single PO + append-only action history
router.get('/:id', async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id).populate('createdBy', 'username');
    if (!po) return res.status(404).json({ error: 'Purchase Order not found' });

    const isOwner = po.createdBy._id.toString() === req.user.id;
    const isApprover = req.user.roles.includes('APPROVER');

    // Creator cannot view another creator's PO; Approver cannot view someone else's DRAFT
    if (!isOwner && (!isApprover || po.status === 'DRAFT')) {
      return res.status(403).json({ error: 'Forbidden: you do not have access to this PO' });
    }

    const history = await ActionHistory.find({ poId: po._id }).sort({ timestamp: 1 });
    res.json({ po, history });
  } catch (err) {
    next(err);
  }
});

// PUT /api/pos/:id — Edit PO (Owner only, DRAFT or REJECTED only)
router.put('/:id', requireRole('CREATOR'), async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ error: 'Purchase Order not found' });

    if (po.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: you can only edit your own POs' });
    }
    if (!['DRAFT', 'REJECTED'].includes(po.status)) {
      return res.status(400).json({ error: `Cannot edit a PO in ${po.status} status` });
    }

    const { poNumber, poDate, vendorName, lineItems = [], documentTotalPaise } = req.body;
    const { calculatedTotalPaise, totalsMatch } = validatePOData({
      poNumber, poDate, vendorName, documentTotalPaise, lineItems
    });

    po.poNumber = poNumber?.trim();
    po.poDate = poDate;
    po.vendorName = vendorName?.trim();
    po.lineItems = lineItems;
    po.documentTotalPaise = documentTotalPaise;
    po.calculatedTotalPaise = calculatedTotalPaise;
    po.totalsMatch = totalsMatch;

    await po.save();
    res.json({ po });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A Purchase Order with this PO number already exists.' });
    }
    next(err);
  }
});

// POST /api/pos/:id/submit — Submit or Resubmit PO (Owner only, DRAFT or REJECTED)
router.post('/:id/submit', requireRole('CREATOR'), async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ error: 'Purchase Order not found' });

    if (po.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: you can only submit your own POs' });
    }
    if (!['DRAFT', 'REJECTED'].includes(po.status)) {
      return res.status(409).json({ error: `Cannot submit a PO in ${po.status} status` });
    }

    const validation = validatePOData(po);
    if (!validation.valid) {
      return res.status(400).json({ error: 'Validation failed. Fix highlighted fields before submitting.', details: validation.errors });
    }

    const actionType = po.status === 'REJECTED' ? 'RESUBMIT' : 'SUBMIT';
    po.status = 'SUBMITTED';
    po.rejectionReason = null;
    await po.save();

    await ActionHistory.create({
      poId: po._id,
      action: actionType,
      performedBy: req.user.id,
      performedByUsername: req.user.username,
      remark: actionType === 'RESUBMIT' ? 'Edited and resubmitted' : 'Submitted for approval'
    });

    res.json({ po });
  } catch (err) {
    next(err);
  }
});

// POST /api/pos/:id/approve — Atomic Approve (Approver only, cannot be creator)
router.post('/:id/approve', requireRole('APPROVER'), async (req, res, next) => {
  try {
    const existing = await PurchaseOrder.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Purchase Order not found' });

    if (existing.createdBy.toString() === req.user.id) {
      return res.status(403).json({ error: 'Forbidden: you cannot approve a PO you created' });
    }

    // Atomic conditional update to prevent double-approval
    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: req.params.id, status: 'SUBMITTED' },
      { $set: { status: 'APPROVED' } },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({ error: 'PO is not in SUBMITTED status or was already processed' });
    }

    await ActionHistory.create({
      poId: updated._id,
      action: 'APPROVE',
      performedBy: req.user.id,
      performedByUsername: req.user.username,
      remark: req.body.remark || 'Approved'
    });

    res.json({ po: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/pos/:id/reject — Reject with mandatory reason (Approver only, cannot be creator)
router.post('/:id/reject', requireRole('APPROVER'), async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: 'A rejection reason is required' });
    }

    const existing = await PurchaseOrder.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Purchase Order not found' });

    if (existing.createdBy.toString() === req.user.id) {
      return res.status(403).json({ error: 'Forbidden: you cannot reject a PO you created' });
    }

    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: req.params.id, status: 'SUBMITTED' },
      { $set: { status: 'REJECTED', rejectionReason: reason.trim() } },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({ error: 'PO is not in SUBMITTED status or was already processed' });
    }

    await ActionHistory.create({
      poId: updated._id,
      action: 'REJECT',
      performedBy: req.user.id,
      performedByUsername: req.user.username,
      remark: reason.trim()
    });

    res.json({ po: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;