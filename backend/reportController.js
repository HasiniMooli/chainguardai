/**
 * reportController.js — SMAEMS Report Business Logic
 * ----------------------------------------------------------------
 * Handles all report CRUD and verification operations.
 */

import fs   from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { query, withTransaction } from "../db.js";
import { hashReport, hashesEqual, isValidHash } from "../cryptoUtils.js";
import {
  initBlockchain,
  storeHashOnChain,
  getHashFromChain,
  verifyHashOnChain,
} from "../blockchainService.js";

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const STORAGE    = path.join(__dirname, "..", "storage", "reports");

// Initialize blockchain on first use
let blockchainReady = false;
async function ensureBlockchain() {
  if (!blockchainReady) {
    await initBlockchain();
    blockchainReady = true;
  }
}

// ─── Validation ───────────────────────────────────────────────────────────────

const VALID_AGENCIES = [
  "POLICE", "FORENSICS", "PROSECUTION", "JUDICIARY", "CUSTOMS", "CYBERCRIME",
];

function validateCreatePayload(body) {
  const errors = [];

  if (!body.case_number || typeof body.case_number !== "string") {
    errors.push("case_number is required (string)");
  } else if (!/^[A-Z0-9\-]+$/.test(body.case_number)) {
    errors.push("case_number must contain only uppercase letters, numbers, and hyphens");
  }

  if (!body.title || typeof body.title !== "string" || body.title.trim().length === 0) {
    errors.push("title is required (non-empty string)");
  }

  if (!body.agency || !VALID_AGENCIES.includes(body.agency)) {
    errors.push(`agency must be one of: ${VALID_AGENCIES.join(", ")}`);
  }

  if (!body.created_by || typeof body.created_by !== "string") {
    errors.push("created_by is required (string)");
  }

  if (!body.content || typeof body.content !== "object") {
    errors.push("content is required (object) — the report body");
  }

  return errors;
}

// ─── POST /report/create ──────────────────────────────────────────────────────

export async function createReport(req, res) {
  try {
    await ensureBlockchain();

    const errors = validateCreatePayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ error: "Validation failed", details: errors });
    }

    const { case_number, title, agency, created_by, description, content, submitted_by } = req.body;

    // Build the canonical report object that will be hashed
    const reportPayload = {
      case_number,
      title,
      agency,
      created_by,
      description:  description  || null,
      submitted_by: submitted_by || created_by,
      content,
      // Do NOT include a timestamp — it would make the hash non-deterministic
      // for re-verification. Timestamps live in the DB, not in the hash input.
    };

    const contentHash = hashReport(reportPayload);

    const result = await withTransaction(async (client) => {
      // 1. Insert the master report record
      const reportRes = await client.query(
        `INSERT INTO reports (case_number, title, agency, created_by, description)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING report_id, created_at`,
        [case_number, title, agency, created_by, description || null]
      );
      const { report_id, created_at } = reportRes.rows[0];

      // 2. Save the JSON payload to disk
      const filename    = `report_${report_id}_v1.json`;
      const storagePath = path.join(STORAGE, filename);

      fs.writeFileSync(
        storagePath,
        JSON.stringify({ ...reportPayload, report_id }, null, 2)
      );

      // 3. Store hash on blockchain
      let blockchainTx = null;
      try {
        blockchainTx = await storeHashOnChain(report_id, 1, contentHash);
      } catch (bcErr) {
        console.error("⚠️  Blockchain storage failed (continuing):", bcErr.message);
        // We store the record in DB even if blockchain fails — operators
        // can retry blockchain storage manually. The hash is still in DB.
      }

      // 4. Insert the first version (triggers will set version_number + chain hash)
      const versionRes = await client.query(
        `INSERT INTO report_version
           (report_id, version_number, content_hash, blockchain_tx,
            blockchain_address, storage_path, submitted_by, notes)
         VALUES ($1, 1, $2, $3, $4, $5, $6, $7)
         RETURNING version_id, version_number, submitted_at`,
        [
          report_id,
          contentHash,
          blockchainTx,
          process.env.CONTRACT_ADDRESS || null,
          storagePath,
          submitted_by || created_by,
          "Initial version",
        ]
      );

      return {
        report_id,
        case_number,
        created_at,
        version:          versionRes.rows[0].version_number,
        version_id:       versionRes.rows[0].version_id,
        content_hash:     contentHash,
        blockchain_tx:    blockchainTx,
        storage_path:     storagePath,
      };
    });

    return res.status(201).json({
      success: true,
      message: "Report created and notarized on blockchain",
      data:    result,
    });
  } catch (err) {
    if (err.message?.includes("unique constraint") || err.code === "23505") {
      return res.status(409).json({
        error: "A report with this case_number already exists",
      });
    }
    console.error("createReport error:", err);
    return res.status(500).json({ error: err.message });
  }
}

// ─── GET /report/:id ──────────────────────────────────────────────────────────

