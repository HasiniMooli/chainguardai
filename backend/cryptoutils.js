/**
 * cryptoUtils.js — SMAEMS Cryptographic Utilities
 * --------------------------------------------------
 * SHA-256 hashing with deterministic key sorting.
 * All hashes are returned as 0x-prefixed lowercase hex strings.
 */

import crypto from "crypto";

const DOMAIN_PREFIX = "REPORT:";

/**
 * Recursively sort an object's keys so that JSON serialization
 * is deterministic regardless of insertion order.
 *
 * @param {any} value  Any JSON-serializable value
 * @returns {any}      Same value with all object keys sorted
 */
function sortKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }

  if (value !== null && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = sortKeysDeep(value[key]);
        return acc;
      }, {});
  }

  return value;
}

/**
 * Serialize a report object to a canonical JSON string.
 * Keys are sorted at all levels to guarantee determinism.
 *
 * @param {Object} reportData  The report object
 * @returns {string}           Canonical JSON string
 */
export function canonicalJSON(reportData) {
  const sorted = sortKeysDeep(reportData);
  return JSON.stringify(sorted);
}

/**
 * Hash an arbitrary string using SHA-256.
 *
 * @param {string} data  Input string
 * @returns {string}     0x-prefixed lowercase hex hash
 */
export function sha256Hex(data) {
  return "0x" + crypto.createHash("sha256").update(data, "utf8").digest("hex");
}

/**
 * Compute the canonical SHA-256 hash of a report object.
 *
 * The hash is computed over:
 *   DOMAIN_PREFIX + canonicalJSON(reportData)
 *
 * This domain separation prevents hash collisions across different
 * data types and makes the hash purpose explicit.
 *
 * @param {Object} reportData  The report object to hash
 * @returns {string}           0x-prefixed hex SHA-256 hash
 */
export function hashReport(reportData) {
  if (!reportData || typeof reportData !== "object") {
    throw new TypeError("hashReport: reportData must be a non-null object");
  }

  const canonical = canonicalJSON(reportData);
  const payload   = DOMAIN_PREFIX + canonical;

  return sha256Hex(payload);
}

/**
 * Compute the hash of an audit log entry for chain integrity.
 *
 * @param {Object} auditEntry   The audit log entry object
 * @param {string} previousHash The hash of the previous audit entry (or "GENESIS")
 * @returns {string}            0x-prefixed hex SHA-256 hash
 */
export function hashAuditEntry(auditEntry, previousHash = "GENESIS") {
  const canonical = canonicalJSON(auditEntry);
  const payload   = "AUDIT:" + canonical + "|PREV:" + previousHash;
  return sha256Hex(payload);
}

/**
 * Validate that a string is a well-formed 0x-prefixed hex SHA-256 hash.
 *
 * @param {string} hash
 * @returns {boolean}
 */
export function isValidHash(hash) {
  return typeof hash === "string" && /^0x[a-f0-9]{64}$/.test(hash);
}

/**
 * Compare two hashes in constant time to prevent timing attacks.
 *
 * @param {string} hashA
 * @param {string} hashB
 * @returns {boolean}
 */
export function hashesEqual(hashA, hashB) {
  if (!isValidHash(hashA) || !isValidHash(hashB)) return false;

  const bufA = Buffer.from(hashA.slice(2), "hex");
  const bufB = Buffer.from(hashB.slice(2), "hex");

  return crypto.timingSafeEqual(bufA, bufB);
}