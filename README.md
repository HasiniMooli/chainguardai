# ⬡ ChainGuard AI
## Temporal Evidence Integrity & Audit System

A production-ready, full-stack forensic evidence management system with cryptographic verification, immutable audit trails, rule-based anomaly detection, and temporal versioning.

---

## 📁 Project Structure

```
chainguard/
├── database/
│   └── schema.sql              # Full PostgreSQL schema + all triggers
├── backend/
│   ├── server.js               # Express server entry point
│   ├── package.json
│   ├── .env.example
│   ├── utils/
│   │   └── db.js               # PostgreSQL connection pool
│   ├── middleware/
│   │   └── auth.js             # JWT authentication + RBAC
│   └── routes/
│       ├── auth.js             # Login, register, user management
│       ├── evidence.js         # Upload, verify, transfer, list
│       └── dashboard.js        # Stats, logs, anomalies, notifications, reports
└── frontend/
    ├── package.json
    ├── public/
    │   └── index.html
    └── src/
        ├── index.js
        ├── index.css            # Global dark forensic theme
        ├── App.js               # Router + protected routes
        ├── context/
        │   └── AuthContext.js  # Auth state management
        ├── utils/
        │   └── api.js          # Axios instance with interceptors
        ├── components/
        │   └── Sidebar.js      # Navigation sidebar
        └── pages/
            ├── Login.js
            ├── Dashboard.js
            ├── EvidenceList.js
            ├── EvidenceDetail.js
            ├── UploadEvidence.js
            ├── VerifyEvidence.js
            ├── CustodyTransfer.js
            ├── AuditLogs.js
            ├── Anomalies.js
            ├── Reports.js
            ├── Notifications.js
            └── UserManagement.js
```

---

## 🚀 Quick Setup

### Prerequisites
- Node.js v18+
- PostgreSQL 14+
- npm

### Option A: Automated Setup (Linux/macOS)
```bash
chmod +x setup.sh
./setup.sh
```

### Option B: Manual Setup

1. Prerequisites
Before starting, ensure you have the following installed and configured:

Node.js & npm: To run the backend and frontend environments.

PostgreSQL: To host the application database.

Ganache: A personal blockchain for Ethereum development used to deploy contracts and run tests.

