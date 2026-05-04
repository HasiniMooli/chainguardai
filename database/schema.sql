-- ============================================================
-- ChainGuard AI - Complete PostgreSQL Schema
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE user_role AS ENUM ('admin', 'officer', 'analyst');
CREATE TYPE evidence_status AS ENUM ('active', 'transferred', 'verified', 'flagged', 'closed');
CREATE TYPE anomaly_type AS ENUM ('unusual_hours', 'rapid_transfer', 'long_delay', 'unauthorized_action', 'none');
CREATE TYPE notification_type AS ENUM ('assignment', 'transfer', 'suspicious', 'verification', 'alert');

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'officer',
    full_name VARCHAR(255) NOT NULL,
    badge_number VARCHAR(50),
    department VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login TIMESTAMP WITH TIME ZONE
);

-- ============================================================
-- EVIDENCE TABLE (append-only, no UPDATE/DELETE)
-- ============================================================
CREATE TABLE evidence (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    evidence_code VARCHAR(100) UNIQUE NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    file_name VARCHAR(500) NOT NULL,
    file_path VARCHAR(1000) NOT NULL,
    file_size BIGINT NOT NULL,
    file_type VARCHAR(100),
    sha256_hash VARCHAR(64) NOT NULL,
    status evidence_status DEFAULT 'active',
    integrity_score INTEGER DEFAULT 100 CHECK (integrity_score >= 0 AND integrity_score <= 100),
    uploaded_by UUID NOT NULL REFERENCES users(id),
    current_holder UUID NOT NULL REFERENCES users(id),
    case_number VARCHAR(200),
    tags TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================
-- EVIDENCE HISTORY TABLE (SCD Type 2 - Temporal Versioning)
-- ============================================================
CREATE TABLE evidence_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    evidence_id UUID NOT NULL REFERENCES evidence(id),
    status evidence_status NOT NULL,
    holder_id UUID NOT NULL REFERENCES users(id),
    integrity_score INTEGER,
    changed_by UUID NOT NULL REFERENCES users(id),
    change_reason TEXT,
    valid_from TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    valid_to TIMESTAMP WITH TIME ZONE,  -- NULL means current record
    is_current BOOLEAN DEFAULT TRUE
);

-- ============================================================
-- CUSTODY CHAIN TABLE (append-only, no UPDATE/DELETE)
-- ============================================================
CREATE TABLE custody_chain (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    evidence_id UUID NOT NULL REFERENCES evidence(id),
    from_user UUID REFERENCES users(id),  -- NULL for initial upload
    to_user UUID NOT NULL REFERENCES users(id),
    transfer_reason TEXT NOT NULL,
    location VARCHAR(500),
    transfer_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    verified BOOLEAN DEFAULT FALSE,
    notes TEXT,
    anomaly_flag anomaly_type DEFAULT 'none',
    sequence_number INTEGER NOT NULL DEFAULT 1
);

-- ============================================================
-- AUDIT LOGS TABLE (written by triggers only)
-- ============================================================
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    table_name VARCHAR(100) NOT NULL,
    action VARCHAR(50) NOT NULL,
    record_id UUID,
    user_id UUID REFERENCES users(id),
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    session_id VARCHAR(255),
    anomaly_detected anomaly_type DEFAULT 'none',
    anomaly_details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================
-- ANOMALY RECORDS TABLE
-- ============================================================
CREATE TABLE anomaly_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    evidence_id UUID REFERENCES evidence(id),
    user_id UUID REFERENCES users(id),
    anomaly_type anomaly_type NOT NULL,
    description TEXT NOT NULL,
    severity INTEGER DEFAULT 1 CHECK (severity BETWEEN 1 AND 5),
    resolved BOOLEAN DEFAULT FALSE,
    resolved_by UUID REFERENCES users(id),
    resolved_at TIMESTAMP WITH TIME ZONE,
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================
-- NOTIFICATIONS TABLE
-- ============================================================
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    type notification_type NOT NULL,
    title VARCHAR(500) NOT NULL,
    message TEXT NOT NULL,
    related_evidence_id UUID REFERENCES evidence(id),
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================
-- SESSIONS TABLE (for tracking active sessions)
-- ============================================================
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    token_hash VARCHAR(255) NOT NULL,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    is_active BOOLEAN DEFAULT TRUE
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX idx_evidence_uploaded_by ON evidence(uploaded_by);
CREATE INDEX idx_evidence_current_holder ON evidence(current_holder);
CREATE INDEX idx_evidence_status ON evidence(status);
CREATE INDEX idx_evidence_created_at ON evidence(created_at);
CREATE INDEX idx_evidence_code ON evidence(evidence_code);

