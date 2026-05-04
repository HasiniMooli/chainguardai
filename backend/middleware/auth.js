const jwt = require('jsonwebtoken');
const db = require('../utils/db');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const result = await db.query(
      'SELECT id, username, email, role, full_name, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (!result.rows[0] || !result.rows[0].is_active) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required roles: ${roles.join(', ')}. Your role: ${req.user.role}`
      });
    }
    next();
  };
};

// Log action to audit_logs manually (for non-trigger actions like verification)
const logAction = async (userId, action, tableName, recordId, newValues, anomaly = 'none', anomalyDetails = null) => {
  try {
    await db.query(
      `INSERT INTO audit_logs (table_name, action, record_id, user_id, new_values, anomaly_detected, anomaly_details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [tableName, action, recordId, userId, JSON.stringify(newValues), anomaly, anomalyDetails]
    );
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }
};

module.exports = { authenticate, authorize, logAction };
