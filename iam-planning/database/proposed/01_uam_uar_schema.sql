-- =============================================================================
-- IAM-Telin Governance Database Schema (UAM, UAR, Application PIC & Audit Logs)
-- =============================================================================
-- Project       : IAM-Telin (WSO2 Identity Server v7.3.x Customization)
-- Source Spec   : iam-planning/02-requirements/requirement.md (FR-01 s.d. FR-06)
-- Reconciled w/ : iam-planning/database/existing/shared_added_table.sql (UNMODIFIED)
-- Dialect       : PostgreSQL 15+ (compatible with psql & DBeaver)
-- UUID Function : Built-in gen_random_uuid() (PostgreSQL 13+, no extension required)
--
-- Hybrid Architecture & Existing-Table Reconciliation Note:
--   1. WSO2IS Native Masters (Applications, Users, Roles, Groups) are NOT duplicated
--      and are referenced via indexed VARCHAR columns (wso2_app_id, wso2_role_id, etc.).
--   2. Existing Team Tables in shared_added_table.sql (public.hr_user,
--      public.hr_entra_user_mapping, public.hr_entra_sync_job,
--      public.iam_user_application_access, public.position_group_mapping,
--      public.position_group_mapping_history) are REUSED as-is without modification:
--        - public.hr_user.position_code              -> logical ref for Position (Y-axis)
--        - public.iam_user_application_access        -> live Direct User <-> App switch (FR-06)
--   3. Workflow Scope: UAM and UAR run up to final 'Approved' status as the handover
--      authorization basis for manual execution by IT Telin (no auto-provisioning).
--
-- Execution Order (Topological — Parent to Child, 12 New Governance Tables):
--   1.  application_pic_config
--   2.  position_role_matrix
--   3.  application_governance_schedule -> application_pic_config
--   4.  pic_approval_steps              -> application_pic_config
--   5.  pic_config_audit_logs           -> application_pic_config
--   6.  uam_request                     -> application_pic_config
--   7.  uam_request_items               -> uam_request
--   8.  uam_approval_logs               -> uam_request
--   9.  user_application_status_logs    -> uam_request
--   10. uar_campaign                    -> application_pic_config, uam_request
--   11. uar_review_item                 -> uar_campaign
--   12. uar_approval_logs               -> uar_campaign, uar_review_item
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. APPLICATION_PIC_CONFIG
--    Application-scoped governance PIC configuration (Tab "UAM UAR" / #tab=application-pic)
--    Drafter UAM & Drafter UAR are independently configurable (FR-03 filter).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_pic_config (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain       VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    wso2_app_id         VARCHAR(64)  NOT NULL,
    drafter_uam_user_id VARCHAR(64)  NULL,
    drafter_uar_user_id VARCHAR(64)  NULL,
    version             INTEGER      NOT NULL DEFAULT 1,
    created_by          VARCHAR(64)  NOT NULL,
    updated_by          VARCHAR(64)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_application_pic_config
        PRIMARY KEY (id),
    CONSTRAINT uq_application_pic_config_tenant_app
        UNIQUE (tenant_domain, wso2_app_id),
    CONSTRAINT chk_app_pic_version_positive
        CHECK (version >= 1),
    CONSTRAINT chk_app_pic_drafter_uam_valid
        CHECK (
            drafter_uam_user_id IS NULL
            OR (LENGTH(TRIM(drafter_uam_user_id)) > 0 AND drafter_uam_user_id NOT LIKE 'demo-%')
        ),
    CONSTRAINT chk_app_pic_drafter_uar_valid
        CHECK (
            drafter_uar_user_id IS NULL
            OR (LENGTH(TRIM(drafter_uar_user_id)) > 0 AND drafter_uar_user_id NOT LIKE 'demo-%')
        )
);

COMMENT ON TABLE application_pic_config IS
    'Konfigurasi PIC tingkat aplikasi untuk Tab UAM UAR (#tab=application-pic); UAM dan UAR dapat dikonfigurasi secara independen (FR-03).';
COMMENT ON COLUMN application_pic_config.wso2_app_id IS
    'Referensi logis ke WSO2IS Application ID (/api/server/v1/applications/{id}).';
COMMENT ON COLUMN application_pic_config.drafter_uam_user_id IS
    'Referensi logis ke WSO2IS SCIM2 User ID untuk Drafter UAM (NULL bila UAM belum dikonfigurasi pada aplikasi ini).';
COMMENT ON COLUMN application_pic_config.drafter_uar_user_id IS
    'Referensi logis ke WSO2IS SCIM2 User ID untuk Drafter UAR (NULL bila UAR belum dikonfigurasi pada aplikasi ini).';


-- -----------------------------------------------------------------------------
-- 2. POSITION_ROLE_MATRIX
--    Baseline mapping between HR Position (public.hr_user.position_code, Y-axis)
--    and WSO2IS Application Role (wso2_role_id, X-axis) per application (FR-04).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS position_role_matrix (
    id                     UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain          VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    wso2_app_id            VARCHAR(64)  NOT NULL,
    position_code          VARCHAR(64)  NOT NULL,
    position_name_snapshot VARCHAR(255) NOT NULL,
    unit_name_snapshot     VARCHAR(255) NULL,
    wso2_role_id           VARCHAR(64)  NOT NULL,
    role_name_snapshot     VARCHAR(255) NOT NULL,
    is_active              BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by             VARCHAR(64)  NOT NULL,
    updated_by             VARCHAR(64)  NOT NULL,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_position_role_matrix
        PRIMARY KEY (id),
    CONSTRAINT uq_position_role_matrix_mapping
        UNIQUE (tenant_domain, wso2_app_id, position_code, wso2_role_id)
);

COMMENT ON TABLE position_role_matrix IS
    'Baseline pemetaan resmi Jabatan (public.hr_user.position_code) ke Role Aplikasi WSO2IS untuk Tabel Matriks X-Y UAM (FR-04) dan validasi UAR.';
COMMENT ON COLUMN position_role_matrix.position_code IS
    'Referensi logis ke public.hr_user.position_code dan public.position_group_mapping.position_code.';
COMMENT ON COLUMN position_role_matrix.wso2_role_id IS
    'Referensi logis ke WSO2IS Application Role ID (/scim2/v2/Roles).';


-- -----------------------------------------------------------------------------
-- 3. APPLICATION_GOVERNANCE_SCHEDULE
--    Independent schedule configuration ("Set Waktu") for UAM & UAR (FR-01 & FR-05)
--    Supports QUARTERLY (Q1..Q4) and MONTHLY (1..12).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_governance_schedule (
    id                UUID        NOT NULL DEFAULT gen_random_uuid(),
    pic_config_id     UUID        NOT NULL,
    process_type      VARCHAR(10) NOT NULL,
    frequency         VARCHAR(20) NOT NULL,
    selected_periods  JSONB       NOT NULL,
    due_day_of_period INTEGER     NOT NULL DEFAULT 25,
    is_active         BOOLEAN     NOT NULL DEFAULT TRUE,
    created_by        VARCHAR(64) NOT NULL,
    updated_by        VARCHAR(64) NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_application_governance_schedule
        PRIMARY KEY (id),
    CONSTRAINT fk_app_gov_schedule_pic_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_app_gov_schedule_config_process
        UNIQUE (pic_config_id, process_type),
    CONSTRAINT chk_app_gov_schedule_process_type
        CHECK (process_type IN ('UAM', 'UAR')),
    CONSTRAINT chk_app_gov_schedule_frequency
        CHECK (frequency IN ('QUARTERLY', 'MONTHLY')),
    CONSTRAINT chk_app_gov_schedule_periods_non_empty
        CHECK (jsonb_typeof(selected_periods) = 'array' AND jsonb_array_length(selected_periods) > 0),
    CONSTRAINT chk_app_gov_schedule_due_day
        CHECK (due_day_of_period BETWEEN 1 AND 28)
);

COMMENT ON TABLE application_governance_schedule IS
    'Konfigurasi Set Waktu (Quarterly Q1-Q4 atau Monthly 1-12) secara terpisah untuk UAM dan UAR pada Tab UAM UAR (FR-01 & FR-05).';
COMMENT ON COLUMN application_governance_schedule.selected_periods IS
    'Array JSONB periode aktif: ["Q1","Q2","Q3","Q4"] untuk QUARTERLY atau [1..12] untuk MONTHLY.';


-- -----------------------------------------------------------------------------
-- 4. PIC_APPROVAL_STEPS
--    Sequential approval chain for AO (Application Owner 1..N) & BPO (1..N)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pic_approval_steps (
    id               UUID        NOT NULL DEFAULT gen_random_uuid(),
    pic_config_id    UUID        NOT NULL,
    workflow_type    VARCHAR(10) NOT NULL,
    step_order       INTEGER     NOT NULL,
    approver_user_id VARCHAR(64) NOT NULL,
    created_by       VARCHAR(64) NOT NULL,
    updated_by       VARCHAR(64) NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_pic_approval_steps
        PRIMARY KEY (id),
    CONSTRAINT fk_pic_approval_steps_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_pic_approval_steps_order
        UNIQUE (pic_config_id, workflow_type, step_order),
    CONSTRAINT uq_pic_approval_steps_unique_approver
        UNIQUE (pic_config_id, workflow_type, approver_user_id),
    CONSTRAINT chk_pic_approval_steps_workflow_type
        CHECK (workflow_type IN ('AO', 'BPO')),
    CONSTRAINT chk_pic_approval_steps_order_positive
        CHECK (step_order >= 1),
    CONSTRAINT chk_pic_approval_steps_approver_valid
        CHECK (LENGTH(TRIM(approver_user_id)) > 0 AND approver_user_id NOT LIKE 'demo-%')
);

COMMENT ON TABLE pic_approval_steps IS
    'Urutan persetujuan berjenjang Application Owner (AO 1..N) untuk UAM dan Business Process Owner (BPO 1..N) untuk UAR.';


-- -----------------------------------------------------------------------------
-- 5. PIC_CONFIG_AUDIT_LOGS
--    Immutable audit trail for changes to PIC & Schedule configuration
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pic_config_audit_logs (
    id                 UUID        NOT NULL DEFAULT gen_random_uuid(),
    pic_config_id      UUID        NOT NULL,
    changed_by_user_id VARCHAR(64) NOT NULL,
    old_snapshot       JSONB       NOT NULL,
    new_snapshot       JSONB       NOT NULL,
    changed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by         VARCHAR(64) NOT NULL,
    updated_by         VARCHAR(64) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_pic_config_audit_logs
        PRIMARY KEY (id),
    CONSTRAINT fk_pic_config_audit_logs_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE RESTRICT
);

COMMENT ON TABLE pic_config_audit_logs IS
    'Jejak audit permanen setiap perubahan PIC (Drafter/AO/BPO) maupun konfigurasi jadwal (Set Waktu) pada Tab UAM UAR.';


-- -----------------------------------------------------------------------------
-- 6. UAM_REQUEST
--    UAM ticket header supporting MATRIX_REVIEW, ACCESS_CHANGE, and
--    USER_APP_STATUS_CHANGE (Direct User Deactivation/Activation — FR-06).
--    Ends at final 'Approved' status for manual handover to IT Telin.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uam_request (
    id                 UUID         NOT NULL DEFAULT gen_random_uuid(),
    request_code       VARCHAR(50)  NOT NULL,
    tenant_domain      VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    wso2_app_id        VARCHAR(64)  NOT NULL,
    pic_config_id      UUID         NOT NULL,
    name               VARCHAR(255) NOT NULL,
    request_type       VARCHAR(30)  NOT NULL,
    review_year        VARCHAR(4)   NOT NULL,
    review_period      VARCHAR(32)  NOT NULL,
    status             VARCHAR(25)  NOT NULL DEFAULT 'Draft',
    current_step_order INTEGER      NOT NULL DEFAULT 0,
    total_steps        INTEGER      NOT NULL,
    returned_from_step INTEGER      NULL,
    returned_to_step   INTEGER      NULL,
    drafter_user_id    VARCHAR(64)  NOT NULL,
    due_date           DATE         NULL,
    return_count       INTEGER      NOT NULL DEFAULT 0,
    submitted_at       TIMESTAMPTZ  NULL,
    approved_at        TIMESTAMPTZ  NULL,
    created_by         VARCHAR(64)  NOT NULL,
    updated_by         VARCHAR(64)  NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uam_request
        PRIMARY KEY (id),
    CONSTRAINT uq_uam_request_code
        UNIQUE (request_code),
    CONSTRAINT fk_uam_request_pic_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_uam_request_type
        CHECK (request_type IN ('MATRIX_REVIEW', 'ACCESS_CHANGE', 'USER_APP_STATUS_CHANGE')),
    CONSTRAINT chk_uam_request_review_year
        CHECK (review_year ~ '^[0-9]{4}$'),
    CONSTRAINT chk_uam_request_status
        CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved')),
    CONSTRAINT chk_uam_request_step_bounds
        CHECK (current_step_order >= 0 AND total_steps >= 1 AND current_step_order <= total_steps),
    CONSTRAINT chk_uam_request_hierarchical_return
        CHECK (
            (returned_from_step IS NULL AND returned_to_step IS NULL)
            OR (
                returned_from_step >= 1
                AND returned_from_step <= total_steps
                AND returned_to_step = returned_from_step - 1
            )
        ),
    CONSTRAINT chk_uam_request_return_count
        CHECK (return_count >= 0)
);

COMMENT ON TABLE uam_request IS
    'Header tiket pengajuan UAM (matriks Position x Role, perubahan role, atau penonaktifan/pengaktifan user langsung pada aplikasi — FR-06). Berakhir di status Approved untuk handover manual IT Telin.';
COMMENT ON COLUMN uam_request.review_period IS
    'Periode jadwal aktif terkait pengajuan (Q1..Q4 atau 01..12) untuk evaluasi Alert FR-05.';


-- -----------------------------------------------------------------------------
-- 7. UAM_REQUEST_ITEMS
--    Line items of a UAM request.
--    For item_type = 'USER_APP_STATUS' (FR-06), position_code & wso2_role_id
--    MUST be NULL so user Position and Role are never interrupted.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uam_request_items (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    uam_request_id      UUID         NOT NULL,
    item_type           VARCHAR(30)  NOT NULL,
    position_code       VARCHAR(64)  NULL,
    position_name       VARCHAR(255) NULL,
    target_user_id      VARCHAR(64)  NULL,
    wso2_role_id        VARCHAR(64)  NULL,
    role_name_snapshot  VARCHAR(255) NULL,
    change_action       VARCHAR(25)  NOT NULL,
    user_count_snapshot INTEGER      NULL,
    effective_date      DATE         NULL,
    reason              TEXT         NULL,
    created_by          VARCHAR(64)  NOT NULL,
    updated_by          VARCHAR(64)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uam_request_items
        PRIMARY KEY (id),
    CONSTRAINT fk_uam_request_items_request
        FOREIGN KEY (uam_request_id)
        REFERENCES uam_request (id)
        ON DELETE CASCADE,
    CONSTRAINT chk_uam_request_items_type
        CHECK (item_type IN ('MATRIX_CELL', 'USER_ROLE_CHANGE', 'USER_APP_STATUS')),
    CONSTRAINT chk_uam_request_items_change_action
        CHECK (change_action IN (
            'GRANT',
            'REVOKE',
            'MODIFY',
            'SNAPSHOT',
            'DEACTIVATE_APP_USER',
            'ACTIVATE_APP_USER'
        )),
    CONSTRAINT chk_uam_request_items_user_count
        CHECK (user_count_snapshot IS NULL OR user_count_snapshot >= 0),
    CONSTRAINT chk_uam_request_items_target_integrity
        CHECK (
            (
                item_type = 'MATRIX_CELL'
                AND position_code IS NOT NULL
                AND wso2_role_id IS NOT NULL
                AND change_action = 'SNAPSHOT'
            )
            OR (
                item_type = 'USER_ROLE_CHANGE'
                AND target_user_id IS NOT NULL
                AND wso2_role_id IS NOT NULL
                AND change_action IN ('GRANT', 'REVOKE', 'MODIFY')
            )
            OR (
                item_type = 'USER_APP_STATUS'
                AND target_user_id IS NOT NULL
                AND position_code IS NULL
                AND wso2_role_id IS NULL
                AND change_action IN ('DEACTIVATE_APP_USER', 'ACTIVATE_APP_USER')
            )
        )
);

COMMENT ON TABLE uam_request_items IS
    'Detail item tiket UAM: sel matriks Position x Role, perubahan user-role, atau penonaktifan/pengaktifan user langsung pada aplikasi (position_code & wso2_role_id NULL).';
COMMENT ON COLUMN uam_request_items.wso2_role_id IS
    'Referensi logis ke WSO2IS Role ID; NULL wajib untuk item_type = USER_APP_STATUS agar Role user tidak terganggu.';
COMMENT ON COLUMN uam_request_items.effective_date IS
    'Tanggal efektif penonaktifan/pengaktifan user langsung pada aplikasi (FR-06).';


-- -----------------------------------------------------------------------------
-- 8. UAM_APPROVAL_LOGS
--    Immutable approval & state transition audit trail for UAM requests
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uam_approval_logs (
    id                 UUID        NOT NULL DEFAULT gen_random_uuid(),
    uam_request_id     UUID        NOT NULL,
    step_order         INTEGER     NOT NULL DEFAULT 0,
    returned_from_step INTEGER     NULL,
    returned_to_step   INTEGER     NULL,
    actor_user_id      VARCHAR(64) NOT NULL,
    actor_role         VARCHAR(20) NOT NULL,
    action             VARCHAR(30) NOT NULL,
    from_status        VARCHAR(25) NULL,
    to_status          VARCHAR(25) NOT NULL,
    remarks            TEXT        NULL,
    acted_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by         VARCHAR(64) NOT NULL,
    updated_by         VARCHAR(64) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uam_approval_logs
        PRIMARY KEY (id),
    CONSTRAINT fk_uam_approval_logs_request
        FOREIGN KEY (uam_request_id)
        REFERENCES uam_request (id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_uam_approval_logs_step_order
        CHECK (step_order >= 0),
    CONSTRAINT chk_uam_approval_logs_actor_role
        CHECK (actor_role IN ('DRAFTER_UAM', 'AO')),
    CONSTRAINT chk_uam_approval_logs_action
        CHECK (action IN ('SAVE_DRAFT', 'SUBMIT', 'RESUBMIT', 'APPROVE', 'RETURN')),
    CONSTRAINT chk_uam_approval_logs_from_status
        CHECK (from_status IS NULL OR from_status IN ('Draft', 'Pending', 'Returned', 'Approved')),
    CONSTRAINT chk_uam_approval_logs_to_status
        CHECK (to_status IN ('Draft', 'Pending', 'Returned', 'Approved')),
    CONSTRAINT chk_uam_approval_logs_return_remarks
        CHECK (action <> 'RETURN' OR (remarks IS NOT NULL AND LENGTH(TRIM(remarks)) > 0)),
    CONSTRAINT chk_uam_approval_logs_return_steps
        CHECK (
            (action <> 'RETURN' AND returned_from_step IS NULL AND returned_to_step IS NULL)
            OR (
                action = 'RETURN'
                AND step_order >= 1
                AND returned_from_step = step_order
                AND returned_to_step = step_order - 1
            )
        )
);

COMMENT ON TABLE uam_approval_logs IS
    'Jejak audit persetujuan dan pengembalian tiket UAM oleh Drafter UAM dan Application Owner (AO 1..N).';


-- -----------------------------------------------------------------------------
-- 9. USER_APPLICATION_STATUS_LOGS
--    Immutable governance history companion for existing
--    public.iam_user_application_access (FR-06 Direct User <-> Application)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_application_status_logs (
    id                 UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain      VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    wso2_app_id        VARCHAR(64)  NOT NULL,
    client_id          VARCHAR(128) NOT NULL,
    target_user_id     VARCHAR(64)  NOT NULL,
    uam_request_id     UUID         NULL,
    previous_status    VARCHAR(20)  NOT NULL,
    new_status         VARCHAR(20)  NOT NULL,
    effective_date     DATE         NOT NULL,
    reason             TEXT         NOT NULL,
    changed_by_user_id VARCHAR(64)  NOT NULL,
    changed_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_by         VARCHAR(64)  NOT NULL,
    updated_by         VARCHAR(64)  NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_user_application_status_logs
        PRIMARY KEY (id),
    CONSTRAINT fk_user_app_status_logs_uam_request
        FOREIGN KEY (uam_request_id)
        REFERENCES uam_request (id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_user_app_status_logs_previous
        CHECK (previous_status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT chk_user_app_status_logs_new
        CHECK (new_status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT chk_user_app_status_logs_changed
        CHECK (previous_status <> new_status),
    CONSTRAINT chk_user_app_status_logs_reason_non_empty
        CHECK (LENGTH(TRIM(reason)) > 0)
);

COMMENT ON TABLE user_application_status_logs IS
    'Riwayat audit permanen perubahan status langsung User <-> Application (ACTIVE/INACTIVE) sebagai pendamping public.iam_user_application_access (FR-06).';
COMMENT ON COLUMN user_application_status_logs.client_id IS
    'Referensi logis ke public.iam_user_application_access.client_id.';
COMMENT ON COLUMN user_application_status_logs.target_user_id IS
    'Referensi logis ke public.iam_user_application_access.user_id dan WSO2IS User ID.';


-- -----------------------------------------------------------------------------
-- 10. UAR_CAMPAIGN
--     Periodic access certification campaign header (downstream of UAM).
--     Ends at final 'Approved' status for manual handover to IT Telin.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uar_campaign (
    id                      UUID         NOT NULL DEFAULT gen_random_uuid(),
    campaign_code           VARCHAR(50)  NOT NULL,
    tenant_domain           VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    wso2_app_id             VARCHAR(64)  NOT NULL,
    pic_config_id           UUID         NOT NULL,
    baseline_uam_request_id UUID         NULL,
    name                    VARCHAR(255) NOT NULL,
    review_year             VARCHAR(4)   NOT NULL,
    review_period           VARCHAR(32)  NOT NULL,
    due_date                DATE         NULL,
    nde_number              VARCHAR(120) NULL,
    status                  VARCHAR(25)  NOT NULL DEFAULT 'Draft',
    total_bpo_steps         INTEGER      NOT NULL,
    drafter_user_id         VARCHAR(64)  NOT NULL,
    return_count            INTEGER      NOT NULL DEFAULT 0,
    created_by              VARCHAR(64)  NOT NULL,
    updated_by              VARCHAR(64)  NOT NULL,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uar_campaign
        PRIMARY KEY (id),
    CONSTRAINT uq_uar_campaign_code
        UNIQUE (campaign_code),
    CONSTRAINT fk_uar_campaign_pic_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_uar_campaign_baseline_uam
        FOREIGN KEY (baseline_uam_request_id)
        REFERENCES uam_request (id)
        ON DELETE SET NULL,
    CONSTRAINT chk_uar_campaign_review_year
        CHECK (review_year ~ '^[0-9]{4}$'),
    CONSTRAINT chk_uar_campaign_status
        CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved')),
    CONSTRAINT chk_uar_campaign_total_bpo_steps
        CHECK (total_bpo_steps >= 1),
    CONSTRAINT chk_uar_campaign_return_count
        CHECK (return_count >= 0)
);

COMMENT ON TABLE uar_campaign IS
    'Header campaign User Access Review (UAR) periodik lanjutan dari baseline UAM. Berakhir di status Approved untuk handover manual tim IT Telin.';


-- -----------------------------------------------------------------------------
-- 11. UAR_REVIEW_ITEM
--     Individual User x Role snapshot reviewed in a UAR campaign.
--     Captures app_access_status ('ACTIVE'/'INACTIVE') from iam_user_application_access.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uar_review_item (
    id                         UUID         NOT NULL DEFAULT gen_random_uuid(),
    uar_campaign_id            UUID         NOT NULL,
    target_user_id             VARCHAR(64)  NOT NULL,
    nik_snapshot               VARCHAR(32)  NULL,
    user_name_snapshot         VARCHAR(255) NOT NULL,
    email_snapshot             VARCHAR(255) NOT NULL,
    unit_snapshot              VARCHAR(255) NULL,
    position_code_snapshot     VARCHAR(64)  NULL,
    position_snapshot          VARCHAR(255) NULL,
    previous_position_snapshot VARCHAR(255) NULL,
    wso2_role_id               VARCHAR(64)  NOT NULL,
    role_name_snapshot         VARCHAR(255) NOT NULL,
    app_access_status          VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    account_created_date       DATE         NULL,
    last_login_at              TIMESTAMPTZ  NULL,
    criteria                   VARCHAR(100) NULL,
    exception_name             VARCHAR(255) NULL,
    recommendation             VARCHAR(80)  NOT NULL,
    justification              TEXT         NULL,
    reviewer_comment           TEXT         NULL,
    status                     VARCHAR(20)  NOT NULL DEFAULT 'Draft',
    current_bpo_step           INTEGER      NOT NULL DEFAULT 0,
    returned_from_step         INTEGER      NULL,
    returned_to_step           INTEGER      NULL,
    created_by                 VARCHAR(64)  NOT NULL,
    updated_by                 VARCHAR(64)  NOT NULL,
    created_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uar_review_item
        PRIMARY KEY (id),
    CONSTRAINT fk_uar_review_item_campaign
        FOREIGN KEY (uar_campaign_id)
        REFERENCES uar_campaign (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_uar_review_item_campaign_user_role
        UNIQUE (uar_campaign_id, target_user_id, wso2_role_id),
    CONSTRAINT chk_uar_review_item_app_access_status
        CHECK (app_access_status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT chk_uar_review_item_recommendation
        CHECK (recommendation IN (
            'Retain',
            'Revoke',
            'Modify',
            'User active',
            'OK according to assignment',
            'Delete due to retirement',
            'Delete for not logging in > 90 days',
            'Delete because it does not match UAM',
            'Role modification',
            'Delete role',
            'Delete due to mutation and/or promotion',
            'Request exception'
        )),
    CONSTRAINT chk_uar_review_item_status
        CHECK (status IN ('Draft', 'Pending', 'Returned', 'Approved')),
    CONSTRAINT chk_uar_review_item_current_bpo_step
        CHECK (current_bpo_step >= 0),
    CONSTRAINT chk_uar_review_item_hierarchical_return
        CHECK (
            (returned_from_step IS NULL AND returned_to_step IS NULL)
            OR (
                returned_from_step >= 1
                AND returned_to_step = returned_from_step - 1
            )
        )
);

COMMENT ON TABLE uar_review_item IS
    'Snapshot item akses User x Role dalam campaign UAR, termasuk flag app_access_status (ACTIVE/INACTIVE) dari public.iam_user_application_access.';
COMMENT ON COLUMN uar_review_item.app_access_status IS
    'Status akses langsung user pada aplikasi saat Populate (INACTIVE bila pernah dinonaktifkan via FR-06 sementara Position & Role tetap utuh).';


-- -----------------------------------------------------------------------------
-- 12. UAR_APPROVAL_LOGS
--     Immutable audit trail for UAR bulk and item-level actions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uar_approval_logs (
    id                 UUID        NOT NULL DEFAULT gen_random_uuid(),
    uar_campaign_id    UUID        NOT NULL,
    uar_review_item_id UUID        NULL,
    step_order         INTEGER     NOT NULL DEFAULT 0,
    returned_from_step INTEGER     NULL,
    returned_to_step   INTEGER     NULL,
    actor_user_id      VARCHAR(64) NOT NULL,
    actor_role         VARCHAR(20) NOT NULL,
    action             VARCHAR(30) NOT NULL,
    remarks            TEXT        NULL,
    affected_item_ids  JSONB       NOT NULL DEFAULT '[]'::jsonb,
    acted_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by         VARCHAR(64) NOT NULL,
    updated_by         VARCHAR(64) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uar_approval_logs
        PRIMARY KEY (id),
    CONSTRAINT fk_uar_approval_logs_campaign
        FOREIGN KEY (uar_campaign_id)
        REFERENCES uar_campaign (id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_uar_approval_logs_item
        FOREIGN KEY (uar_review_item_id)
        REFERENCES uar_review_item (id)
        ON DELETE SET NULL,
    CONSTRAINT chk_uar_approval_logs_step_order
        CHECK (step_order >= 0),
    CONSTRAINT chk_uar_approval_logs_actor_role
        CHECK (actor_role IN ('DRAFTER_UAR', 'BPO')),
    CONSTRAINT chk_uar_approval_logs_action
        CHECK (action IN ('POPULATE', 'SUBMIT', 'RESUBMIT', 'APPROVE', 'RETURN')),
    CONSTRAINT chk_uar_approval_logs_return_remarks
        CHECK (action <> 'RETURN' OR (remarks IS NOT NULL AND LENGTH(TRIM(remarks)) > 0)),
    CONSTRAINT chk_uar_approval_logs_return_steps
        CHECK (
            (action <> 'RETURN' AND returned_from_step IS NULL AND returned_to_step IS NULL)
            OR (
                action = 'RETURN'
                AND step_order >= 1
                AND returned_from_step = step_order
                AND returned_to_step = step_order - 1
            )
        ),
    CONSTRAINT chk_uar_approval_logs_affected_ids_is_array
        CHECK (jsonb_typeof(affected_item_ids) = 'array')
);

COMMENT ON TABLE uar_approval_logs IS
    'Jejak audit persetujuan dan pengembalian UAR (bulk maupun per item) oleh Drafter UAR dan Business Process Owner (BPO 1..N).';


-- =============================================================================
-- INDEXES (Foreign Keys, WSO2IS & Existing-Table References, Dashboard Queries)
-- =============================================================================

-- 1. application_pic_config
CREATE INDEX IF NOT EXISTS idx_app_pic_config_wso2_app_id
    ON application_pic_config (wso2_app_id);
CREATE INDEX IF NOT EXISTS idx_app_pic_config_drafter_uam
    ON application_pic_config (drafter_uam_user_id) WHERE drafter_uam_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_app_pic_config_drafter_uar
    ON application_pic_config (drafter_uar_user_id) WHERE drafter_uar_user_id IS NOT NULL;

-- 2. position_role_matrix
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_tenant_app_active
    ON position_role_matrix (tenant_domain, wso2_app_id, is_active);
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_position_code
    ON position_role_matrix (position_code);
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_wso2_role_id
    ON position_role_matrix (wso2_role_id);

-- 3. application_governance_schedule
CREATE INDEX IF NOT EXISTS idx_app_gov_schedule_pic_process_active
    ON application_governance_schedule (pic_config_id, process_type, is_active);

-- 4. pic_approval_steps
CREATE INDEX IF NOT EXISTS idx_pic_approval_steps_config_type
    ON pic_approval_steps (pic_config_id, workflow_type, step_order);
CREATE INDEX IF NOT EXISTS idx_pic_approval_steps_approver_user
    ON pic_approval_steps (approver_user_id, workflow_type);

-- 5. pic_config_audit_logs
CREATE INDEX IF NOT EXISTS idx_pic_audit_logs_config_changed_at
    ON pic_config_audit_logs (pic_config_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_pic_audit_logs_changed_by
    ON pic_config_audit_logs (changed_by_user_id);

-- 6. uam_request
CREATE INDEX IF NOT EXISTS idx_uam_request_pic_config_id
    ON uam_request (pic_config_id);
CREATE INDEX IF NOT EXISTS idx_uam_request_tenant_app_status
    ON uam_request (tenant_domain, wso2_app_id, status);
CREATE INDEX IF NOT EXISTS idx_uam_request_app_period
    ON uam_request (wso2_app_id, review_year, review_period);
CREATE INDEX IF NOT EXISTS idx_uam_request_type_status
    ON uam_request (request_type, status);
CREATE INDEX IF NOT EXISTS idx_uam_request_drafter_status
    ON uam_request (drafter_user_id, status);
CREATE INDEX IF NOT EXISTS idx_uam_request_status_due_date
    ON uam_request (status, due_date);
CREATE INDEX IF NOT EXISTS idx_uam_request_created_at
    ON uam_request (created_at DESC);

-- 7. uam_request_items
CREATE INDEX IF NOT EXISTS idx_uam_request_items_request_id
    ON uam_request_items (uam_request_id);
CREATE INDEX IF NOT EXISTS idx_uam_request_items_target_user_id
    ON uam_request_items (target_user_id) WHERE target_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_uam_request_items_wso2_role_id
    ON uam_request_items (wso2_role_id) WHERE wso2_role_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_uam_request_items_position_code
    ON uam_request_items (position_code) WHERE position_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_uam_request_items_type_action
    ON uam_request_items (uam_request_id, item_type, change_action);

-- 8. uam_approval_logs
CREATE INDEX IF NOT EXISTS idx_uam_approval_logs_request_acted
    ON uam_approval_logs (uam_request_id, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_uam_approval_logs_actor_user
    ON uam_approval_logs (actor_user_id);

-- 9. user_application_status_logs
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_user_client
    ON user_application_status_logs (target_user_id, client_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_app_changed
    ON user_application_status_logs (wso2_app_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_uam_request
    ON user_application_status_logs (uam_request_id);

-- 10. uar_campaign
CREATE INDEX IF NOT EXISTS idx_uar_campaign_pic_config_id
    ON uar_campaign (pic_config_id);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_baseline_uam_id
    ON uar_campaign (baseline_uam_request_id);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_tenant_app_status
    ON uar_campaign (tenant_domain, wso2_app_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_app_period
    ON uar_campaign (wso2_app_id, review_year, review_period);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_year_period_status
    ON uar_campaign (review_year, review_period, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_drafter_status
    ON uar_campaign (drafter_user_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_status_due_date
    ON uar_campaign (status, due_date);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_created_at
    ON uar_campaign (created_at DESC);

-- 11. uar_review_item
CREATE INDEX IF NOT EXISTS idx_uar_review_item_campaign_status
    ON uar_review_item (uar_campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_target_user_id
    ON uar_review_item (target_user_id);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_wso2_role_id
    ON uar_review_item (wso2_role_id);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_app_access_status
    ON uar_review_item (uar_campaign_id, app_access_status);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_bpo_step
    ON uar_review_item (uar_campaign_id, status, current_bpo_step);

-- 12. uar_approval_logs
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_campaign_acted
    ON uar_approval_logs (uar_campaign_id, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_review_item_id
    ON uar_approval_logs (uar_review_item_id);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_actor_user
    ON uar_approval_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_affected_items_gin
    ON uar_approval_logs USING GIN (affected_item_ids);

COMMIT;