CREATE INDEX idx_custody_evidence_id ON custody_chain(evidence_id);
CREATE INDEX idx_custody_from_user ON custody_chain(from_user);
CREATE INDEX idx_custody_to_user ON custody_chain(to_user);
CREATE INDEX idx_custody_transfer_at ON custody_chain(transfer_at);

CREATE INDEX idx_audit_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_table_name ON audit_logs(table_name);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at);
CREATE INDEX idx_audit_anomaly ON audit_logs(anomaly_detected);

CREATE INDEX idx_history_evidence_id ON evidence_history(evidence_id);
CREATE INDEX idx_history_valid_from ON evidence_history(valid_from);
CREATE INDEX idx_history_is_current ON evidence_history(is_current);

CREATE INDEX idx_anomaly_evidence ON anomaly_records(evidence_id);
CREATE INDEX idx_anomaly_user ON anomaly_records(user_id);
CREATE INDEX idx_anomaly_type ON anomaly_records(anomaly_type);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(is_read);

-- ============================================================
-- IMMUTABILITY: Prevent UPDATE/DELETE on critical tables
-- ============================================================
CREATE OR REPLACE FUNCTION prevent_modification()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE is not allowed on table %. Records are immutable.', TG_TABLE_NAME;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        -- Allow only status and integrity_score updates on evidence, and is_read on notifications
        IF TG_TABLE_NAME = 'evidence' THEN
            -- Allow limited updates to evidence (status, integrity_score, current_holder, updated_at)
            RETURN NEW;
        ELSIF TG_TABLE_NAME = 'notifications' THEN
            -- Allow marking notifications as read
            IF OLD.is_read = FALSE AND NEW.is_read = TRUE THEN
                RETURN NEW;
            END IF;
        ELSIF TG_TABLE_NAME = 'anomaly_records' THEN
            -- Allow resolving anomalies
            IF OLD.resolved = FALSE AND NEW.resolved = TRUE THEN
                RETURN NEW;
            END IF;
        ELSIF TG_TABLE_NAME = 'users' THEN
            -- Allow user updates (last_login, password, etc.)
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'UPDATE is not allowed on table % for this operation. Records are immutable.', TG_TABLE_NAME;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_custody_chain_immutable
    BEFORE UPDATE OR DELETE ON custody_chain
    FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_evidence_history_immutable
    BEFORE UPDATE OR DELETE ON evidence_history
    FOR EACH ROW EXECUTE FUNCTION prevent_modification();

-- ============================================================
-- TRIGGER: Auto-generate evidence code
-- ============================================================
CREATE OR REPLACE FUNCTION generate_evidence_code()
RETURNS TRIGGER AS $$
DECLARE
    year_part VARCHAR(4);
    seq_num INTEGER;
    new_code VARCHAR(100);
BEGIN
    year_part := TO_CHAR(NOW(), 'YYYY');
    SELECT COUNT(*) + 1 INTO seq_num FROM evidence 
    WHERE EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM NOW());
    new_code := 'EVD-' || year_part || '-' || LPAD(seq_num::TEXT, 5, '0');
    NEW.evidence_code := new_code;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_generate_evidence_code
    BEFORE INSERT ON evidence
    FOR EACH ROW
    WHEN (NEW.evidence_code IS NULL OR NEW.evidence_code = '')
    EXECUTE FUNCTION generate_evidence_code();

