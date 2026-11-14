<div align="center">

# 🎯 FocusTasks (V.2.0.18)
### Plataforma de Gestión Académica Híbrida (Web & Android) con Arquitectura Segura y DevSecOps

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Capacitor](https://img.shields.io/badge/Capacitor-Android_8.6-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Deployment-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://focustasks-six.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

<br/>

**FocusTasks** es una aplicación integral diseñada para optimizar la productividad y organización de estudiantes universitarios y docentes. Integra gestión de entregas por estados (Kanban), almanaque y agenda diaria táctil, cuadernos digitales con exportación a PDF, control de asignaturas, temporizador Pomodoro y un motor dual de recordatorios con notificaciones nativas en Android.

🌐 **Demo en Producción:** [focustasks-six.vercel.app](https://focustasks-six.vercel.app)  
📱 **Artefacto Móvil:** APK firmado para Android compilado con Capacitor 8 y Java `AlarmManager`.

</div>

---

## 📸 Capturas de la Aplicación

<div align="center">
  <table>
    <tr>
      <td width="50%" align="center">
        <b>📋 Tablero Kanban y Prioridades</b><br/><br/>
        <img src="docs/screenshots/kanban.png" width="95%" alt="Tablero Kanban FocusTasks" style="border-radius: 12px;"/>
      </td>
      <td width="50%" align="center">
        <b>📝 Creación de Actividades con Alarmas</b><br/><br/>
        <img src="docs/screenshots/task_modal.png" width="95%" alt="Creación de Actividad" style="border-radius: 12px;"/>
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <b>📓 Cuadernos Digitales (Metáfora Física)</b><br/><br/>
        <img src="docs/screenshots/notebooks.png" width="95%" alt="Cuadernos Digitales" style="border-radius: 12px;"/>
      </td>
      <td width="50%" align="center">
        <b>📚 Gestión de Asignaturas & Progreso</b><br/><br/>
        <img src="docs/screenshots/subjects.png" width="95%" alt="Gestión de Asignaturas" style="border-radius: 12px;"/>
      </td>
    </tr>
  </table>
</div>

---

## 🌟 Características Principales

- **🔐 Autenticación & Matriz RBAC (Zero-Trust):**
  - Registro e inicio de sesión seguro con tokens JWT y hashing `bcrypt` provistos por Supabase Auth.
  - Control de acceso basado en roles (`student`, `teacher`, `admin`) con validación estricta a nivel de base de datos (`CHECK constraint`).
  - Registro de auditoría estructurado en `public.audit_logs` con minimización de datos (sin almacenar contraseñas ni PII).

- **🛡️ Seguridad a Nivel de Datos (Row Level Security - RLS):**
  - Políticas RLS activas en las 6 tablas relacionales (`profiles`, `subjects`, `tasks`, `notebooks`, `notes`, `audit_logs`).
  - Mitigación directa de **OWASP A01 (Broken Access Control)** garantizando que ningún usuario acceda a información ajena (`auth.uid() = user_id`).
  - Consultas parametrizadas mediante el cliente PostgREST, eliminando riesgos de Inyección SQL (**OWASP A03**).

- **⚡ Sincronización en Tiempo Real Multiplataforma:**
  - Canales WebSocket (`postgres_changes`) con debounce inteligente de 2.5s para mantener sincronizados el navegador PC y la app Android sin colisiones.
  - Almacenamiento local optimista con Zustand (`localStorage`), con protección automática ante límites de cuota (5MB) para apuntes con imágenes.

- **📅 Agenda Móvil y Almanaque Rediseñado:**
  - Visualización mensual con botones circulares táctiles (36px) y navegación por gestos (*swipe* horizontal).
  - Alertas preventivas en vivo si la fecha/hora seleccionada para una alarma ya caducó.

- **📊 Tablero Kanban & Prioridades Inteligentes:**
  - 4 estados de ciclo de vida: `Por Hacer (TODO)`, `En Progreso (IN_PROGRESS)`, `En Revisión (REVIEW)` y `Completada (COMPLETED)`.
  - Ordenamiento automático por severidad: `URGENT` ➜ `HIGH` ➜ `MEDIUM` ➜ `LOW`, con acentos cromáticos de alto contraste.
  - Filtro por materia con truncado elástico (`min-w-0`), adaptado para pantallas móviles estrechas.

- **📖 Cuadernos Digitales & Apuntes Seguros:**
  - Metáfora visual de cuaderno real con lomo a color, anillos en espiral y vista previa en vivo de la portada.
  - Hojas de apuntes rayadas con fecha, extracto limpio y renombrado rápido.
  - Exportación de notas a PDF (formato A4) con `jsPDF` y `@capacitor/filesystem`.

- **⏰ Motor de Notificaciones y Alarmas Dual:**
  - En Web/Escritorio: Evaluador en vivo en primer plano con alertas sonoras en pantalla.
  - En Android nativo: Programación en canal de alta prioridad con `@capacitor/local-notifications` y servicio en segundo plano con `AlarmManager.setAlarmClock` en Java (`AlarmScheduler.java`).
  - Deduplicación persistente mediante `firedAlarmKeys` para evitar alarmas fantasmas al reabrir la app.

- **🍅 Temporizador de Enfoque Pomodoro:**
  - Ciclos de trabajo personalizables (25 min por defecto) con pausas cortas y largas.
  - Contador de minutos acumulados y sesiones completadas en el día.

---

## 🏗️ Arquitectura del Sistema

```
                      ┌──────────────────────────────────────┐
                      │          Cliente FocusTasks          │
                      │  (React 18 + TS + Tailwind + Zustand)│
                      └──────────────────┬───────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │ HTTPS / WSS (TLS 1.3)                         │ Puente Nativo
                 ▼                                               ▼
   ┌───────────────────────────┐                   ┌───────────────────────────┐
   │       Vercel Edge         │                   │   Capacitor 8 (Android)   │
   │  (Hosting SPA + CI/CD)    │                   │   - LocalNotifications    │
   └─────────────┬─────────────┘                   │   - Java AlarmManager     │
                 │                                 └───────────────────────────┘
                 ▼
   ┌───────────────────────────────────────────────────────────┐
   │                 Supabase Backend-as-a-Service             │
   │  ┌──────────────────────┐      ┌────────────────────────┐ │
   │  │    Supabase Auth     │      │     PostgREST API      │ │
   │  │   (JWT + Bcrypt)     │      │ (Consultas Parametriz) │ │
   │  └──────────┬───────────┘      └───────────┬────────────┘ │
   │             │                              │              │
   │             ▼                              ▼              │
   │  ┌──────────────────────────────────────────────────────┐ │
   │  │               PostgreSQL Database (Cifrado AES-256)   │ │
   │  │   - Row Level Security (RLS) en todas las tablas     │ │
   │  │   - Trigger PL/pgSQL on_auth_user_created (RBAC)     │ │
   │  │   - Tabla audit_logs para trazabilidad sin PII       │ │
   │  └──────────────────────────────────────────────────────┘ │
   └───────────────────────────────────────────────────────────┘
```

---

## 🔒 Pipeline DevSecOps (CI/CD)

El proyecto cuenta con un flujo automatizado de integración y entrega continua en `.github/workflows/devsecops.yml`:

```mermaid
flowchart LR
    A[Push / PR] --> B[1. Secret Scan: Gitleaks]
    B --> C[2. SAST & SCA: ESLint + npm audit]
    C --> D[3. Build Hermético: tsc + vite build]
    D --> E[Despliegue Vercel / Compilación APK]
```

1. **Secret Scanning:** `Gitleaks v2` escanea el repositorio para evitar fuga de tokens o secretos.
2. **SAST & SCA:** Análisis estático de código TypeScript y auditoría de vulnerabilidades con `npm audit`.
3. **Build Hermético:** Tipado estricto con `tsc` y empaquetado optimizado con `vite build`.

---

## 💻 Tecnologías Utilizadas

| Categoría | Tecnologías |
|---|---|
| **Frontend** | React 18, TypeScript, Tailwind CSS, Lucide Icons, Canvas Confetti |
| **Gestión de Estado** | Zustand 5 (Persistencia híbrida + optimizaciones de cuota) |
| **Backend & Cloud** | Supabase (PostgreSQL 15, PostgREST, Auth JWT, Realtime WebSockets) |
| **Mobile Híbrido** | Capacitor 8, Android SDK, Gradle 8.14, Java `AlarmManager` |
| **Seguridad & CI/CD** | GitHub Actions, Gitleaks, ESLint, TLS 1.3, Row Level Security (RLS) |
| **Despliegue** | Vercel (Web SPA), APK firmado para Android |

---

## 🚀 Instalación y Puesta en Marcha Local

### Prerrequisitos
- Node.js (v18 o superior)
- npm (v9 o superior)
- Cuenta en Supabase (o instancia PostgreSQL local)

### Pasos

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/alvearj726-afk/FocusTasks-app-pc-hybrid.git
   cd FocusTasks-app-pc-hybrid
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno:**
   Copia el archivo de ejemplo y completa tus credenciales de Supabase:
   ```bash
   cp .env.example .env
   ```
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-anon-key-publica
   ```

4. **Configurar la base de datos:**
   Ejecuta el script SQL ubicado en `supabase_schema.sql` en el SQL Editor de tu panel de Supabase para inicializar las tablas, triggers y políticas RLS.

5. **Iniciar el servidor de desarrollo:**
   ```bash
   npm run dev
   ```

6. **Compilar para Android (Opcional):**
   ```bash
   npm run build
   npx cap sync android
   npx cap open android
   ```

---

## 👤 Autor

**Jorge Alvear**  
- Tecnólogo en Análisis y Desarrollo de Software  
- Estudiante de Ingeniería en Informática  
- GitHub: [@alvearj726-afk](https://github.com/alvearj726-afk)  
- Correo: [alvearj726@gmail.com](mailto:alvearj726@gmail.com)

---

## 📄 Licencia

Este proyecto está bajo la Licencia [MIT](LICENSE).
