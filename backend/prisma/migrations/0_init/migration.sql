-- Базовая миграция (baseline): схема БД на момент внедрения Prisma.
-- Получена из database/init/*.sql + src/db/legacySchema.js (pg_dump --schema-only).
-- На существующих базах помечается применённой (prisma migrate resolve), на пустых — создаёт схему.

CREATE TABLE public.client_profiles (
    user_id bigint NOT NULL,
    training_goal text,
    health_constraints text,
    height_cm numeric(5,2),
    weight_kg numeric(5,2),
    body_fat_pct numeric(5,2),
    notes text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    photo_url text
);

CREATE TABLE public.client_program_items (
    id bigint NOT NULL,
    program_id bigint NOT NULL,
    exercise_id bigint NOT NULL,
    planned_date date,
    target_sets smallint,
    target_reps smallint,
    target_duration_min smallint,
    is_optional boolean DEFAULT false NOT NULL,
    sort_order smallint DEFAULT 1 NOT NULL
);

CREATE SEQUENCE public.client_program_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.client_program_items_id_seq OWNED BY public.client_program_items.id;

CREATE TABLE public.client_programs (
    id bigint NOT NULL,
    client_id bigint NOT NULL,
    coach_id bigint,
    template_id bigint,
    name character varying(150) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    starts_on date,
    ends_on date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_program_status_chk CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'active'::character varying, 'archived'::character varying])::text[])))
);

CREATE SEQUENCE public.client_programs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.client_programs_id_seq OWNED BY public.client_programs.id;

CREATE TABLE public.client_task_comments (
    id bigint NOT NULL,
    task_id bigint NOT NULL,
    coach_id bigint,
    comment_text text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.client_task_comments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.client_task_comments_id_seq OWNED BY public.client_task_comments.id;

CREATE TABLE public.client_tasks (
    id bigint NOT NULL,
    client_id bigint NOT NULL,
    program_item_id bigint,
    planned_weekday smallint,
    title character varying(200) NOT NULL,
    description text,
    is_completed boolean DEFAULT false NOT NULL,
    completed_at timestamp with time zone,
    coach_comment text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    exercise_name character varying(150),
    planned_day date,
    planned_weight_kg numeric(6,2),
    planned_sets smallint,
    planned_reps smallint,
    actual_weight_kg numeric(6,2),
    actual_sets smallint,
    actual_reps smallint,
    exercise_id bigint,
    program_id bigint,
    valid_from date,
    valid_until date
);

CREATE SEQUENCE public.client_tasks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.client_tasks_id_seq OWNED BY public.client_tasks.id;

CREATE TABLE public.client_training_days (
    id bigint NOT NULL,
    client_id bigint NOT NULL,
    training_day date,
    weekday_code smallint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_training_days_weekday_code_check CHECK (((weekday_code >= 1) AND (weekday_code <= 7)))
);

CREATE SEQUENCE public.client_training_days_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.client_training_days_id_seq OWNED BY public.client_training_days.id;

CREATE TABLE public.coach_clients (
    coach_id bigint NOT NULL,
    client_id bigint NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT coach_client_not_same CHECK ((coach_id <> client_id))
);

CREATE TABLE public.coach_messages (
    id bigint NOT NULL,
    coach_id bigint NOT NULL,
    client_id bigint NOT NULL,
    sender_id bigint NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.coach_messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.coach_messages_id_seq OWNED BY public.coach_messages.id;

CREATE TABLE public.coach_notes (
    id bigint NOT NULL,
    coach_id bigint NOT NULL,
    title character varying(200) DEFAULT ''::character varying NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.coach_notes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.coach_notes_id_seq OWNED BY public.coach_notes.id;

CREATE TABLE public.coach_profiles (
    user_id bigint NOT NULL,
    photo_url text,
    achievements text DEFAULT ''::text NOT NULL,
    age_years smallint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT coach_profiles_age_years_check CHECK (((age_years IS NULL) OR ((age_years >= 16) AND (age_years <= 100))))
);

CREATE TABLE public.exercises (
    id bigint NOT NULL,
    training_type_id bigint,
    muscle_group character varying(64) DEFAULT 'other'::character varying NOT NULL,
    name character varying(150) NOT NULL,
    description text,
    difficulty_level smallint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    instruction_text text,
    media_image_url text,
    media_video_url text,
    load_type character varying(32) DEFAULT 'weighted'::character varying NOT NULL,
    CONSTRAINT exercises_difficulty_level_check CHECK (((difficulty_level >= 1) AND (difficulty_level <= 5)))
);

CREATE SEQUENCE public.exercises_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.exercises_id_seq OWNED BY public.exercises.id;

CREATE TABLE public.food_entries (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    entry_date date DEFAULT CURRENT_DATE NOT NULL,
    meal_type character varying(32) DEFAULT 'meal'::character varying NOT NULL,
    name character varying(200) NOT NULL,
    calories integer NOT NULL,
    protein_g numeric(6,1),
    fat_g numeric(6,1),
    carbs_g numeric(6,1),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT food_entries_calories_check CHECK ((calories >= 0))
);

CREATE SEQUENCE public.food_entries_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.food_entries_id_seq OWNED BY public.food_entries.id;

CREATE TABLE public.payments (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    amount_cents integer NOT NULL,
    currency character varying(3) DEFAULT 'usd'::character varying NOT NULL,
    product_code character varying(64) DEFAULT 'coach_subscription'::character varying NOT NULL,
    product_name character varying(200) NOT NULL,
    status character varying(32) DEFAULT 'pending'::character varying NOT NULL,
    stripe_checkout_session_id character varying(255),
    stripe_payment_intent_id character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT payments_amount_cents_check CHECK ((amount_cents > 0)),
    CONSTRAINT payments_status_chk CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'paid'::character varying, 'failed'::character varying, 'canceled'::character varying, 'expired'::character varying])::text[])))
);

CREATE SEQUENCE public.payments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.payments_id_seq OWNED BY public.payments.id;

CREATE TABLE public.program_template_items (
    id bigint NOT NULL,
    template_id bigint NOT NULL,
    exercise_id bigint NOT NULL,
    day_number smallint NOT NULL,
    target_sets smallint,
    target_reps smallint,
    target_duration_min smallint,
    sort_order smallint DEFAULT 1 NOT NULL,
    CONSTRAINT program_template_items_day_number_check CHECK (((day_number >= 1) AND (day_number <= 31)))
);

CREATE SEQUENCE public.program_template_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.program_template_items_id_seq OWNED BY public.program_template_items.id;

CREATE TABLE public.program_templates (
    id bigint NOT NULL,
    name character varying(150) NOT NULL,
    description text,
    training_type_id bigint,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.program_templates_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.program_templates_id_seq OWNED BY public.program_templates.id;

CREATE TABLE public.progress_metrics (
    id bigint NOT NULL,
    client_id bigint NOT NULL,
    metric_date date DEFAULT CURRENT_DATE NOT NULL,
    age_years smallint,
    weight_kg numeric(5,2),
    body_fat_pct numeric(5,2),
    chest_cm numeric(5,2),
    waist_cm numeric(5,2),
    hips_cm numeric(5,2),
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    height_cm numeric(5,2)
);

CREATE SEQUENCE public.progress_metrics_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.progress_metrics_id_seq OWNED BY public.progress_metrics.id;

CREATE TABLE public.progress_stats (
    id bigint NOT NULL,
    client_id bigint NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    completed_tasks integer DEFAULT 0 NOT NULL,
    completion_rate_pct numeric(5,2),
    workouts_done integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.progress_stats_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.progress_stats_id_seq OWNED BY public.progress_stats.id;

CREATE TABLE public.roles (
    id bigint NOT NULL,
    code character varying(32) NOT NULL,
    name character varying(64) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;

CREATE TABLE public.training_types (
    id bigint NOT NULL,
    code character varying(32) NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE SEQUENCE public.training_types_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.training_types_id_seq OWNED BY public.training_types.id;

CREATE TABLE public.user_notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    body text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone
);

CREATE SEQUENCE public.user_notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.user_notifications_id_seq OWNED BY public.user_notifications.id;

CREATE TABLE public.user_roles (
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.users (
    id bigint NOT NULL,
    email character varying(255) NOT NULL,
    password_hash text NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    birth_date date,
    phone character varying(30),
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    gender character varying(16),
    google_calendar_refresh_token text,
    google_calendar_access_token text,
    google_calendar_token_expiry timestamp with time zone,
    google_calendar_id character varying(255),
    telegram_id bigint,
    google_sub character varying(255)
);

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;

ALTER TABLE ONLY public.client_program_items ALTER COLUMN id SET DEFAULT nextval('public.client_program_items_id_seq'::regclass);

ALTER TABLE ONLY public.client_programs ALTER COLUMN id SET DEFAULT nextval('public.client_programs_id_seq'::regclass);

ALTER TABLE ONLY public.client_task_comments ALTER COLUMN id SET DEFAULT nextval('public.client_task_comments_id_seq'::regclass);

ALTER TABLE ONLY public.client_tasks ALTER COLUMN id SET DEFAULT nextval('public.client_tasks_id_seq'::regclass);

ALTER TABLE ONLY public.client_training_days ALTER COLUMN id SET DEFAULT nextval('public.client_training_days_id_seq'::regclass);

ALTER TABLE ONLY public.coach_messages ALTER COLUMN id SET DEFAULT nextval('public.coach_messages_id_seq'::regclass);

ALTER TABLE ONLY public.coach_notes ALTER COLUMN id SET DEFAULT nextval('public.coach_notes_id_seq'::regclass);

ALTER TABLE ONLY public.exercises ALTER COLUMN id SET DEFAULT nextval('public.exercises_id_seq'::regclass);

ALTER TABLE ONLY public.food_entries ALTER COLUMN id SET DEFAULT nextval('public.food_entries_id_seq'::regclass);

ALTER TABLE ONLY public.payments ALTER COLUMN id SET DEFAULT nextval('public.payments_id_seq'::regclass);

ALTER TABLE ONLY public.program_template_items ALTER COLUMN id SET DEFAULT nextval('public.program_template_items_id_seq'::regclass);

ALTER TABLE ONLY public.program_templates ALTER COLUMN id SET DEFAULT nextval('public.program_templates_id_seq'::regclass);

ALTER TABLE ONLY public.progress_metrics ALTER COLUMN id SET DEFAULT nextval('public.progress_metrics_id_seq'::regclass);

ALTER TABLE ONLY public.progress_stats ALTER COLUMN id SET DEFAULT nextval('public.progress_stats_id_seq'::regclass);

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);

ALTER TABLE ONLY public.training_types ALTER COLUMN id SET DEFAULT nextval('public.training_types_id_seq'::regclass);

ALTER TABLE ONLY public.user_notifications ALTER COLUMN id SET DEFAULT nextval('public.user_notifications_id_seq'::regclass);

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);

ALTER TABLE ONLY public.client_profiles
    ADD CONSTRAINT client_profiles_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY public.client_program_items
    ADD CONSTRAINT client_program_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_programs
    ADD CONSTRAINT client_programs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_task_comments
    ADD CONSTRAINT client_task_comments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_tasks
    ADD CONSTRAINT client_tasks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_training_days
    ADD CONSTRAINT client_training_days_client_weekday_key UNIQUE (client_id, weekday_code);

ALTER TABLE ONLY public.client_training_days
    ADD CONSTRAINT client_training_days_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_training_days
    ADD CONSTRAINT client_training_days_unique UNIQUE (client_id, training_day);

ALTER TABLE ONLY public.coach_clients
    ADD CONSTRAINT coach_clients_pkey PRIMARY KEY (client_id);

ALTER TABLE ONLY public.coach_messages
    ADD CONSTRAINT coach_messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.coach_notes
    ADD CONSTRAINT coach_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.coach_profiles
    ADD CONSTRAINT coach_profiles_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.food_entries
    ADD CONSTRAINT food_entries_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_stripe_checkout_session_id_key UNIQUE (stripe_checkout_session_id);

ALTER TABLE ONLY public.program_template_items
    ADD CONSTRAINT program_template_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.program_templates
    ADD CONSTRAINT program_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.progress_metrics
    ADD CONSTRAINT progress_metrics_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.progress_stats
    ADD CONSTRAINT progress_stats_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_code_key UNIQUE (code);

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.training_types
    ADD CONSTRAINT training_types_code_key UNIQUE (code);

ALTER TABLE ONLY public.training_types
    ADD CONSTRAINT training_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_notifications
    ADD CONSTRAINT user_notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_google_sub_key UNIQUE (google_sub);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_telegram_id_key UNIQUE (telegram_id);

CREATE INDEX idx_client_programs_client ON public.client_programs USING btree (client_id);

CREATE INDEX idx_client_task_comments_task ON public.client_task_comments USING btree (task_id, created_at DESC);

CREATE INDEX idx_client_tasks_client ON public.client_tasks USING btree (client_id);

CREATE INDEX idx_client_tasks_client_program ON public.client_tasks USING btree (client_id, program_id);

CREATE INDEX idx_client_training_days_client_day ON public.client_training_days USING btree (client_id, training_day);

CREATE INDEX idx_coach_clients_coach ON public.coach_clients USING btree (coach_id);

CREATE INDEX idx_coach_messages_pair ON public.coach_messages USING btree (coach_id, client_id, created_at);

CREATE INDEX idx_coach_notes_coach ON public.coach_notes USING btree (coach_id, updated_at DESC);

CREATE INDEX idx_food_entries_user_date ON public.food_entries USING btree (user_id, entry_date DESC);

CREATE INDEX idx_payments_status ON public.payments USING btree (status);

CREATE INDEX idx_payments_user_id ON public.payments USING btree (user_id);

CREATE INDEX idx_progress_metrics_client_date ON public.progress_metrics USING btree (client_id, metric_date);

CREATE INDEX idx_user_notifications_unread ON public.user_notifications USING btree (user_id) WHERE (read_at IS NULL);

CREATE INDEX idx_user_notifications_user_created ON public.user_notifications USING btree (user_id, created_at DESC);

CREATE INDEX idx_user_roles_role_id ON public.user_roles USING btree (role_id);

CREATE INDEX idx_users_telegram_id ON public.users USING btree (telegram_id) WHERE (telegram_id IS NOT NULL);

CREATE UNIQUE INDEX uq_client_training_days_client_weekday ON public.client_training_days USING btree (client_id, weekday_code) WHERE (weekday_code IS NOT NULL);

ALTER TABLE ONLY public.client_profiles
    ADD CONSTRAINT client_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_program_items
    ADD CONSTRAINT client_program_items_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.client_program_items
    ADD CONSTRAINT client_program_items_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.client_programs(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_programs
    ADD CONSTRAINT client_programs_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_programs
    ADD CONSTRAINT client_programs_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_programs
    ADD CONSTRAINT client_programs_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.program_templates(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_task_comments
    ADD CONSTRAINT client_task_comments_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_task_comments
    ADD CONSTRAINT client_task_comments_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.client_tasks(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_tasks
    ADD CONSTRAINT client_tasks_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.client_tasks
    ADD CONSTRAINT client_tasks_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_tasks
    ADD CONSTRAINT client_tasks_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.client_programs(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_tasks
    ADD CONSTRAINT client_tasks_program_item_id_fkey FOREIGN KEY (program_item_id) REFERENCES public.client_program_items(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_training_days
    ADD CONSTRAINT client_training_days_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_clients
    ADD CONSTRAINT coach_clients_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_clients
    ADD CONSTRAINT coach_clients_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_messages
    ADD CONSTRAINT coach_messages_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_messages
    ADD CONSTRAINT coach_messages_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_messages
    ADD CONSTRAINT coach_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_notes
    ADD CONSTRAINT coach_notes_coach_id_fkey FOREIGN KEY (coach_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.coach_profiles
    ADD CONSTRAINT coach_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.exercises
    ADD CONSTRAINT exercises_training_type_id_fkey FOREIGN KEY (training_type_id) REFERENCES public.training_types(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.food_entries
    ADD CONSTRAINT food_entries_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.program_template_items
    ADD CONSTRAINT program_template_items_exercise_id_fkey FOREIGN KEY (exercise_id) REFERENCES public.exercises(id) ON DELETE RESTRICT;

ALTER TABLE ONLY public.program_template_items
    ADD CONSTRAINT program_template_items_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.program_templates(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.program_templates
    ADD CONSTRAINT program_templates_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.program_templates
    ADD CONSTRAINT program_templates_training_type_id_fkey FOREIGN KEY (training_type_id) REFERENCES public.training_types(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.progress_metrics
    ADD CONSTRAINT progress_metrics_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.progress_stats
    ADD CONSTRAINT progress_stats_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.training_types
    ADD CONSTRAINT training_types_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.user_notifications
    ADD CONSTRAINT user_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- Справочник ролей (обязателен для регистрации).
INSERT INTO public.roles (code, name)
VALUES ('ADMIN', 'Administrator'), ('COACH', 'Coach'), ('CLIENT', 'Client')
ON CONFLICT (code) DO NOTHING;