-- ============================================================
-- TRIGGER: Audit log on evidence INSERT/UPDATE
-- ============================================================
CREATE OR REPLACE FUNCTION audit_evidence_changes()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (table_name, action, record_id, user_id, new_values)
        VALUES ('evidence', 'INSERT', NEW.id, NEW.uploaded_by, row_to_json(NEW)::JSONB);
        
        -- Create initial evidence history record (SCD Type 2)
        INSERT INTO evidence_history (evidence_id, status, holder_id, integrity_score, changed_by, valid_from, is_current)
        VALUES (NEW.id, NEW.status, NEW.current_holder, NEW.integrity_score, NEW.uploaded_by, NOW(), TRUE);
        
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (table_name, action, record_id, user_id, old_values, new_values)
        VALUES ('evidence', 'UPDATE', NEW.id, NEW.uploaded_by, row_to_json(OLD)::JSONB, row_to_json(NEW)::JSONB);
        
        -- SCD Type 2: Close current history record and open new one
        IF OLD.status != NEW.status OR OLD.current_holder != NEW.current_holder OR OLD.integrity_score != NEW.integrity_score THEN
            UPDATE evidence_history 
            SET valid_to = NOW(), is_current = FALSE 
            WHERE evidence_id = NEW.id AND is_current = TRUE;
            
            INSERT INTO evidence_history (evidence_id, status, holder_id, integrity_score, changed_by, valid_from, is_current)
            VALUES (NEW.id, NEW.status, NEW.current_holder, NEW.integrity_score, NEW.uploaded_by, NOW(), TRUE);
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_evidence
    AFTER INSERT OR UPDATE ON evidence
    FOR EACH ROW EXECUTE FUNCTION audit_evidence_changes();

-- ============================================================
-- TRIGGER: Validate custody transfer + anomaly detection
-- ============================================================
CREATE OR REPLACE FUNCTION validate_custody_transfer()
RETURNS TRIGGER AS $$
DECLARE
    last_holder UUID;
    last_transfer_time TIMESTAMP WITH TIME ZONE;
    transfer_count_1hr INTEGER;
    current_hour INTEGER;
    last_seq INTEGER;
    anomaly anomaly_type := 'none';
    anomaly_desc TEXT := '';
    integrity_deduction INTEGER := 0;
    notif_title TEXT;
    notif_message TEXT;
