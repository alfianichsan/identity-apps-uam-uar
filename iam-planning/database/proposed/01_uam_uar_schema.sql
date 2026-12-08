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
--   1. Identity Provider Native Masters (Applications, Users, Roles, Groups) are NOT
--      duplicated and are referenced via indexed VARCHAR columns (application_id, role_id, etc.).
--   2. Existing Team Tables in shared_added_table.sql (public.hr_user,
--      public.hr_entra_user_mapping, public.hr_entra_sync_job,
--      public.iam_user_application_access, public.position_group_mapping,
--      public.position_group_mapping_history) are REUSED as-is without modification:
--        - public.hr_user.position_short_name        -> master distinct Position (Y-axis)
--        - public.iam_user_application_access        -> live Direct User <-> App switch (FRS-M4-04)
--   3. Workflow Scope: UAM and UAR run up to final 'Approved' status as the handover
--      authorization basis for manual execution by IT Telin (no auto-provisioning).
--
-- Execution Order (Topological — Parent to Child, 12 New Tables):
--   1.  m_general_variable              (multi-purpose dynamic LoV & app parameters)
--   2.  application_pic_config          (includes uam_period_type & uar_period_type)
--   3.  position_role_matrix
--   4.  pic_approval_steps              -> application_pic_config
--   5.  pic_config_audit_logs           -> application_pic_config
--   6.  uam_request                     -> application_pic_config
--   7.  uam_request_items               -> uam_request
--   8.  uam_approval_logs               -> uam_request
--   9.  uar_campaign                    -> application_pic_config, uam_request
--   10. uar_review_item                 -> uar_campaign (ref m_general_variable)
--   11. uar_approval_logs               -> uar_campaign, uar_review_item
--   12. user_application_status_logs    -> uar_campaign
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. M_GENERAL_VARIABLE
--    Multi-purpose master parameter & dynamic List of Value (LoV) table.
--    Stores various application configurations in one table grouped by
--    entity_group (e.g., 'UAR_FOLLOW_UP_ACTION', 'APP_PERIOD_TYPE', 'SYSTEM_SLA_CONFIG').
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS m_general_variable (
    id             UUID         NOT NULL DEFAULT gen_random_uuid(),
    entity_group   VARCHAR(100) NOT NULL,
    variable_code  VARCHAR(100) NOT NULL,
    variable_label VARCHAR(255) NOT NULL,
    description    TEXT         NULL,
    sort_order     INTEGER      NOT NULL DEFAULT 0,
    extra_config   JSONB        NOT NULL DEFAULT '{}'::jsonb,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by     VARCHAR(64)  NOT NULL,
    updated_by     VARCHAR(64)  NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_m_general_variable
        PRIMARY KEY (id),
    CONSTRAINT uq_m_general_variable_group_code
        UNIQUE (entity_group, variable_code),
    CONSTRAINT chk_m_general_variable_group_non_empty
        CHECK (LENGTH(TRIM(entity_group)) > 0),
    CONSTRAINT chk_m_general_variable_code_non_empty
        CHECK (LENGTH(TRIM(variable_code)) > 0),
    CONSTRAINT chk_m_general_variable_extra_is_object
        CHECK (jsonb_typeof(extra_config) = 'object')
);

COMMENT ON TABLE m_general_variable IS
    'Tabel master general variable serbaguna untuk menyimpan berbagai parameter & List of Value (LoV) aplikasi dalam satu tabel berdasarkan kolom entity_group.';
COMMENT ON COLUMN m_general_variable.entity_group IS
    'Nama kelompok parameter/LoV (misal UAR_FOLLOW_UP_ACTION, SYSTEM_SLA_CONFIG, APP_PERIOD_TYPE).';
COMMENT ON COLUMN m_general_variable.extra_config IS
    'Metadata JSONB untuk aturan validasi dinamis tiap opsi (misal requiresBa, maxBaOneYear, requiresTargetRole, directAppUserRemoval).';


