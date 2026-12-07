CREATE TABLE public.hr_entra_sync_job (
	job_id int8 GENERATED ALWAYS AS IDENTITY( INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START 1 CACHE 1 NO CYCLE) NOT NULL,
	nik text NOT NULL,
	operation text NOT NULL,
	"attributes" jsonb NOT NULL,
	status text DEFAULT 'PENDING'::text NOT NULL,
	attempt_count int4 DEFAULT 0 NOT NULL,
	next_attempt_at timestamptz DEFAULT now() NOT NULL,
	claim_token uuid NULL,
	lease_until timestamptz NULL,
	last_error text NULL,
	created_at timestamptz DEFAULT now() NOT NULL,
	updated_at timestamptz DEFAULT now() NOT NULL,
	completed_at timestamptz NULL,
	CONSTRAINT hr_entra_job_attempts CHECK ((attempt_count >= 0)),
	CONSTRAINT hr_entra_job_attributes CHECK (((jsonb_typeof(attributes) = 'object'::text) AND (attributes <> '{}'::jsonb))),
	CONSTRAINT hr_entra_job_claim CHECK ((((status = 'PROCESSING'::text) AND (claim_token IS NOT NULL) AND (lease_until IS NOT NULL)) OR ((status <> 'PROCESSING'::text) AND (claim_token IS NULL) AND (lease_until IS NULL)))),
	CONSTRAINT hr_entra_job_nik_format CHECK ((nik ~ '^[1-9][0-9]*$'::text)),
	CONSTRAINT hr_entra_job_operation CHECK ((operation = ANY (ARRAY['CREATE_USER'::text, 'UPDATE_ATTRIBUTES'::text]))),
	CONSTRAINT hr_entra_job_status CHECK ((status = ANY (ARRAY['PENDING'::text, 'PROCESSING'::text, 'RETRY'::text, 'DONE'::text, 'FAILED'::text]))),
	CONSTRAINT hr_entra_sync_job_attempt_count_not_null NOT NULL attempt_count,
	CONSTRAINT hr_entra_sync_job_attributes_not_null NOT NULL attributes,
	CONSTRAINT hr_entra_sync_job_created_at_not_null NOT NULL created_at,
	CONSTRAINT hr_entra_sync_job_job_id_not_null NOT NULL job_id,
	CONSTRAINT hr_entra_sync_job_next_attempt_at_not_null NOT NULL next_attempt_at,
	CONSTRAINT hr_entra_sync_job_nik_not_null NOT NULL nik,
	CONSTRAINT hr_entra_sync_job_operation_not_null NOT NULL operation,
	CONSTRAINT hr_entra_sync_job_pkey PRIMARY KEY (job_id),
	CONSTRAINT hr_entra_sync_job_status_not_null NOT NULL status,
	CONSTRAINT hr_entra_sync_job_updated_at_not_null NOT NULL updated_at
);
CREATE INDEX hr_entra_job_expired_lease_idx ON public.hr_entra_sync_job USING btree (lease_until) WHERE (status = 'PROCESSING'::text);
CREATE INDEX hr_entra_job_nik_order_idx ON public.hr_entra_sync_job USING btree (nik, job_id) WHERE (status <> 'DONE'::text);
CREATE UNIQUE INDEX hr_entra_job_one_processing_per_nik_idx ON public.hr_entra_sync_job USING btree (nik) WHERE (status = 'PROCESSING'::text);
CREATE INDEX hr_entra_job_ready_idx ON public.hr_entra_sync_job USING btree (next_attempt_at, job_id) WHERE (status = ANY (ARRAY['PENDING'::text, 'RETRY'::text]));


-- public.hr_entra_user_mapping definition

-- Drop table

-- DROP TABLE public.hr_entra_user_mapping;

CREATE TABLE public.hr_entra_user_mapping (
	nik text NOT NULL,
	entra_user_id uuid NOT NULL,
	created_at timestamptz DEFAULT now() NOT NULL,
	updated_at timestamptz DEFAULT now() NOT NULL,
	CONSTRAINT hr_entra_mapping_nik_format CHECK ((nik ~ '^[1-9][0-9]*$'::text)),
	CONSTRAINT hr_entra_user_mapping_created_at_not_null NOT NULL created_at,
	CONSTRAINT hr_entra_user_mapping_entra_user_id_key UNIQUE (entra_user_id),
	CONSTRAINT hr_entra_user_mapping_entra_user_id_not_null NOT NULL entra_user_id,
	CONSTRAINT hr_entra_user_mapping_nik_not_null NOT NULL nik,
	CONSTRAINT hr_entra_user_mapping_pkey PRIMARY KEY (nik),
	CONSTRAINT hr_entra_user_mapping_updated_at_not_null NOT NULL updated_at
);


-- public.hr_user definition

-- Drop table

-- DROP TABLE public.hr_user;