BEGIN
    -- Get last custody record for this evidence
    SELECT to_user, transfer_at 
    INTO last_holder, last_transfer_time
    FROM custody_chain 
    WHERE evidence_id = NEW.evidence_id 
    ORDER BY sequence_number DESC 
    LIMIT 1;
    
    -- Get last sequence number
    SELECT COALESCE(MAX(sequence_number), 0) INTO last_seq
    FROM custody_chain WHERE evidence_id = NEW.evidence_id;
    NEW.sequence_number := last_seq + 1;

    -- RULE 1: from_user must match previous holder (except for first transfer)
    IF last_holder IS NOT NULL AND NEW.from_user IS DISTINCT FROM last_holder THEN
        RAISE EXCEPTION 'Invalid custody transfer: from_user (%) does not match current holder (%).', NEW.from_user, last_holder;
    END IF;

    -- RULE 2: No self-transfer
    IF NEW.from_user IS NOT NULL AND NEW.from_user = NEW.to_user THEN
        RAISE EXCEPTION 'Invalid custody transfer: self-transfer is not allowed.';
    END IF;

    -- RULE 3: Check unusual hours (before 6am or after 11pm)
    current_hour := EXTRACT(HOUR FROM NEW.transfer_at);
    IF current_hour < 6 OR current_hour >= 23 THEN
        anomaly := 'unusual_hours';
        anomaly_desc := 'Transfer occurred at unusual hour: ' || current_hour || ':00';
        integrity_deduction := integrity_deduction + 10;
    END IF;

    -- RULE 4: Check rapid transfers (ping-pong) - more than 3 transfers in 1 hour
    SELECT COUNT(*) INTO transfer_count_1hr
    FROM custody_chain
    WHERE evidence_id = NEW.evidence_id
    AND transfer_at >= NOW() - INTERVAL '1 hour';
    
    IF transfer_count_1hr >= 3 THEN
        anomaly := 'rapid_transfer';
        anomaly_desc := anomaly_desc || ' Rapid transfers detected: ' || transfer_count_1hr || ' in last hour.';
        integrity_deduction := integrity_deduction + 20;
    END IF;

    -- RULE 5: Long delay (more than 30 days since last transfer)
    IF last_transfer_time IS NOT NULL AND 
       NOW() - last_transfer_time > INTERVAL '30 days' THEN
        IF anomaly = 'none' THEN anomaly := 'long_delay'; END IF;
        anomaly_desc := anomaly_desc || ' Long delay: ' || 
            EXTRACT(DAYS FROM (NOW() - last_transfer_time)) || ' days since last transfer.';
        integrity_deduction := integrity_deduction + 5;
    END IF;

    NEW.anomaly_flag := anomaly;

    -- Log this custody transfer
    INSERT INTO audit_logs (table_name, action, record_id, user_id, new_values, anomaly_detected, anomaly_details)
    VALUES ('custody_chain', 'INSERT', NEW.id, NEW.to_user, 
            jsonb_build_object('evidence_id', NEW.evidence_id, 'from_user', NEW.from_user, 
                               'to_user', NEW.to_user, 'transfer_reason', NEW.transfer_reason),
            anomaly, anomaly_desc);

    -- Record anomaly if detected
    IF anomaly != 'none' THEN
        INSERT INTO anomaly_records (evidence_id, user_id, anomaly_type, description, severity)
        VALUES (NEW.evidence_id, NEW.to_user, anomaly, anomaly_desc,
            CASE anomaly
                WHEN 'rapid_transfer' THEN 4
                WHEN 'unusual_hours' THEN 3
                WHEN 'long_delay' THEN 2
                ELSE 1
            END);
        
        -- Update evidence integrity score
        UPDATE evidence 
        SET integrity_score = GREATEST(0, integrity_score - integrity_deduction),
            status = CASE WHEN integrity_score - integrity_deduction < 50 THEN 'flagged'::evidence_status ELSE status END,
            updated_at = NOW()
        WHERE id = NEW.evidence_id;

        -- Notify admins about suspicious activity
        INSERT INTO notifications (user_id, type, title, message, related_evidence_id)
        SELECT id, 'suspicious', 
               'Anomaly Detected: ' || anomaly::TEXT,
               'Evidence ' || (SELECT evidence_code FROM evidence WHERE id = NEW.evidence_id) || 
               ': ' || anomaly_desc,
               NEW.evidence_id
        FROM users WHERE role = 'admin' AND is_active = TRUE;
    END IF;

    -- Update evidence current holder
    UPDATE evidence 
    SET current_holder = NEW.to_user, 
        status = CASE WHEN status = 'active' THEN 'transferred'::evidence_status ELSE status END,
        updated_at = NOW()
    WHERE id = NEW.evidence_id;

    -- Notify the recipient
    INSERT INTO notifications (user_id, type, title, message, related_evidence_id)
    VALUES (NEW.to_user, 'transfer', 
            'Custody Transferred to You',
            'Evidence ' || (SELECT evidence_code FROM evidence WHERE id = NEW.evidence_id) || 
            ' has been transferred to your custody. Reason: ' || NEW.transfer_reason,
            NEW.evidence_id);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_custody
    BEFORE INSERT ON custody_chain
    FOR EACH ROW EXECUTE FUNCTION validate_custody_transfer();

-- ============================================================
-- TRIGGER: Audit log on user actions
-- ============================================================
CREATE OR REPLACE FUNCTION audit_user_changes()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (table_name, action, record_id, user_id, new_values)
        VALUES ('users', 'INSERT', NEW.id, NEW.id, 
                jsonb_build_object('username', NEW.username, 'email', NEW.email, 'role', NEW.role));
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (table_name, action, record_id, user_id, old_values, new_values)
        VALUES ('users', 'UPDATE', NEW.id, NEW.id,
                jsonb_build_object('username', OLD.username, 'is_active', OLD.is_active, 'role', OLD.role),
                jsonb_build_object('username', NEW.username, 'is_active', NEW.is_active, 'role', NEW.role));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_users
    AFTER INSERT OR UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION audit_user_changes();

-- ============================================================
-- TRIGGER: Notify on evidence upload
-- ============================================================
CREATE OR REPLACE FUNCTION notify_on_evidence_upload()
RETURNS TRIGGER AS $$
BEGIN
    -- Notify all admins and analysts about new evidence
    INSERT INTO notifications (user_id, type, title, message, related_evidence_id)
    SELECT u.id, 'assignment',
           'New Evidence Uploaded',
           'Evidence ' || NEW.evidence_code || ' - "' || NEW.title || '" has been registered by ' ||
           (SELECT full_name FROM users WHERE id = NEW.uploaded_by),
           NEW.id
    FROM users u
    WHERE (u.role IN ('admin', 'analyst')) AND u.is_active = TRUE AND u.id != NEW.uploaded_by;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_notify_evidence_upload
    AFTER INSERT ON evidence
    FOR EACH ROW EXECUTE FUNCTION notify_on_evidence_upload();