MetaMask: A browser extension to manage accounts and sign transactions. Connect it to your Ganache RPC server (usually [http://127.0.0.1:7545](http://127.0.0.1:7545)) to interact with the local network.

2. Database Setup
Bash
# Create database
psql -U postgres -c "CREATE DATABASE chainguard;"

# Run full schema (creates all tables, triggers, views, sample data)
psql -U postgres -d chainguard -f database/schema.sql
3. Backend Setup
Bash
cd backend

# Create .env file
cp .env.example .env
# Edit .env with your PostgreSQL credentials and Ganache RPC URL

# Install dependencies
npm install

# Create uploads directory
mkdir -p uploads

# Start backend (port 5000)
npm start
# or for development with auto-reload:
npm run dev
4. Frontend Setup
Bash
cd frontend

# Install dependencies
npm install

# Start frontend (port 3000)
npm start
5. Open Browser
Ensure your MetaMask extension is active and set to the local Ganache network.

## 🔐 Demo Credentials

| Username | Password | Role |
|---|---|---|
| `admin` | `Admin@123` | Administrator |
| `officer_jane` | `Admin@123` | Field Officer |
| `officer_bob` | `Admin@123` | Field Officer |
| `analyst_alice` | `Admin@123` | Forensic Analyst |

---

## 🗄️ Database Architecture

### Tables
| Table | Purpose | Immutable? |
|---|---|---|
| `users` | User accounts with roles | Partial (updates allowed) |
| `evidence` | Evidence records with SHA-256 hashes | No DELETE, limited UPDATE |
| `custody_chain` | Chain of custody transfers | **Fully immutable** |
| `evidence_history` | SCD Type 2 temporal versioning | **Fully immutable** |
| `audit_logs` | System audit trail (trigger-written) | **Fully immutable** |
| `anomaly_records` | Detected anomalies | No DELETE |
| `notifications` | User notifications | is_read update allowed |

### PostgreSQL Triggers
| Trigger | Table | Purpose |
|---|---|---|
| `trg_generate_evidence_code` | evidence | Auto-generate EVD-YYYY-NNNNN codes |
| `trg_audit_evidence` | evidence | Audit log + SCD Type 2 history on INSERT/UPDATE |
| `trg_validate_custody` | custody_chain | Validate transfer rules + anomaly detection |
| `trg_audit_users` | users | Log user creation/updates |
| `trg_notify_evidence_upload` | evidence | Notify admins/analysts on new evidence |
| `trg_recalculate_integrity` | anomaly_records | Recalculate integrity score on new anomaly |
| `trg_custody_chain_immutable` | custody_chain | Block UPDATE/DELETE |
| `trg_audit_logs_immutable` | audit_logs | Block UPDATE/DELETE |
| `trg_evidence_history_immutable` | evidence_history | Block UPDATE/DELETE |

### Views
- `v_dashboard_stats` — Real-time dashboard statistics
- `v_evidence_detail` — Evidence with joined user info
- `v_custody_chain_detail` — Custody chain with user names

---

## 🔌 API Endpoints

### Authentication
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Login, get JWT token |
| POST | `/api/auth/register` | Admin | Create new user |
| GET | `/api/auth/me` | Authenticated | Get own profile |
| GET | `/api/auth/users` | Admin | List all users |
| PUT | `/api/auth/users/:id/toggle` | Admin | Activate/deactivate user |
| PUT | `/api/auth/change-password` | Authenticated | Change password |

### Evidence
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/evidence/upload` | Admin, Officer | Upload evidence file |
| POST | `/api/evidence/verify` | All | Re-upload + verify hash |
| GET | `/api/evidence` | All | List evidence (filtered) |
| GET | `/api/evidence/:id` | All | Get evidence details + custody + history |
| POST | `/api/evidence/:id/transfer` | Admin, Officer | Transfer custody |
| GET | `/api/evidence/:id/custody-chain` | All | Get custody chain |

### Dashboard & Reports
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/api/dashboard/stats` | All | Dashboard statistics |
| GET | `/api/dashboard/logs` | Admin, Analyst | Audit logs with filters |
| GET | `/api/dashboard/anomalies` | Admin, Analyst | Anomaly records |
| PUT | `/api/dashboard/anomalies/:id/resolve` | Admin, Analyst | Resolve anomaly |
| GET | `/api/dashboard/notifications` | All | User notifications |
| PUT | `/api/dashboard/notifications/read-all` | All | Mark all read |
| GET | `/api/dashboard/reports/audit-trail` | Admin, Analyst | Audit trail (JSON/CSV) |
| GET | `/api/dashboard/reports/custody` | Admin, Analyst | Custody report (JSON/CSV) |

---

## 🧠 Anomaly Detection Rules

All implemented as **rule-based heuristics** (no ML):

| Rule | Trigger Condition | Integrity Deduction | Severity |
|---|---|---|---|
| Unusual Hours | Transfer before 6AM or after 11PM | -10 points | 3/5 |
| Rapid Transfer | 3+ transfers in 1 hour (ping-pong) | -20 points | 4/5 |
| Long Delay | No transfer for 30+ days | -5 points | 2/5 |
| Unauthorized Action | Failed login, hash mismatch | -varies | 5/5 |

Anomalies are detected inside the PostgreSQL trigger `trg_validate_custody`.

---

## 🔒 Security Features

- **JWT Authentication** with 8-hour expiry
- **bcrypt password hashing** (10 salt rounds)
- **RBAC**: Admin / Officer / Analyst roles
- **SHA-256 file hashing** for tamper detection
- **Immutable records**: No UPDATE/DELETE on custody_chain, audit_logs, evidence_history
- **Rate limiting**: 500 req/15min general, 20 req/15min auth
- **Helmet.js** security headers
- **CORS** configured for frontend origin

---

## 📊 Integrity Score System

Evidence starts with score **100/100**.

Score is deducted based on:
- Each anomaly: **-10 points**
- Each critical anomaly (severity ≥ 4): **additional -15 points**
- Evidence is automatically flagged if score drops below **30**

Score is recalculated by trigger `trg_recalculate_integrity` on every new anomaly.

---

## 🧪 Testing the System

1. **Login** as `admin`
2. **Upload Evidence** — Go to Upload, select any file
3. **View Evidence Detail** — See SHA-256 hash, initial custody record
4. **Transfer Custody** — Transfer to `officer_jane` or `officer_bob`
5. **Verify Evidence** — Re-upload the same file; should show ✓ MATCH
6. **Tamper Test** — Modify the file slightly and re-verify; should show 🚨 TAMPERED
7. **View Audit Logs** — All actions are immutably logged
8. **Check Anomalies** — Rapid transfers trigger anomaly detection
9. **Export CSV** — Reports page → Export Chain of Custody

---

## 🛠️ Environment Variables

```env
PORT=5000
NODE_ENV=development

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=chainguard
DB_USER=postgres
DB_PASSWORD=your_password

# JWT
JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=8h

# File Upload
UPLOAD_DIR=uploads
MAX_FILE_SIZE=52428800   # 50MB

# CORS
FRONTEND_URL=http://localhost:3000
```
