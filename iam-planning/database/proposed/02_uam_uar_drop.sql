-- =============================================================================
-- IAM-Telin Governance Database Reset / Rollback Script (DEV / STAGING ONLY)
-- =============================================================================
-- Project : IAM-Telin (WSO2 Identity Server v7.3.x Customization)
-- Dialect : PostgreSQL 15+
-- WARNING : Destructive script! Drops ONLY the 12 new governance tables in
--           reverse topological order (child -> parent).
--           DOES NOT touch existing tables from shared_added_table.sql.
-- =============================================================================

BEGIN;

DROP TABLE IF EXISTS uar_approval_logs CASCADE;
DROP TABLE IF EXISTS uar_review_item CASCADE;
DROP TABLE IF EXISTS uar_campaign CASCADE;
DROP TABLE IF EXISTS user_application_status_logs CASCADE;
DROP TABLE IF EXISTS uam_approval_logs CASCADE;
DROP TABLE IF EXISTS uam_request_items CASCADE;
DROP TABLE IF EXISTS uam_request CASCADE;
DROP TABLE IF EXISTS pic_config_audit_logs CASCADE;
DROP TABLE IF EXISTS pic_approval_steps CASCADE;
DROP TABLE IF EXISTS application_governance_schedule CASCADE;
DROP TABLE IF EXISTS position_role_matrix CASCADE;
DROP TABLE IF EXISTS application_pic_config CASCADE;

COMMIT;