-- ============================================================
-- TRIGGER: Recalculate integrity score periodically via anomaly insert
-- ============================================================
CREATE OR REPLACE FUNCTION recalculate_integrity()
RETURNS TRIGGER AS $$
DECLARE
    total_anomalies INTEGER;
    critical_anomalies INTEGER;
    new_score INTEGER;
BEGIN
    SELECT COUNT(*) INTO total_anomalies
    FROM anomaly_records
    WHERE evidence_id = NEW.evidence_id AND resolved = FALSE;
    
    SELECT COUNT(*) INTO critical_anomalies
    FROM anomaly_records
    WHERE evidence_id = NEW.evidence_id AND resolved = FALSE AND severity >= 4;
    
    new_score := GREATEST(0, 100 - (total_anomalies * 10) - (critical_anomalies * 15));
    
    UPDATE evidence 
    SET integrity_score = new_score,
        status = CASE 
            WHEN new_score < 30 THEN 'flagged'::evidence_status 
            ELSE status 
        END,
        updated_at = NOW()
    WHERE id = NEW.evidence_id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_recalculate_integrity
    AFTER INSERT ON anomaly_records
    FOR EACH ROW EXECUTE FUNCTION recalculate_integrity();

-- ============================================================
-- VIEWS for easier querying
-- ============================================================

-- Dashboard stats view
CREATE OR REPLACE VIEW v_dashboard_stats AS
SELECT
    (SELECT COUNT(*) FROM evidence) AS total_evidence,
    (SELECT COUNT(*) FROM evidence WHERE status = 'active') AS active_evidence,
    (SELECT COUNT(*) FROM evidence WHERE status = 'flagged') AS flagged_evidence,
    (SELECT COUNT(*) FROM custody_chain WHERE transfer_at >= NOW() - INTERVAL '24 hours') AS transfers_today,
    (SELECT COUNT(*) FROM anomaly_records WHERE resolved = FALSE) AS open_anomalies,
    (SELECT COUNT(*) FROM users WHERE is_active = TRUE) AS active_users,
    (SELECT COUNT(*) FROM audit_logs WHERE created_at >= NOW() - INTERVAL '24 hours') AS actions_today,
    (SELECT AVG(integrity_score) FROM evidence) AS avg_integrity_score;

-- Evidence with holder info view
CREATE OR REPLACE VIEW v_evidence_detail AS
SELECT 
    e.*,
    u1.full_name AS uploader_name,
    u1.username AS uploader_username,
    u2.full_name AS holder_name,
    u2.username AS holder_username,
    u2.department AS holder_department,
    (SELECT COUNT(*) FROM custody_chain cc WHERE cc.evidence_id = e.id) AS custody_transfers,
    (SELECT COUNT(*) FROM anomaly_records ar WHERE ar.evidence_id = e.id AND ar.resolved = FALSE) AS open_anomalies
FROM evidence e
JOIN users u1 ON e.uploaded_by = u1.id
JOIN users u2 ON e.current_holder = u2.id;

-- Custody chain with user info view  
CREATE OR REPLACE VIEW v_custody_chain_detail AS
SELECT
    cc.*,
    e.evidence_code,
    e.title AS evidence_title,
    u1.full_name AS from_user_name,
    u2.full_name AS to_user_name,
    u2.department AS to_user_department
FROM custody_chain cc
JOIN evidence e ON cc.evidence_id = e.id
LEFT JOIN users u1 ON cc.from_user = u1.id
JOIN users u2 ON cc.to_user = u2.id;

-- ============================================================
-- SAMPLE DATA
-- ============================================================

