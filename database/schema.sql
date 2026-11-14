-- ==============================================================================
-- FocusTasks Database Schema (PostgreSQL)
-- Plataforma de Gestión Académica, Productividad y Apuntes Digitales
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- ENUM TYPES
-- ------------------------------------------------------------------------------
CREATE TYPE user_role AS ENUM ('STUDENT', 'TEACHER', 'GENERAL_USER', 'ADMIN');
CREATE TYPE task_type AS ENUM ('TASK', 'WORKSHOP', 'EXAM', 'PROJECT', 'READING', 'OTHER');
CREATE TYPE task_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE task_status AS ENUM ('BACKLOG', 'TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED');
CREATE TYPE workspace_role AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');
CREATE TYPE notification_channel AS ENUM ('EMAIL', 'PUSH', 'IN_APP');
CREATE TYPE time_unit AS ENUM ('MINUTES', 'HOURS', 'DAYS');
CREATE TYPE notification_log_status AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');
CREATE TYPE app_theme AS ENUM ('LIGHT', 'DARK', 'SYSTEM');

-- ------------------------------------------------------------------------------
-- 1. USERS & PROFILES
-- ------------------------------------------------------------------------------
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    institution_name VARCHAR(150),
    career_or_occupation VARCHAR(150),
    role user_role NOT NULL DEFAULT 'STUDENT',
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);

-- ------------------------------------------------------------------------------
-- 2. USER PREFERENCES & CONFIGURATIONS
-- ------------------------------------------------------------------------------
CREATE TABLE user_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme app_theme NOT NULL DEFAULT 'SYSTEM',
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    push_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    weekly_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    weekly_digest_day_of_week INT NOT NULL DEFAULT 1 CHECK (weekly_digest_day_of_week BETWEEN 1 AND 7), -- 1: Lunes
    default_reminder_offset_value INT NOT NULL DEFAULT 24,
    default_reminder_offset_unit time_unit NOT NULL DEFAULT 'HOURS',
    pomodoro_work_duration INT NOT NULL DEFAULT 25,     -- minutos
    pomodoro_short_break INT NOT NULL DEFAULT 5,        -- minutos
    pomodoro_long_break INT NOT NULL DEFAULT 15,        -- minutos
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 3. WORKSPACES (Espacios Colaborativos)
-- ------------------------------------------------------------------------------
CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(120) NOT NULL,
    description TEXT,
    color VARCHAR(7) DEFAULT '#0F766E', -- Acabado esmeralda/petróleo
    icon VARCHAR(50) DEFAULT 'folder',
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    is_personal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workspace_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role workspace_role NOT NULL DEFAULT 'MEMBER',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_workspace_user UNIQUE(workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_user ON workspace_members(user_id);
CREATE INDEX idx_workspace_members_ws ON workspace_members(workspace_id);

-- ------------------------------------------------------------------------------
-- 4. SUBJECTS (Materias / Asignaturas / Proyectos)
-- ------------------------------------------------------------------------------
CREATE TABLE subjects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50),
    professor_name VARCHAR(150),
    professor_email VARCHAR(255),
    classroom_or_link VARCHAR(255),
    color VARCHAR(7) NOT NULL DEFAULT '#1E3E62', -- Azul petróleo FocusTasks
    icon VARCHAR(50) DEFAULT 'book-open',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subjects_user ON subjects(user_id);
CREATE INDEX idx_subjects_workspace ON subjects(workspace_id);

CREATE TABLE subject_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7), -- 1 = Lunes, 7 = Domingo
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    location_details VARCHAR(150),
    CONSTRAINT chk_schedule_time CHECK (start_time < end_time)
);

CREATE INDEX idx_subject_schedules_subject ON subject_schedules(subject_id);

-- ------------------------------------------------------------------------------
-- 5. TASKS & ACTIVITIES (Actividades Académicas / Entregables)
-- ------------------------------------------------------------------------------
CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- Creador
    subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
    workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
    assigned_to_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Responsable (colaborativo)
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type task_type NOT NULL DEFAULT 'TASK',
    priority task_priority NOT NULL DEFAULT 'MEDIUM',
    status task_status NOT NULL DEFAULT 'TODO',
    due_date TIMESTAMPTZ,
    estimated_pomodoros INT NOT NULL DEFAULT 1,
    completed_pomodoros INT NOT NULL DEFAULT 0,
    kanban_order INT NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_user ON tasks(user_id);
CREATE INDEX idx_tasks_subject ON tasks(subject_id);
CREATE INDEX idx_tasks_workspace ON tasks(workspace_id);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);
CREATE INDEX idx_tasks_status ON tasks(status);

-- ------------------------------------------------------------------------------
-- 6. NOTEBOOKS & DIGITAL NOTES ("Modo Cuaderno")
-- ------------------------------------------------------------------------------
CREATE TABLE notebooks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
    workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    cover_color VARCHAR(7) DEFAULT '#008779', -- Verde esmeralda / turquesa
    icon VARCHAR(50) DEFAULT 'bookmark',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notebooks_user ON notebooks(user_id);
CREATE INDEX idx_notebooks_subject ON notebooks(subject_id);

CREATE TABLE notes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    notebook_id UUID NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Apunte sin título',
    content_json JSONB NOT NULL DEFAULT '{"type":"doc","content":[]}', -- Formato estructurado TipTap / Prosemirror
    content_text TEXT, -- Texto plano para búsquedas 'full-text'
    tags TEXT[] DEFAULT '{}',
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notes_notebook ON notes(notebook_id);
CREATE INDEX idx_notes_search ON notes USING gin(to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(content_text, '')));

-- ------------------------------------------------------------------------------
-- 7. NOTIFICATION ENGINE: RULES & DISPATCH LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE notification_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel notification_channel NOT NULL DEFAULT 'EMAIL',
    offset_value INT NOT NULL,              -- Ej: 1, 2, 24, 48
    offset_unit time_unit NOT NULL,         -- 'DAYS', 'HOURS', 'MINUTES'
    scheduled_at TIMESTAMPTZ NOT NULL,      -- tasks.due_date - (offset_value * unit)
    is_sent BOOLEAN NOT NULL DEFAULT FALSE,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índice crítico para el motor evaluador de recordatorios por minuto
CREATE INDEX idx_notif_rules_pending ON notification_rules(scheduled_at, is_sent) 
WHERE is_sent = FALSE;

CREATE TABLE notification_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    notification_rule_id UUID REFERENCES notification_rules(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    channel notification_channel NOT NULL,
    status notification_log_status NOT NULL,
    error_message TEXT,
    payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_logs_user ON notification_logs(user_id);
CREATE INDEX idx_notif_logs_created ON notification_logs(created_at);

-- ------------------------------------------------------------------------------
-- 8. TRIGGERS AUTOMÁTICOS DE AUDITORÍA (updated_at)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_user_preferences_updated_at BEFORE UPDATE ON user_preferences FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_workspaces_updated_at BEFORE UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_subjects_updated_at BEFORE UPDATE ON subjects FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_notebooks_updated_at BEFORE UPDATE ON notebooks FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_notes_updated_at BEFORE UPDATE ON notes FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
CREATE TRIGGER trg_notif_rules_updated_at BEFORE UPDATE ON notification_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

