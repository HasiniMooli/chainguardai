const express = require('express');
const router = express.Router();
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const db = require('../utils/db');
const { authenticate, authorize, logAction } = require('../middleware/auth');

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '..', process.env.UPLOAD_DIR || 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    // Allow all file types for forensic evidence
    cb(null, true);
  }
});

// Helper: compute SHA-256 of a file
const computeFileHash = (filePath) => {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', d => hash.update(d));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
};

// POST /api/evidence/upload
router.post('/upload', authenticate, authorize('admin', 'officer'), upload.single('evidence_file'), async (req, res) => {
  const client = await db.getClient();
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const { title, description, case_number, tags } = req.body;
    if (!title) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Evidence title is required' });
    }

    // Compute SHA-256 hash
    const sha256Hash = await computeFileHash(req.file.path);

    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO evidence 
         (title, description, file_name, file_path, file_size, file_type, sha256_hash, 
          uploaded_by, current_holder, case_number, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10)
       RETURNING *`,
      [
        title, description,
        req.file.originalname, req.file.path,
        req.file.size, req.file.mimetype,
        sha256Hash,
        req.user.id,
        case_number,
        tags ? JSON.parse(tags) : []
      ]
    );

    // Create initial custody record (first handler)
    await client.query(
      `INSERT INTO custody_chain (evidence_id, from_user, to_user, transfer_reason, sequence_number)
       VALUES ($1, NULL, $2, 'Initial evidence upload', 1)`,
      [result.rows[0].id, req.user.id]
    );

    await client.query('COMMIT');
    res.status(201).json({
      evidence: result.rows[0],
      message: 'Evidence uploaded successfully'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    console.error('Upload error:', err);
    res.status(500).json({ error: err.message || 'Evidence upload failed' });
  } finally {
    client.release();
  }
});

// GET /api/evidence - list all evidence with filters
router.get('/', authenticate, async (req, res) => {
  try {
    const { search, status, user_id, date_from, date_to, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const conditions = [];
    const params = [];
    let paramIdx = 1;

    if (search) {
      conditions.push(`(e.evidence_code ILIKE $${paramIdx} OR e.title ILIKE $${paramIdx} OR e.case_number ILIKE $${paramIdx})`);
      params.push(`%${search}%`);
      paramIdx++;
    }
    if (status) {
      conditions.push(`e.status = $${paramIdx}`);
      params.push(status);
      paramIdx++;
    }
    if (user_id) {
      conditions.push(`(e.uploaded_by = $${paramIdx} OR e.current_holder = $${paramIdx})`);
      params.push(user_id);
      paramIdx++;
    }
    if (date_from) {
      conditions.push(`e.created_at >= $${paramIdx}`);
      params.push(date_from);
      paramIdx++;
    }
    if (date_to) {
      conditions.push(`e.created_at <= $${paramIdx}`);
      params.push(date_to);
      paramIdx++;
    }

    // Officers see only their evidence
    if (req.user.role === 'officer') {
      conditions.push(`(e.uploaded_by = $${paramIdx} OR e.current_holder = $${paramIdx})`);
      params.push(req.user.id);
      paramIdx++;
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const countResult = await db.query(
      `SELECT COUNT(*) FROM evidence e ${whereClause}`,
      params
    );

    params.push(parseInt(limit), parseInt(offset));
    const result = await db.query(
      `SELECT e.*, 
              u1.full_name AS uploader_name,
              u2.full_name AS holder_name,
              u2.department AS holder_department,
              (SELECT COUNT(*) FROM custody_chain cc WHERE cc.evidence_id = e.id) AS custody_transfers,
              (SELECT COUNT(*) FROM anomaly_records ar WHERE ar.evidence_id = e.id AND ar.resolved = FALSE) AS open_anomalies
       FROM evidence e
       JOIN users u1 ON e.uploaded_by = u1.id
       JOIN users u2 ON e.current_holder = u2.id
       ${whereClause}
       ORDER BY e.created_at DESC
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      params
    );

    res.json({
      evidence: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      pages: Math.ceil(parseInt(countResult.rows[0].count) / parseInt(limit))
    });
  } catch (err) {
    console.error('List evidence error:', err);
    res.status(500).json({ error: 'Failed to fetch evidence' });
  }
});