-- Insert admin user (password: Admin@123)
INSERT INTO users (username, email, password_hash, role, full_name, badge_number, department, is_active, is_verified)
VALUES 
('admin', 'admin@chainguard.gov', '$2b$10$rPmw7MvZRq0xgvhkqT8rRuyJ2YfzBBBtX3xJBvfRIXqgPJYjXJgKu', 'admin', 'System Administrator', 'ADM-001', 'Administration', TRUE, TRUE),
('officer_jane', 'jane.doe@chainguard.gov', '$2b$10$rPmw7MvZRq0xgvhkqT8rRuyJ2YfzBBBtX3xJBvfRIXqgPJYjXJgKu', 'officer', 'Jane Doe', 'OFF-001', 'Field Operations', TRUE, TRUE),
('officer_bob', 'bob.smith@chainguard.gov', '$2b$10$rPmw7MvZRq0xgvhkqT8rRuyJ2YfzBBBtX3xJBvfRIXqgPJYjXJgKu', 'officer', 'Bob Smith', 'OFF-002', 'Field Operations', TRUE, TRUE),
('analyst_alice', 'alice.johnson@chainguard.gov', '$2b$10$rPmw7MvZRq0xgvhkqT8rRuyJ2YfzBBBtX3xJBvfRIXqgPJYjXJgKu', 'analyst', 'Alice Johnson', 'ANL-001', 'Forensics Lab', TRUE, TRUE);

-- Note: All passwords are "Admin@123" - hashed with bcrypt rounds=10



INSERT INTO users (username, email, password_hash, role, full_name, is_verified)
VALUES 
(
  'admin',
  'admin@test.com',
  crypt('Admin@123', gen_salt('bf')),
  'admin',
  'Admin User',
  TRUE
),
(
  'officer_jane',
  'jane@test.com',
  crypt('Admin@123', gen_salt('bf')),
  'officer',
  'Jane Officer',
  TRUE
),
(
  'analyst_alice',
  'alice@test.com',
  crypt('Admin@123', gen_salt('bf')),
  'analyst',
  'Alice Analyst',
  TRUE
);
CREATE EXTENSION IF NOT EXISTS pgcrypto;
UPDATE users
SET password_hash = crypt('Admin@123', gen_salt('bf'))
WHERE username = 'admin';

UPDATE users
SET is_active = TRUE
WHERE username = 'admin';

UPDATE users
SET password_hash = crypt('Admin@123', gen_salt('bf'))
WHERE username = 'officer_jane';

UPDATE users
SET is_active = TRUE
WHERE username = 'officer_jane';

UPDATE users
SET password_hash = crypt('Admin@123', gen_salt('bf'))
WHERE username = 'analyst_alice';

UPDATE users
SET is_active = TRUE
WHERE username = 'analyst_alice';

UPDATE users
SET password_hash = crypt('Admin@123', gen_salt('bf'))
WHERE username = 'officer_bob';

UPDATE users
SET is_active = TRUE
WHERE username = 'officer_bob';

-- ============================================================
-- CHAIN GUARD AI - FINAL TRIGGER FIX (SCD TYPE 2 + IMMUTABILITY)
-- ============================================================

-- Ensure extension exists
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- STEP 1: DROP OLD TRIGGERS (IMPORTANT)
-- ============================================================

DROP TRIGGER IF EXISTS trg_evidence_history_immutable ON evidence_history;
DROP TRIGGER IF EXISTS trg_notifications_immutable ON notifications;
DROP TRIGGER IF EXISTS trg_anomaly_records_immutable ON anomaly_records;
DROP TRIGGER IF EXISTS trg_users_immutable ON users;

DROP FUNCTION IF EXISTS prevent_modification CASCADE;
DROP FUNCTION IF EXISTS audit_evidence_changes CASCADE;

-- ============================================================
-- STEP 2: IMMUTABILITY CONTROL FUNCTION (FIXED)
-- ============================================================

