const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../utils/db');
const { authenticate, authorize } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await db.query(
      'SELECT * FROM users WHERE (username = $1 OR email = $1) AND is_active = TRUE',
      [username]
    );

    if (!result.rows[0]) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      await db.query(
        `INSERT INTO audit_logs (table_name, action, record_id, user_id, anomaly_detected, anomaly_details)
         VALUES ('users', 'FAILED_LOGIN', $1, $1, 'unauthorized_action', 'Failed login attempt')`,
        [user.id]
      );
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    await db.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);

    const { password_hash, ...safeUser } = user;
    res.json({ token, user: safeUser, expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/register (admin only)
router.post('/register', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { username, email, password, role, full_name, badge_number, department } = req.body;
    if (!username || !email || !password || !full_name) {
      return res.status(400).json({ error: 'Username, email, password, and full name are required' });
    }

    const exists = await db.query(
      'SELECT id FROM users WHERE username = $1 OR email = $2',
      [username, email]
    );
    if (exists.rows.length > 0) {
      return res.status(409).json({ error: 'Username or email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.query(
      `INSERT INTO users (username, email, password_hash, role, full_name, badge_number, department, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING id, username, email, role, full_name, badge_number, department, created_at`,
      [username, email, passwordHash, role || 'officer', full_name, badge_number, department]
    );

    res.status(201).json({ user: result.rows[0], message: 'User created successfully' });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, username, email, role, full_name, badge_number, department,
              is_active, is_verified, created_at, last_login
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// PUT /api/auth/change-password
router.put('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// GET /api/auth/users (admin only - full details)
router.get('/users', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, username, email, role, full_name, badge_number, department,
              is_active, is_verified, created_at, last_login
       FROM users ORDER BY created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/auth/active-users (all roles - for custody transfer recipient dropdown)
router.get('/active-users', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, full_name, role, badge_number, department
       FROM users
       WHERE is_active = TRUE AND id != $1
       ORDER BY full_name ASC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch active users' });
  }
});

// PUT /api/auth/users/:id/toggle (admin only)
router.put('/users/:id/toggle', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE users SET is_active = NOT is_active WHERE id = $1
       RETURNING id, username, is_active`,
      [req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle user status' });
  }
});

module.exports = router;