-- -----------------------------------------------------------------------------
-- 2. APPLICATION_PIC_CONFIG
--    Application-scoped governance PIC configuration (Tab "UAM UAR" / #tab=application-pic)
--    Drafter UAM & Drafter UAR are independently configurable (FR-03 filter).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_pic_config (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain       VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    application_id      VARCHAR(64)  NOT NULL,
    drafter_uam_user_id VARCHAR(64)  NULL,
    drafter_uar_user_id VARCHAR(64)  NULL,
    uam_period_type     VARCHAR(20)  NOT NULL DEFAULT 'QUARTERLY',
    uar_period_type     VARCHAR(20)  NOT NULL DEFAULT 'MONTHLY',
    version             INTEGER      NOT NULL DEFAULT 1,
    created_by          VARCHAR(64)  NOT NULL,
    updated_by          VARCHAR(64)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_application_pic_config
        PRIMARY KEY (id),
    CONSTRAINT uq_application_pic_config_tenant_app
        UNIQUE (tenant_domain, application_id),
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
        ),
    CONSTRAINT chk_app_pic_uam_period_type
        CHECK (uam_period_type IN ('QUARTERLY', 'MONTHLY')),
    CONSTRAINT chk_app_pic_uar_period_type
        CHECK (uar_period_type IN ('QUARTERLY', 'MONTHLY'))
);

COMMENT ON TABLE application_pic_config IS
    'Konfigurasi PIC & tipe periode jadwal (uam_period_type, uar_period_type) tingkat aplikasi untuk Tab UAM UAR (#tab=application-pic); UAM dan UAR dapat dikonfigurasi secara independen.';
COMMENT ON COLUMN application_pic_config.application_id IS
    'Referensi logis ke Application ID pada Identity Provider (/api/server/v1/applications/{id}).';
COMMENT ON COLUMN application_pic_config.drafter_uam_user_id IS
    'Referensi logis ke WSO2IS SCIM2 User ID untuk Drafter UAM (NULL bila UAM belum dikonfigurasi pada aplikasi ini).';
COMMENT ON COLUMN application_pic_config.drafter_uar_user_id IS
    'Referensi logis ke WSO2IS SCIM2 User ID untuk Drafter UAR (NULL bila UAR belum dikonfigurasi pada aplikasi ini).';
COMMENT ON COLUMN application_pic_config.uam_period_type IS
    'Tipe periode UAM (QUARTERLY atau MONTHLY); periode aktif dievaluasi otomatis dari tanggal kalender berjalan.';
COMMENT ON COLUMN application_pic_config.uar_period_type IS
    'Tipe periode UAR (QUARTERLY atau MONTHLY); periode aktif dievaluasi otomatis dari tanggal kalender berjalan.';


-- -----------------------------------------------------------------------------
-- 3. POSITION_ROLE_MATRIX
--    Baseline mapping between distinct HR Position (public.hr_user.position_short_name, Y-axis)
--    and Application Role (role_id, X-axis) per application (FRS-M3-03).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS position_role_matrix (
    id                     UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain          VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    application_id         VARCHAR(64)  NOT NULL,
    position_short_name    VARCHAR(255) NOT NULL,
    position_code          VARCHAR(64)  NULL,
    unit_name_snapshot     VARCHAR(255) NULL,
    role_id                VARCHAR(64)  NOT NULL,
    role_name_snapshot     VARCHAR(255) NOT NULL,
    is_active              BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by             VARCHAR(64)  NOT NULL,
    updated_by             VARCHAR(64)  NOT NULL,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_position_role_matrix
        PRIMARY KEY (id),
    CONSTRAINT uq_position_role_matrix_mapping
        UNIQUE (tenant_domain, application_id, position_short_name, role_id),
    CONSTRAINT chk_position_role_matrix_position_non_empty
        CHECK (LENGTH(TRIM(position_short_name)) > 0)
);

COMMENT ON TABLE position_role_matrix IS
    'Baseline pemetaan resmi Jabatan unik (SELECT DISTINCT TRIM(position_short_name) FROM public.hr_user) ke Role Aplikasi untuk Tabel Matriks X-Y UAM (FRS-M3-03) dan validasi UAR.';
COMMENT ON COLUMN position_role_matrix.position_short_name IS
    'Referensi logis ke nilai unik TRIM(public.hr_user.position_short_name) sebagai sumbu Y Matriks UAM.';