CREATE OR REPLACE FUNCTION prevent_modification()
RETURNS TRIGGER AS $$
BEGIN
    -- ❌ Block DELETE everywhere
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE is not allowed on table %. Records are immutable.', TG_TABLE_NAME;
    END IF;

    -- ❌ Block UPDATE with controlled exceptions
    IF TG_OP = 'UPDATE' THEN

        -- ✅ Allow ONLY SCD Type 2 closing in evidence_history
        IF TG_TABLE_NAME = 'evidence_history' THEN
            IF OLD.is_current = TRUE 
               AND NEW.is_current = FALSE 
               AND NEW.valid_to IS NOT NULL THEN
                RETURN NEW;
            END IF;

            RAISE EXCEPTION 
            'UPDATE is not allowed on table evidence_history. Records are immutable.';
        END IF;

        -- ✅ Allow marking notifications as read
        IF TG_TABLE_NAME = 'notifications' THEN
            IF OLD.is_read = FALSE AND NEW.is_read = TRUE THEN
                RETURN NEW;
            END IF;

            RAISE EXCEPTION 
            'UPDATE is not allowed on notifications.';
        END IF;

        -- ✅ Allow resolving anomalies
        IF TG_TABLE_NAME = 'anomaly_records' THEN
            IF OLD.resolved = FALSE AND NEW.resolved = TRUE THEN
                RETURN NEW;
            END IF;

            RAISE EXCEPTION 
            'UPDATE is not allowed on anomaly_records.';
        END IF;

        -- ✅ Allow user updates (profile changes)
        IF TG_TABLE_NAME = 'users' THEN
            RETURN NEW;
        END IF;

        -- ❌ Block everything else
        RAISE EXCEPTION 
        'UPDATE is not allowed on table %.', TG_TABLE_NAME;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- STEP 3: AUDIT + TEMPORAL HISTORY FUNCTION (FIXED)
-- ============================================================

CREATE OR REPLACE FUNCTION audit_evidence_changes()
RETURNS TRIGGER AS $$
BEGIN

    -- =========================
    -- INSERT CASE (UPLOAD)
    -- =========================
    IF TG_OP = 'INSERT' THEN

        -- Audit log
        INSERT INTO audit_logs (table_name, action, record_id, user_id, new_values)
        VALUES ('evidence', 'INSERT', NEW.id, NEW.uploaded_by, row_to_json(NEW)::JSONB);

        -- Initial history record (NO UPDATE here ✅)
        INSERT INTO evidence_history (
            evidence_id,
            status,
            holder_id,
            integrity_score,
            changed_by,
            valid_from,
            is_current
        )
        VALUES (
            NEW.id,
            NEW.status,
            NEW.current_holder,
            NEW.integrity_score,
            NEW.uploaded_by,
            NOW(),
            TRUE
        );

    -- =========================
    -- UPDATE CASE (TRANSFER ETC)
    -- =========================
    ELSIF TG_OP = 'UPDATE' THEN

        -- Audit log
        INSERT INTO audit_logs (table_name, action, record_id, user_id, old_values, new_values)
        VALUES (
            'evidence',
            'UPDATE',
            NEW.id,
            NEW.uploaded_by,
            row_to_json(OLD)::JSONB,
            row_to_json(NEW)::JSONB
        );

        -- Only if important fields changed
        IF OLD.status IS DISTINCT FROM NEW.status
           OR OLD.current_holder IS DISTINCT FROM NEW.current_holder
           OR OLD.integrity_score IS DISTINCT FROM NEW.integrity_score THEN

            -- Close current record (allowed by trigger)
            UPDATE evidence_history
            SET valid_to = NOW(),
                is_current = FALSE
            WHERE evidence_id = NEW.id
              AND is_current = TRUE;

            -- Insert new version
            INSERT INTO evidence_history (
                evidence_id,
                status,
                holder_id,
                integrity_score,
                changed_by,
                valid_from,
                is_current
            )
            VALUES (
                NEW.id,
                NEW.status,
                NEW.current_holder,
                NEW.integrity_score,
                NEW.uploaded_by,
                NOW(),
                TRUE
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- STEP 4: RE-ATTACH TRIGGERS
-- ============================================================

-- Immutability triggers
CREATE TRIGGER trg_evidence_history_immutable
BEFORE UPDATE OR DELETE ON evidence_history
FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_notifications_immutable
BEFORE UPDATE OR DELETE ON notifications
FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_anomaly_records_immutable
BEFORE UPDATE OR DELETE ON anomaly_records
FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_users_immutable
BEFORE UPDATE OR DELETE ON users
FOR EACH ROW EXECUTE FUNCTION prevent_modification();

-- Audit + history trigger
CREATE TRIGGER trg_audit_evidence
AFTER INSERT OR UPDATE ON evidence
FOR EACH ROW EXECUTE FUNCTION audit_evidence_changes();

-- ============================================================
-- DONE
-- ============================================================

SELECT 'ChainGuard AI triggers fixed successfully!' AS result;
