# FocusTasks - Arquitectura de Software y Especificación Técnica
**Plataforma Integral de Productividad, Agenda Académica y Apuntes Digitales**
*Versión 1.0 - Metodología Ágil (Scrum)*

---

## 1. Visión y Alcance del Producto
**FocusTasks** es una plataforma orientada a resolver la dispersión de información, la gestión ineficiente de plazos académicos y la desorganización de notas en estudiantes universitarios, escolares y profesionales independientes.
Su arquitectura es **agnóstica e híbrida**, permitiendo su uso en cualquier entorno educativo o laboral sin depender de sistemas cerrados institucionales.

---

## 2. Diagrama de Arquitectura Global (Híbrida & Orientada a Servicios)

```mermaid
graph TD
    subgraph Clientes ["Capa de Presentación"]
        PC["💻 Frontend PC (React + Vite + Tailwind CSS)"]
        Mobile["📱 App Android (Kotlin + Jetpack Compose)"]
    end

    subgraph Gateway ["Seguridad y Enrutamiento"]
        NGINX["Reverse Proxy / SSL / Rate Limiter"]
        AuthMiddleware["JWT & RBAC Middleware"]
    end

    subgraph BackendApp ["Capa de Negocio (Node.js + Express / TypeScript)"]
        AuthModule["Módulo Auth & Usuarios"]
        TaskModule["Módulo Tareas & Kanban"]
        SubjectModule["Módulo Materias & Horarios"]
        NotebookModule["Módulo Cuadernos & Apuntes"]
        WorkspaceModule["Módulo Colaborativo"]
    end

    subgraph BackgroundServices ["Motores de Fondo"]
        CronService["Evaluador Cron / BullMQ"]
        EmailWorker["Dispatcher de Correo (SMTP / SendGrid)"]
        PushWorker["Firebase Cloud Messaging (Android)"]
    end

    subgraph DataLayer ["Capa de Persistencia"]
        Postgres[("🐘 PostgreSQL (Datos Relacionales & JSONB)")]
        Redis[("⚡ Redis (Caché & Colas de Alertas)")]
        S3Storage[("📦 Object Storage (Exportaciones / Archivos)")]
    end

    PC --> NGINX
    Mobile --> NGINX
    NGINX --> AuthMiddleware
    AuthMiddleware --> BackendApp

    BackendApp --> Postgres
    BackendApp --> Redis
    BackendApp --> S3Storage

    CronService --> Postgres
    CronService --> EmailWorker
    CronService --> PushWorker
    EmailWorker --> PC
    PushWorker --> Mobile
```

---

## 3. Modelo Entidad-Relación (MER)

```mermaid
erDiagram
    USERS ||--o{ WORKSPACES : "crea / administra"
    USERS ||--o{ WORKSPACE_MEMBERS : "pertenece"
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : "tiene"
    WORKSPACES ||--o{ SUBJECTS : "agrupa"
    USERS ||--o{ SUBJECTS : "posee"
    SUBJECTS ||--o{ SUBJECT_SCHEDULES : "tiene horarios"
    SUBJECTS ||--o{ TASKS : "contiene"
    WORKSPACES ||--o{ TASKS : "contiene"
    USERS ||--o{ TASKS : "crea / es asignado"
    TASKS ||--o{ NOTIFICATION_RULES : "dispara alertas"
    USERS ||--o{ NOTIFICATION_RULES : "recibe alertas"
    USERS ||--|| USER_PREFERENCES : "configura"
    SUBJECTS ||--o{ NOTEBOOKS : "organiza"
    USERS ||--o{ NOTEBOOKS : "posee"
    NOTEBOOKS ||--o{ NOTES : "contiene"
    USERS ||--o{ NOTES : "escribe"
    NOTIFICATION_RULES ||--o{ NOTIFICATION_LOGS : "registra envíos"

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        string institution_name
        enum role "STUDENT, TEACHER, GENERAL_USER"
        boolean is_active
        timestamptz created_at
    }

    SUBJECTS {
        uuid id PK
        uuid user_id FK
        uuid workspace_id FK
        string name
        string code
        string professor_name
        string color
        string icon
        boolean is_archived
    }

    TASKS {
        uuid id PK
        uuid user_id FK
        uuid subject_id FK
        uuid workspace_id FK
        uuid assigned_to_id FK
        string title
        text description
        enum type "TASK, WORKSHOP, EXAM, PROJECT"
        enum priority "LOW, MEDIUM, HIGH, URGENT"
        enum status "BACKLOG, TODO, IN_PROGRESS, REVIEW, COMPLETED"
        timestamptz due_date
        int estimated_pomodoros
        int completed_pomodoros
        int kanban_order
    }

    NOTEBOOKS {
        uuid id PK
        uuid user_id FK
        uuid subject_id FK
        string title
        string cover_color
        string icon
    }

    NOTES {
        uuid id PK
        uuid notebook_id FK
        uuid author_id FK
        string title
        jsonb content_json
        text content_text
        text[] tags
        boolean is_pinned
        int version
    }

    NOTIFICATION_RULES {
        uuid id PK
        uuid task_id FK
        uuid user_id FK
        enum channel "EMAIL, PUSH, IN_APP"
        int offset_value
        enum offset_unit "MINUTES, HOURS, DAYS"
        timestamptz scheduled_at
        boolean is_sent
    }
```

---

## 4. Identidad Visual y UI/UX (Paleta FocusTasks)

| Token Semántico | Color Hex | Uso Principal |
|---|---|---|
| **Primary Deep (Petróleo Oscuro)** | `#0B192C` | Barra de navegación, encabezados, botones oscuros, modo dark |
| **Primary Accent (Azul Océano)** | `#1E3E62` | Tarjetas activas, bordes destacados, sidebars |
| **Accent Emerald (Verde Esmeralda)** | `#008779` | Botones de acción (CTA), estados completados, éxito |
| **Accent Teal (Turquesa)** | `#00ADB5` | Resaltados clave, badges, indicadores Pomodoro |
| **Surface Light** | `#F8FAFC` | Fondo de pantalla claro |
| **Surface Dark** | `#0F172A` | Fondo de pantalla oscuro |
| **Warning / Prioridad Alta** | `#F59E0B` / `#EF4444` | Exámenes próximos y tareas urgentes |