// GET /api/evidence/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT e.*,
              u1.full_name AS uploader_name, u1.username AS uploader_username,
              u2.full_name AS holder_name, u2.username AS holder_username,
              u2.department AS holder_department
       FROM evidence e
       JOIN users u1 ON e.uploaded_by = u1.id
       JOIN users u2 ON e.current_holder = u2.id
       WHERE e.id = $1`,
      [req.params.id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    // Get custody chain
    const custody = await db.query(
      `SELECT cc.*, 
              u1.full_name AS from_name,
              u2.full_name AS to_name,
              u2.department AS to_department
       FROM custody_chain cc
       LEFT JOIN users u1 ON cc.from_user = u1.id
       JOIN users u2 ON cc.to_user = u2.id
       WHERE cc.evidence_id = $1
       ORDER BY cc.sequence_number ASC`,
      [req.params.id]
    );

    // Get anomalies
    const anomalies = await db.query(
      `SELECT ar.*, u.full_name AS user_name
       FROM anomaly_records ar
       LEFT JOIN users u ON ar.user_id = u.id
       WHERE ar.evidence_id = $1
       ORDER BY ar.detected_at DESC`,
      [req.params.id]
    );

    // Get temporal history
    const history = await db.query(
      `SELECT eh.*, u.full_name AS changed_by_name
       FROM evidence_history eh
       JOIN users u ON eh.changed_by = u.id
       WHERE eh.evidence_id = $1
       ORDER BY eh.valid_from DESC`,
      [req.params.id]
    );

    res.json({
      evidence: result.rows[0],
      custodyChain: custody.rows,
      anomalies: anomalies.rows,
      history: history.rows
    });
  } catch (err) {
    console.error('Get evidence error:', err);
    res.status(500).json({ error: 'Failed to fetch evidence details' });
  }
});

// POST /api/evidence/verify - re-upload and verify hash
router.post('/verify', authenticate, upload.single('evidence_file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided for verification' });
    }
    const { evidence_id } = req.body;
    if (!evidence_id) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Evidence ID is required' });
    }

    const evidenceResult = await db.query(
      'SELECT id, evidence_code, sha256_hash, title, integrity_score FROM evidence WHERE id = $1',
      [evidence_id]
    );

    if (!evidenceResult.rows[0]) {
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Evidence not found' });
    }

    const stored = evidenceResult.rows[0];
    const computedHash = await computeFileHash(req.file.path);

    // Clean up temp file
    fs.unlinkSync(req.file.path);

    const isTampered = computedHash !== stored.sha256_hash;
    const verificationResult = {
      evidence_id: stored.id,
      evidence_code: stored.evidence_code,
      title: stored.title,
      stored_hash: stored.sha256_hash,
      computed_hash: computedHash,
      tampered: isTampered,
      verified_at: new Date().toISOString(),
      verified_by: req.user.id,
      integrity_score: stored.integrity_score
    };

    // Log verification action
    await logAction(
      req.user.id, 
      'VERIFY', 
      'evidence', 
      stored.id,
      { computed_hash: computedHash, match: !isTampered },
      isTampered ? 'unauthorized_action' : 'none',
      isTampered ? `Hash mismatch detected. File may have been tampered.` : null
    );

    if (isTampered) {
      // Record anomaly for tampering
      await db.query(
        `INSERT INTO anomaly_records (evidence_id, user_id, anomaly_type, description, severity)
         VALUES ($1, $2, 'unauthorized_action', 'Hash verification failed - file may be tampered', 5)`,
        [stored.id, req.user.id]
      );
      
      // Update evidence status
      await db.query(
        `UPDATE evidence SET status = 'flagged', updated_at = NOW() WHERE id = $1`,
        [stored.id]
      );

      // Notify admins
      await db.query(
        `INSERT INTO notifications (user_id, type, title, message, related_evidence_id)
         SELECT id, 'alert', 'CRITICAL: Evidence Tampering Detected',
                'Evidence ' || $2 || ' failed hash verification. Possible tampering detected.',
                $1
         FROM users WHERE role = 'admin' AND is_active = TRUE`,
        [stored.id, stored.evidence_code]
      );
    } else {
      // Mark as verified
      await db.query(
        `UPDATE evidence SET status = 'verified', updated_at = NOW() WHERE id = $1`,
        [stored.id]
      );
    }

    res.json(verificationResult);
  } catch (err) {
    console.error('Verify error:', err);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// POST /api/evidence/:id/transfer - custody transfer
router.post('/:id/transfer', authenticate, authorize('admin', 'officer'), async (req, res) => {
  try {
    const { to_user, transfer_reason, location, notes } = req.body;
    if (!to_user || !transfer_reason) {
      return res.status(400).json({ error: 'Recipient user and transfer reason are required' });
    }

    // Check evidence exists
    const evResult = await db.query(
      'SELECT id, evidence_code, current_holder, status FROM evidence WHERE id = $1',
      [req.params.id]
    );
    if (!evResult.rows[0]) {
      return res.status(404).json({ error: 'Evidence not found' });
    }

    const evidence = evResult.rows[0];

    // Verify current holder is the one initiating the transfer
    if (req.user.role !== 'admin' && evidence.current_holder !== req.user.id) {
      return res.status(403).json({ error: 'You are not the current holder of this evidence' });
    }

    // Check recipient exists
    const recipientResult = await db.query(
      'SELECT id, full_name, is_active FROM users WHERE id = $1',
      [to_user]
    );
    if (!recipientResult.rows[0] || !recipientResult.rows[0].is_active) {
      return res.status(400).json({ error: 'Recipient user not found or inactive' });
    }

    // Insert custody record (trigger handles all validations and anomaly detection)
    const result = await db.query(
      `INSERT INTO custody_chain (evidence_id, from_user, to_user, transfer_reason, location, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.params.id, evidence.current_holder, to_user, transfer_reason, location, notes]
    );

    res.json({
      transfer: result.rows[0],
      message: `Custody transferred to ${recipientResult.rows[0].full_name}`
    });
  } catch (err) {
    console.error('Transfer error:', err);
    res.status(500).json({ error: err.message || 'Custody transfer failed' });
  }
});

// GET /api/evidence/:id/custody-chain
router.get('/:id/custody-chain', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT cc.*,
              u1.full_name AS from_name, u1.badge_number AS from_badge,
              u2.full_name AS to_name, u2.badge_number AS to_badge,
              u2.department AS to_department
       FROM custody_chain cc
       LEFT JOIN users u1 ON cc.from_user = u1.id
       JOIN users u2 ON cc.to_user = u2.id
       WHERE cc.evidence_id = $1
       ORDER BY cc.sequence_number ASC`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch custody chain' });
  }
});

module.exports = router;