CREATE TABLE public.hr_user (
	id int8 GENERATED ALWAYS AS IDENTITY( INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START 1 CACHE 1 NO CYCLE) NOT NULL,
	"source" text NULL,
	nik text NOT NULL,
	employee_name text NULL,
	email text NULL,
	supervisor_nik text NULL,
	job_roles text NULL,
	position_code text NULL,
	position_short_name text NULL,
	position_long_name text NULL,
	position_band text NULL,
	position_effective_date date NULL,
	unit_short_name text NULL,
	unit_long_name text NULL,
	division_short_name text NULL,
	division_long_name text NULL,
	personnel_area_code text NULL,
	personnel_sub_area_effective_date date NULL,
	retirement_date date NULL,
	insert_date timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	update_date timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"year" int2 NOT NULL,
	"month" int2 NOT NULL,
	CONSTRAINT chk_hr_user_month CHECK (((month >= 1) AND (month <= 12))),
	CONSTRAINT chk_hr_user_nik CHECK ((nik ~ '^[1-9][0-9]*$'::text)),
	CONSTRAINT chk_hr_user_position_code CHECK (((position_code IS NULL) OR ((position_code = btrim(position_code)) AND (position_code <> ''::text)))),
	CONSTRAINT chk_hr_user_supervisor_nik CHECK (((supervisor_nik IS NULL) OR (supervisor_nik ~ '^[1-9][0-9]*$'::text))),
	CONSTRAINT hr_user_id_not_null NOT NULL id,
	CONSTRAINT hr_user_insert_date_not_null NOT NULL insert_date,
	CONSTRAINT hr_user_month_not_null NOT NULL month,
	CONSTRAINT hr_user_nik_not_null NOT NULL nik,
	CONSTRAINT hr_user_pkey PRIMARY KEY (id),
	CONSTRAINT hr_user_update_date_not_null NOT NULL update_date,
	CONSTRAINT hr_user_year_not_null NOT NULL year,
	CONSTRAINT uq_hr_user_nik UNIQUE (nik)
);
CREATE INDEX idx_hr_user_job_roles ON public.hr_user USING btree (job_roles);
CREATE INDEX idx_hr_user_position_code ON public.hr_user USING btree (position_code);
CREATE INDEX idx_hr_user_supervisor_nik ON public.hr_user USING btree (supervisor_nik);

-- Table Triggers

create trigger trg_prepare_hr_user before
insert
    or
update
    on
    public.hr_user for each row execute function prepare_hr_user();


-- public.iam_user_application_access definition

-- Drop table

-- DROP TABLE public.iam_user_application_access;

CREATE TABLE public.iam_user_application_access (
	user_id text NOT NULL,
	client_id text NOT NULL,
	is_enabled bool DEFAULT true NOT NULL,
	remarks text NULL,
	updated_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT iam_user_application_access_client_id_not_null NOT NULL client_id,
	CONSTRAINT iam_user_application_access_is_enabled_not_null NOT NULL is_enabled,
	CONSTRAINT iam_user_application_access_pkey PRIMARY KEY (user_id, client_id),
	CONSTRAINT iam_user_application_access_updated_at_not_null NOT NULL updated_at,
	CONSTRAINT iam_user_application_access_user_id_not_null NOT NULL user_id
);


-- public.position_group_mapping definition

-- Drop table

-- DROP TABLE public.position_group_mapping;

CREATE TABLE public.position_group_mapping (
	id int8 GENERATED ALWAYS AS IDENTITY( INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START 1 CACHE 1 NO CYCLE) NOT NULL,
	position_code text NOT NULL,
	group_id text NOT NULL,
	is_active bool DEFAULT true NOT NULL,
	insert_date timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	update_date timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT chk_position_group_mapping_group CHECK (((group_id = btrim(group_id)) AND (group_id <> ''::text))),
	CONSTRAINT chk_position_group_mapping_position CHECK (((position_code = btrim(position_code)) AND (position_code <> ''::text))),
	CONSTRAINT position_group_mapping_group_id_not_null NOT NULL group_id,
	CONSTRAINT position_group_mapping_id_not_null NOT NULL id,
	CONSTRAINT position_group_mapping_insert_date_not_null NOT NULL insert_date,
	CONSTRAINT position_group_mapping_is_active_not_null NOT NULL is_active,
	CONSTRAINT position_group_mapping_pkey PRIMARY KEY (id),
	CONSTRAINT position_group_mapping_position_code_not_null NOT NULL position_code,
	CONSTRAINT position_group_mapping_update_date_not_null NOT NULL update_date,
	CONSTRAINT uq_position_group_mapping UNIQUE (position_code, group_id)
);
CREATE INDEX idx_position_group_mapping_group ON public.position_group_mapping USING btree (group_id);
CREATE UNIQUE INDEX uq_position_one_active_group ON public.position_group_mapping USING btree (position_code) WHERE (is_active = true);

-- Table Triggers

create trigger trg_position_group_mapping_history after
insert
    or
delete
    or
update
    on
    public.position_group_mapping for each row execute function log_position_group_mapping_history();
create trigger trg_prepare_position_group_mapping before
insert
    or
update
    on
    public.position_group_mapping for each row execute function prepare_position_group_mapping();


-- public.position_group_mapping_history definition

-- Drop table

-- DROP TABLE public.position_group_mapping_history;

CREATE TABLE public.position_group_mapping_history (
	history_id int8 GENERATED ALWAYS AS IDENTITY( INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START 1 CACHE 1 NO CYCLE) NOT NULL,
	mapping_id int8 NOT NULL,
	operation text NOT NULL,
	old_data jsonb NULL,
	new_data jsonb NULL,
	changed_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
	changed_by text DEFAULT CURRENT_USER NOT NULL,
	CONSTRAINT chk_position_group_history_operation CHECK ((operation = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text]))),
	CONSTRAINT position_group_mapping_history_changed_at_not_null NOT NULL changed_at,
	CONSTRAINT position_group_mapping_history_changed_by_not_null NOT NULL changed_by,
	CONSTRAINT position_group_mapping_history_history_id_not_null NOT NULL history_id,
	CONSTRAINT position_group_mapping_history_mapping_id_not_null NOT NULL mapping_id,
	CONSTRAINT position_group_mapping_history_operation_not_null NOT NULL operation,
	CONSTRAINT position_group_mapping_history_pkey PRIMARY KEY (history_id)
);
CREATE INDEX idx_position_group_history_mapping ON public.position_group_mapping_history USING btree (mapping_id, changed_at);
