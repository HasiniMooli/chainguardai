const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authenticate, authorize } = require('../middleware/auth');

// ============================================================
// DASHBOARD
// ============================================================

// GET /api/dashboard/stats
router.get('/stats', authenticate, async (req, res) => {
  try {
    const stats = await db.query('SELECT * FROM v_dashboard_stats');
    
    // Recent activity (last 10 audit logs)
    const recentActivity = await db.query(
      `SELECT al.*, u.full_name AS user_name, u.role AS user_role
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT 10`
    );

    // Evidence by status
    const byStatus = await db.query(
      `SELECT status, COUNT(*) as count
       FROM evidence GROUP BY status ORDER BY count DESC`
    );

    // Anomalies by type
    const anomalyBreakdown = await db.query(
      `SELECT anomaly_type, COUNT(*) as count
       FROM anomaly_records WHERE resolved = FALSE
       GROUP BY anomaly_type ORDER BY count DESC`
    );

    // Top flagged evidence
    const flaggedEvidence = await db.query(
      `SELECT e.evidence_code, e.title, e.integrity_score, e.status,
              u.full_name AS holder_name
       FROM evidence e
       JOIN users u ON e.current_holder = u.id
       WHERE e.integrity_score < 70 OR e.status = 'flagged'
       ORDER BY e.integrity_score ASC
       LIMIT 5`
    );

    // Transfers in last 7 days (chart data)
    const transferTrend = await db.query(
      `SELECT DATE_TRUNC('day', transfer_at)::DATE AS day, COUNT(*) as count
       FROM custody_chain
       WHERE transfer_at >= NOW() - INTERVAL '7 days'
       GROUP BY day ORDER BY day`
    );

    res.json({
      stats: stats.rows[0],
      recentActivity: recentActivity.rows,
      byStatus: byStatus.rows,
      anomalyBreakdown: anomalyBreakdown.rows,
      flaggedEvidence: flaggedEvidence.rows,
      transferTrend: transferTrend.rows
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

// ============================================================
// AUDIT LOGS
// ============================================================

// GET /api/dashboard/logs
router.get('/logs', authenticate, async (req, res) => {
  try {
    const { table_name, action, user_id, anomaly, date_from, date_to, page = 1, limit = 50 } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (table_name) { conditions.push(`al.table_name = $${idx++}`); params.push(table_name); }
    if (action) { conditions.push(`al.action = $${idx++}`); params.push(action); }
    if (user_id) { conditions.push(`al.user_id = $${idx++}`); params.push(user_id); }
    if (anomaly && anomaly !== 'all') { conditions.push(`al.anomaly_detected = $${idx++}`); params.push(anomaly); }
    if (date_from) { conditions.push(`al.created_at >= $${idx++}`); params.push(date_from); }
    if (date_to) { conditions.push(`al.created_at <= $${idx++}`); params.push(date_to); }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const countResult = await db.query(
      `SELECT COUNT(*) FROM audit_logs al ${whereClause}`, params
    );

    params.push(parseInt(limit), offset);
    const result = await db.query(
      `SELECT al.*, u.full_name AS user_name, u.role AS user_role
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ${whereClause}
       ORDER BY al.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      params
    );

    res.json({
      logs: result.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      pages: Math.ceil(parseInt(countResult.rows[0].count) / parseInt(limit))
    });
  } catch (err) {
    console.error('Logs error:', err);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// ============================================================
// ANOMALIES
// ============================================================

// GET /api/dashboard/anomalies
router.get('/anomalies', authenticate, async (req, res) => {
  try {
    const { resolved, evidence_id } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (resolved !== undefined) { 
      conditions.push(`ar.resolved = $${idx++}`); 
      params.push(resolved === 'true'); 
    }
    if (evidence_id) { 
      conditions.push(`ar.evidence_id = $${idx++}`); 
      params.push(evidence_id); 
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const result = await db.query(
      `SELECT ar.*, 
              e.evidence_code, e.title AS evidence_title,
              u.full_name AS user_name
       FROM anomaly_records ar
       LEFT JOIN evidence e ON ar.evidence_id = e.id
       LEFT JOIN users u ON ar.user_id = u.id
       ${whereClause}
       ORDER BY ar.detected_at DESC`,
      params
    );

    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch anomalies' });
  }
});

// PUT /api/dashboard/anomalies/:id/resolve
router.put('/anomalies/:id/resolve', authenticate, authorize('admin', 'analyst'), async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE anomaly_records 
       SET resolved = TRUE, resolved_by = $1, resolved_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.user.id, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Anomaly not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to resolve anomaly' });
  }
});

// ============================================================
// NOTIFICATIONS
// ============================================================

// GET /api/dashboard/notifications
router.get('/notifications', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT n.*, e.evidence_code 
       FROM notifications n
       LEFT JOIN evidence e ON n.related_evidence_id = e.id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    const unread = result.rows.filter(n => !n.is_read).length;
    res.json({ notifications: result.rows, unread });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// PUT /api/dashboard/notifications/read-all
router.put('/notifications/read-all', authenticate, async (req, res) => {
  try {
    await db.query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
      [req.user.id]
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications' });
  }
});

// PUT /api/dashboard/notifications/:id/read
router.put('/notifications/:id/read', authenticate, async (req, res) => {
  try {
    await db.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ message: 'Notification marked as read' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification' });
  }
});

// ============================================================
// REPORTS & EXPORT
// ============================================================

// GET /api/dashboard/reports/audit-trail?evidence_id=xxx
router.get('/reports/audit-trail', authenticate, async (req, res) => {
  try {
    const { evidence_id } = req.query;
    let query, params;

    if (evidence_id) {
      query = `
        SELECT al.created_at, al.table_name, al.action, al.anomaly_detected, al.anomaly_details,
               u.full_name AS user_name, u.role,
               al.new_values
        FROM audit_logs al
        LEFT JOIN users u ON al.user_id = u.id
        WHERE al.record_id = $1 OR 
              (al.new_values->>'evidence_id') = $1
        ORDER BY al.created_at ASC`;
      params = [evidence_id];
    } else {
      query = `
        SELECT al.created_at, al.table_name, al.action, al.anomaly_detected, al.anomaly_details,
               u.full_name AS user_name, u.role,
               al.new_values
        FROM audit_logs al
        LEFT JOIN users u ON al.user_id = u.id
        ORDER BY al.created_at DESC
        LIMIT 1000`;
      params = [];
    }

    const result = await db.query(query, params);

    if (req.query.format === 'csv') {
      const rows = result.rows;
      const headers = ['Timestamp', 'Table', 'Action', 'User', 'Role', 'Anomaly', 'Details'];
      const csvRows = rows.map(r => [
        new Date(r.created_at).toISOString(),
        r.table_name,
        r.action,
        r.user_name || 'System',
        r.role || '',
        r.anomaly_detected || 'none',
        r.anomaly_details || ''
      ]);

      const csv = [headers, ...csvRows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit-trail-${Date.now()}.csv"`);
      return res.send(csv);
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

// GET /api/dashboard/reports/custody?evidence_id=xxx&format=csv
router.get('/reports/custody', authenticate, async (req, res) => {
  try {
    const { evidence_id, format } = req.query;
    let whereClause = '';
    let params = [];

    if (evidence_id) {
      whereClause = 'WHERE cc.evidence_id = $1';
      params = [evidence_id];
    }

    const result = await db.query(
      `SELECT e.evidence_code, e.title, e.sha256_hash, e.status, e.integrity_score,
              cc.sequence_number, cc.transfer_at,
              u1.full_name AS from_user, u1.badge_number AS from_badge,
              u2.full_name AS to_user, u2.badge_number AS to_badge,
              cc.transfer_reason, cc.location, cc.anomaly_flag, cc.notes
       FROM custody_chain cc
       JOIN evidence e ON cc.evidence_id = e.id
       LEFT JOIN users u1 ON cc.from_user = u1.id
       JOIN users u2 ON cc.to_user = u2.id
       ${whereClause}
       ORDER BY e.evidence_code, cc.sequence_number`,
      params
    );

    if (format === 'csv') {
      const headers = ['Evidence Code', 'Title', 'SHA256 Hash', 'Status', 'Integrity Score',
        'Step', 'Transfer Time', 'From', 'From Badge', 'To', 'To Badge',
        'Reason', 'Location', 'Anomaly', 'Notes'];
      const csvRows = result.rows.map(r => [
        r.evidence_code, r.title, r.sha256_hash, r.status, r.integrity_score,
        r.sequence_number, new Date(r.transfer_at).toISOString(),
        r.from_user || 'Initial Upload', r.from_badge || '',
        r.to_user, r.to_badge || '', r.transfer_reason,
        r.location || '', r.anomaly_flag || 'none', r.notes || ''
      ]);

      const csv = [headers, ...csvRows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="custody-chain-${Date.now()}.csv"`);
      return res.send(csv);
    }

    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate custody report' });
  }
});

module.exports = router;