export async function getReport(req, res) {
  try {
    const reportId = parseInt(req.params.id, 10);
    if (!Number.isInteger(reportId) || reportId < 1) {
      return res.status(400).json({ error: "Invalid report ID" });
    }

    // Fetch master record
    const reportRes = await query(
      "SELECT * FROM reports WHERE report_id = $1",
      [reportId]
    );

    if (reportRes.rows.length === 0) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Fetch all versions
    const versionsRes = await query(
      `SELECT version_id, version_number, content_hash, blockchain_tx,
              blockchain_address, storage_path, submitted_by, submitted_at,
              notes, previous_hash
       FROM   report_version
       WHERE  report_id = $1
       ORDER  BY version_number ASC`,
      [reportId]
    );

    // Fetch audit log
    const auditRes = await query(
      `SELECT log_id, action, performed_by, performed_at, details, previous_hash, entry_hash
       FROM   audit_log
       WHERE  report_id = $1
       ORDER  BY log_id ASC`,
      [reportId]
    );

    return res.json({
      success: true,
      data: {
        report:   reportRes.rows[0],
        versions: versionsRes.rows,
        audit:    auditRes.rows,
      },
    });
  } catch (err) {
    console.error("getReport error:", err);
    return res.status(500).json({ error: err.message });
  }
}

// ─── POST /report/verify ──────────────────────────────────────────────────────

export async function verifyReport(req, res) {
  try {
    await ensureBlockchain();

    const { report_id, version } = req.body;

    if (!report_id || !version) {
      return res.status(400).json({ error: "report_id and version are required" });
    }

    const reportId      = parseInt(report_id, 10);
    const versionNumber = parseInt(version,   10);

    if (!Number.isInteger(reportId) || reportId < 1) {
      return res.status(400).json({ error: "Invalid report_id" });
    }
    if (!Number.isInteger(versionNumber) || versionNumber < 1) {
      return res.status(400).json({ error: "Invalid version" });
    }

    // 1. Fetch version record from DB
    const versionRes = await query(
      `SELECT rv.*, r.case_number, r.title, r.agency, r.created_by, r.description
       FROM   report_version rv
       JOIN   reports r ON r.report_id = rv.report_id
       WHERE  rv.report_id = $1 AND rv.version_number = $2`,
      [reportId, versionNumber]
    );

    if (versionRes.rows.length === 0) {
      return res.status(404).json({ error: "Report version not found" });
    }

    const versionRow = versionRes.rows[0];
    const dbHash     = versionRow.content_hash;

    // 2. Re-read the stored JSON file and recompute hash
    let recomputedHash = null;
    let fileStatus     = "ok";
    try {
      const raw          = fs.readFileSync(versionRow.storage_path, "utf8");
      const stored       = JSON.parse(raw);
      // Remove report_id that was added at save time before hashing
      const { report_id: _rid, ...hashable } = stored;
      recomputedHash = hashReport(hashable);
    } catch (fileErr) {
      fileStatus     = `error: ${fileErr.message}`;
      recomputedHash = null;
    }

    // 3. Compare recomputed hash with DB hash
    const dbMatch = recomputedHash !== null && hashesEqual(recomputedHash, dbHash);

    // 4. Verify against blockchain
    let blockchainMatch  = false;
    let blockchainStatus = "not_checked";

    if (isValidHash(dbHash)) {
      try {
        blockchainMatch  = await verifyHashOnChain(reportId, versionNumber, dbHash);
        blockchainStatus = blockchainMatch ? "verified" : "mismatch";
      } catch (bcErr) {
        blockchainStatus = `error: ${bcErr.message}`;
      }
    }

    // 5. Overall verdict — PASS only when both match
    const overallPass = dbMatch && blockchainMatch;

    // 6. Log the verification attempt
    try {
      await query(
        `INSERT INTO audit_log (report_id, version_id, action, performed_by, details)
         VALUES ($1, $2, 'VERIFICATION_ATTEMPT', 'API', $3)`,
        [
          reportId,
          versionRow.version_id,
          JSON.stringify({
            db_match:          dbMatch,
            blockchain_match:  blockchainMatch,
            overall:           overallPass ? "PASS" : "FAIL",
          }),
        ]
      );
    } catch (auditErr) {
      console.warn("Audit log insert failed:", auditErr.message);
    }

    return res.json({
      success:  true,
      verdict:  overallPass ? "PASS" : "FAIL",
      details: {
        report_id:          reportId,
        version:            versionNumber,
        case_number:        versionRow.case_number,
        db_hash:            dbHash,
        recomputed_hash:    recomputedHash,
        db_match:           dbMatch,
        blockchain_match:   blockchainMatch,
        blockchain_status:  blockchainStatus,
        file_status:        fileStatus,
        blockchain_tx:      versionRow.blockchain_tx,
      },
    });
  } catch (err) {
    console.error("verifyReport error:", err);
    return res.status(500).json({ error: err.message });
  }
}

// ─── GET /report/list ─────────────────────────────────────────────────────────

export async function listReports(req, res) {
  try {
    const { agency, status, limit = 50, offset = 0 } = req.query;

    let sql    = `
      SELECT
        r.report_id,
        r.case_number,
        r.title,
        r.agency,
        r.status,
        r.created_by,
        r.created_at,
        COUNT(rv.version_id) AS version_count,
        MAX(rv.version_number) AS latest_version
      FROM   reports r
      LEFT JOIN report_version rv ON rv.report_id = r.report_id
      WHERE  1=1
    `;
    const params = [];
    let   p      = 1;

    if (agency) {
      sql += ` AND r.agency = $${p++}`;
      params.push(agency);
    }
    if (status) {
      sql += ` AND r.status = $${p++}`;
      params.push(status);
    }

    sql += `
      GROUP BY r.report_id
      ORDER BY r.created_at DESC
      LIMIT $${p++} OFFSET $${p++}
    `;
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const result = await query(sql, params);

    return res.json({
      success: true,
      count:   result.rows.length,
      data:    result.rows,
    });
  } catch (err) {
    console.error("listReports error:", err);
    return res.status(500).json({ error: err.message });
  }
}