COMMENT ON COLUMN position_role_matrix.role_id IS
    'Referensi logis ke Application Role ID (/scim2/v2/Roles).';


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
--    UAM ticket header supporting MATRIX_REVIEW and ACCESS_CHANGE (Boolean
--    Position x Role matrix). Ends at final 'Approved' for manual IT Telin handover.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uam_request (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    request_code        VARCHAR(50)  NOT NULL,
    tenant_domain       VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    application_id      VARCHAR(64)  NOT NULL,
    pic_config_id       UUID         NOT NULL,
    name                VARCHAR(255) NOT NULL,
    request_type        VARCHAR(30)  NOT NULL,
    review_year         VARCHAR(4)   NOT NULL,
    review_period       VARCHAR(32)  NOT NULL,
    sla_due_date        DATE         NULL,
    status              VARCHAR(25)  NOT NULL DEFAULT 'Draft',
    current_step_order  INTEGER      NOT NULL DEFAULT 0,
    total_steps         INTEGER      NOT NULL,
    returned_from_step  INTEGER      NULL,
    returned_to_step    INTEGER      NULL,
    drafter_user_id     VARCHAR(64)  NOT NULL,
    due_date            DATE         NULL,
    return_count        INTEGER      NOT NULL DEFAULT 0,
    submitted_at        TIMESTAMPTZ  NULL,
    approved_at         TIMESTAMPTZ  NULL,
    created_by          VARCHAR(64)  NOT NULL,
    updated_by          VARCHAR(64)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uam_request
        PRIMARY KEY (id),
    CONSTRAINT uq_uam_request_code
        UNIQUE (request_code),
    CONSTRAINT fk_uam_request_pic_config
        FOREIGN KEY (pic_config_id)
        REFERENCES application_pic_config (id)
        ON DELETE RESTRICT,
    CONSTRAINT chk_uam_request_type
        CHECK (request_type IN ('MATRIX_REVIEW', 'ACCESS_CHANGE')),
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
    'Header tiket pengajuan UAM (Matriks Boolean Position x Role dengan SLA tgl 15 bulan N+1; berakhir di Approved untuk handover manual IT Telin).';
COMMENT ON COLUMN uam_request.review_period IS
    'Periode kalender terkait pengajuan (Q1..Q4 atau 01..12).';


-- -----------------------------------------------------------------------------
-- 7. UAM_REQUEST_ITEMS
--    Line items of a UAM request (Boolean GRANT / REVOKE on Position x Role).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uam_request_items (
    id                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    uam_request_id      UUID         NOT NULL,
    item_type           VARCHAR(30)  NOT NULL,
    position_short_name VARCHAR(255) NULL,
    position_code       VARCHAR(64)  NULL,
    target_user_id      VARCHAR(64)  NULL,
    role_id             VARCHAR(64)  NOT NULL,
    role_name_snapshot  VARCHAR(255) NULL,
    change_action       VARCHAR(25)  NOT NULL,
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
        CHECK (item_type IN ('MATRIX_CELL', 'USER_ROLE_CHANGE')),
    CONSTRAINT chk_uam_request_items_change_action
        CHECK (change_action IN ('GRANT', 'REVOKE', 'MODIFY', 'SNAPSHOT')),
    CONSTRAINT chk_uam_request_items_target_integrity
        CHECK (
            (
                item_type = 'MATRIX_CELL'
                AND position_short_name IS NOT NULL
                AND LENGTH(TRIM(position_short_name)) > 0
                AND change_action IN ('GRANT', 'REVOKE', 'SNAPSHOT')
            )
            OR (
                item_type = 'USER_ROLE_CHANGE'
                AND target_user_id IS NOT NULL
                AND change_action IN ('GRANT', 'REVOKE', 'MODIFY')
            )
        )
);

COMMENT ON TABLE uam_request_items IS
    'Detail item tiket UAM untuk perubahan sel matriks boolean Position x Role (GRANT / REVOKE / SNAPSHOT).';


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
        CHECK (action IN ('SAVE_DRAFT', 'REVISE', 'SUBMIT', 'RESUBMIT', 'APPROVE', 'RETURN')),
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
-- 9. UAR_CAMPAIGN
--    Monthly access review campaign header (Referensi Bagian F, SLA tgl 15 N+1).
--    Workflow ends at final 'Approved' status for manual handover to IT Telin.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uar_campaign (
    id                      UUID         NOT NULL DEFAULT gen_random_uuid(),
    campaign_code           VARCHAR(50)  NOT NULL,
    tenant_domain           VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    application_id          VARCHAR(64)  NOT NULL,
    pic_config_id           UUID         NOT NULL,
    baseline_uam_request_id UUID         NULL,
    name                    VARCHAR(255) NOT NULL,
    review_year             VARCHAR(4)   NOT NULL,
    review_period           VARCHAR(32)  NOT NULL,
    due_date                DATE         NULL,
    sla_due_date            DATE         NULL,
    nde_number              VARCHAR(120) NULL,
    status                  VARCHAR(25)  NOT NULL DEFAULT 'Draft',
    total_bpo_steps         INTEGER      NOT NULL,
    drafter_user_id         VARCHAR(64)  NOT NULL,
    return_count            INTEGER      NOT NULL DEFAULT 0,
    approved_at             TIMESTAMPTZ  NULL,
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
    'Header campaign User Access Review (UAR) bulanan (SLA tgl 15 bulan N+1; berakhir di Approved sebagai dasar eksekusi manual tim IT Telin).';


-- -----------------------------------------------------------------------------
-- 10. UAR_REVIEW_ITEM
--     Individual User x Role review item (1 row per unique user+role pair),
--     9 dynamic LoV options in M_GENERAL_VARIABLE, BA max 1 year, & Direct User-App.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uar_review_item (
    id                          UUID         NOT NULL DEFAULT gen_random_uuid(),
    uar_campaign_id             UUID         NOT NULL,
    target_user_id              VARCHAR(64)  NOT NULL,
    nik_snapshot                VARCHAR(32)  NULL,
    user_name_snapshot          VARCHAR(255) NOT NULL,
    email_snapshot              VARCHAR(255) NOT NULL,
    unit_snapshot               VARCHAR(255) NULL,
    position_code_snapshot      VARCHAR(64)  NULL,
    position_snapshot           VARCHAR(255) NULL,
    previous_position_snapshot  VARCHAR(255) NULL,
    role_id                     VARCHAR(64)  NOT NULL,
    role_name_snapshot          VARCHAR(255) NOT NULL,
    app_access_status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    user_category               VARCHAR(20)  NOT NULL DEFAULT 'USER_ACTIVE',
    follow_up_action_code       VARCHAR(100) NOT NULL DEFAULT 'OK_ACCORDING_TO_ASSIGNMENT',
    action_type                 VARCHAR(30)  NOT NULL DEFAULT 'CERTIFY',
    effective_date              DATE         NULL,
    target_role_name            VARCHAR(255) NULL,
    supporting_doc_ref          VARCHAR(255) NULL,
    supporting_doc_valid_until  DATE         NULL,
    account_created_date        DATE         NULL,
    last_login_at               TIMESTAMPTZ  NULL,
    criteria                    VARCHAR(100) NULL,
    exception_name              VARCHAR(255) NULL,
    recommendation              VARCHAR(255) NOT NULL,
    justification               TEXT         NULL,
    reviewer_comment            TEXT         NULL,
    status                      VARCHAR(20)  NOT NULL DEFAULT 'Draft',
    current_bpo_step            INTEGER      NOT NULL DEFAULT 0,
    returned_from_step          INTEGER      NULL,
    returned_to_step            INTEGER      NULL,
    created_by                  VARCHAR(64)  NOT NULL,
    updated_by                  VARCHAR(64)  NOT NULL,
    created_at                  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT pk_uar_review_item
        PRIMARY KEY (id),
    CONSTRAINT fk_uar_review_item_campaign
        FOREIGN KEY (uar_campaign_id)
        REFERENCES uar_campaign (id)
        ON DELETE CASCADE,
    CONSTRAINT uq_uar_review_item_campaign_user_role
        UNIQUE (uar_campaign_id, target_user_id, role_id),
    CONSTRAINT chk_uar_review_item_app_access_status
        CHECK (app_access_status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT chk_uar_review_item_user_category
        CHECK (user_category IN ('USER_ACTIVE', 'USER_REVIEW')),
    CONSTRAINT chk_uar_review_item_follow_up_non_empty
        CHECK (LENGTH(TRIM(follow_up_action_code)) > 0),
    CONSTRAINT chk_uar_review_item_action_type
        CHECK (action_type IN ('CERTIFY', 'DEACTIVATE_APP_USER', 'ACTIVATE_APP_USER')),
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
    'Snapshot item akses 1 baris per pasangan unik (User x Role) dalam campaign UAR, dengan 9 opsi follow_up_action_code dinamis dari m_general_variable.';
COMMENT ON COLUMN uar_review_item.follow_up_action_code IS
    'Referensi logis ke m_general_variable.variable_code (9 opsi dengan entity_group = ''UAR_FOLLOW_UP_ACTION'').';


-- -----------------------------------------------------------------------------
-- 11. USER_APPLICATION_STATUS_LOGS
--     Immutable governance history companion for existing
--     public.iam_user_application_access (linked to Approved UAR campaign)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_application_status_logs (
    id                 UUID         NOT NULL DEFAULT gen_random_uuid(),
    tenant_domain      VARCHAR(128) NOT NULL DEFAULT 'carbon.super',
    application_id     VARCHAR(64)  NOT NULL,
    client_id          VARCHAR(128) NOT NULL,
    target_user_id     VARCHAR(64)  NOT NULL,
    uar_campaign_id    UUID         NULL,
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
    CONSTRAINT fk_user_app_status_logs_uar_campaign
        FOREIGN KEY (uar_campaign_id)
        REFERENCES uar_campaign (id)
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
    'Riwayat audit permanen perubahan status langsung User <-> Application (ACTIVE/INACTIVE) hasil keputusan UAR sebagai pendamping public.iam_user_application_access.';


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
        CHECK (action IN ('POPULATE', 'REVISE', 'SUBMIT', 'RESUBMIT', 'APPROVE', 'RETURN')),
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

-- 1. m_general_variable
CREATE INDEX IF NOT EXISTS idx_m_general_variable_group_active
    ON m_general_variable (entity_group, is_active, sort_order);

-- 2. application_pic_config
CREATE INDEX IF NOT EXISTS idx_app_pic_config_application_id
    ON application_pic_config (application_id);
CREATE INDEX IF NOT EXISTS idx_app_pic_config_drafter_uam
    ON application_pic_config (drafter_uam_user_id) WHERE drafter_uam_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_app_pic_config_drafter_uar
    ON application_pic_config (drafter_uar_user_id) WHERE drafter_uar_user_id IS NOT NULL;

-- 3. position_role_matrix
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_tenant_app_active
    ON position_role_matrix (tenant_domain, application_id, is_active);
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_position_short_name
    ON position_role_matrix (position_short_name);
CREATE INDEX IF NOT EXISTS idx_pos_role_matrix_role_id
    ON position_role_matrix (role_id);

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
    ON uam_request (tenant_domain, application_id, status);
CREATE INDEX IF NOT EXISTS idx_uam_request_app_period
    ON uam_request (application_id, review_year, review_period);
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
CREATE INDEX IF NOT EXISTS idx_uam_request_items_role_id
    ON uam_request_items (role_id);
CREATE INDEX IF NOT EXISTS idx_uam_request_items_position_short_name
    ON uam_request_items (position_short_name) WHERE position_short_name IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_uam_request_items_type_action
    ON uam_request_items (uam_request_id, item_type, change_action);
CREATE UNIQUE INDEX IF NOT EXISTS uq_uam_request_items_matrix_cell
    ON uam_request_items (uam_request_id, position_short_name, role_id)
    WHERE item_type = 'MATRIX_CELL';

-- 8. uam_approval_logs
CREATE INDEX IF NOT EXISTS idx_uam_approval_logs_request_acted
    ON uam_approval_logs (uam_request_id, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_uam_approval_logs_actor_user
    ON uam_approval_logs (actor_user_id);

-- 9. uar_campaign
CREATE INDEX IF NOT EXISTS idx_uar_campaign_pic_config_id
    ON uar_campaign (pic_config_id);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_baseline_uam_id
    ON uar_campaign (baseline_uam_request_id);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_tenant_app_status
    ON uar_campaign (tenant_domain, application_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_app_period
    ON uar_campaign (application_id, review_year, review_period);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_year_period_status
    ON uar_campaign (review_year, review_period, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_drafter_status
    ON uar_campaign (drafter_user_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_status_due_date
    ON uar_campaign (status, due_date);
CREATE INDEX IF NOT EXISTS idx_uar_campaign_created_at
    ON uar_campaign (created_at DESC);

-- 10. uar_review_item
CREATE INDEX IF NOT EXISTS idx_uar_review_item_campaign_status
    ON uar_review_item (uar_campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_target_user_id
    ON uar_review_item (target_user_id);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_role_id
    ON uar_review_item (role_id);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_app_access_status
    ON uar_review_item (uar_campaign_id, app_access_status);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_bpo_step
    ON uar_review_item (uar_campaign_id, status, current_bpo_step);
CREATE INDEX IF NOT EXISTS idx_uar_review_item_follow_up_action
    ON uar_review_item (follow_up_action_code);

-- 11. user_application_status_logs
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_user_client
    ON user_application_status_logs (target_user_id, client_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_app_changed
    ON user_application_status_logs (application_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_app_status_logs_uar_campaign
    ON user_application_status_logs (uar_campaign_id);

-- 12. uar_approval_logs
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_campaign_acted
    ON uar_approval_logs (uar_campaign_id, acted_at DESC);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_review_item_id
    ON uar_approval_logs (uar_review_item_id);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_actor_user
    ON uar_approval_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS idx_uar_approval_logs_affected_items_gin
    ON uar_approval_logs USING GIN (affected_item_ids);


-- =============================================================================
-- SEED DATA: M_GENERAL_VARIABLE (Idempotent — 9 UAR LoV Options & App Configs)
-- =============================================================================
INSERT INTO m_general_variable (
    entity_group, variable_code, variable_label, description, sort_order, extra_config, is_active, created_by, updated_by
)
VALUES
    (
        'UAR_FOLLOW_UP_ACTION',
        'OK_ACCORDING_TO_ASSIGNMENT',
        'OK according to assignment',
        'User tetap aktif sesuai penugasan (wajib BA Penugasan maks. 1 tahun untuk User Review).',
        1,
        '{"requiresBaForUserReview": true, "maxBaOneYear": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'ROLE_MODIFICATION',
        'Role Modification',
        'Perubahan/penyesuaian role user (wajib mencantumkan role tujuan dan Berita Acara).',
        2,
        '{"requiresTargetRole": true, "requiresBa": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'REQUEST_EXCEPTION',
        'Request Exception',
        'Pengecualian khusus (dilengkapi NDE pengajuan dan Berita Acara Exception maks. 1 tahun).',
        3,
        '{"requiresBa": true, "maxBaOneYear": true, "requiresNde": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_ROLE',
        'Delete Role',
        'Menghapus role spesifik tertentu tanpa menghapus user sepenuhnya dari aplikasi.',
        4,
        '{"fullDeactivate": false}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_RETIREMENT',
        'Delete due to retirement',
        'Menghapus akses user dari aplikasi karena pensiun.',
        5,
        '{"fullDeactivate": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_INACTIVE_90_DAYS',
        'Delete for not logging in > 90 days',
        'Menghapus akses user karena tidak login lebih dari 90 hari.',
        6,
        '{"fullDeactivate": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_MISMATCH_UAM',
        'Delete because it doesn''t match UAM',
        'Menghapus akses user karena jabatan/role tidak sesuai matriks UAM.',
        7,
        '{"fullDeactivate": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_MUTATION_PROMOTION',
        'Delete due to mutation and/or promotion',
        'Menghapus akses user karena mutasi, promosi, atau resign.',
        8,
        '{"fullDeactivate": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'UAR_FOLLOW_UP_ACTION',
        'DELETE_USER_FROM_APPLICATION',
        'Delete User from Application',
        'Menghapus/menonaktifkan akses user dari aplikasi secara langsung tanpa mengubah Position maupun Role.',
        9,
        '{"fullDeactivate": true, "directAppUserRemoval": true}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'SYSTEM_SLA_CONFIG',
        'REPORTING_DAY_OF_NEXT_MONTH',
        'Tanggal SLA Pelaporan Bulan N+1',
        'Batas tanggal pelaporan UAM dan UAR pada bulan berikutnya.',
        1,
        '{"dayOfMonth": 15, "timezone": "Asia/Jakarta"}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'APP_PERIOD_TYPE',
        'QUARTERLY',
        'Quarterly (Triwulanan)',
        'Pilihan tipe periode triwulanan pada konfigurasi aplikasi.',
        1,
        '{"defaultFor": "UAM"}'::jsonb,
        TRUE, 'system', 'system'
    ),
    (
        'APP_PERIOD_TYPE',
        'MONTHLY',
        'Monthly (Bulanan)',
        'Pilihan tipe periode bulanan pada konfigurasi aplikasi.',
        2,
        '{"defaultFor": "UAR"}'::jsonb,
        TRUE, 'system', 'system'
    )
ON CONFLICT (entity_group, variable_code) DO NOTHING;

COMMIT;
