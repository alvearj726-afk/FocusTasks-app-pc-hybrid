# FocusTasks - Guía de Arquitectura Híbrida (PC & Android Studio)

Esta guía detalla la estrategia de desarrollo para construir primero sobre **React** y garantizar una transición 100% fluida a **Android Studio** al final del proyecto, sin reescribir código.

---

## 1. Filosofía de Desarrollo: "React First, Android Native Bridge at the End"

Para optimizar los tiempos del equipo ágil:
1. **Fase 1 (Actual):** Desarrollamos y validamos la aplicación completa en **React + Vite + Tailwind CSS**.
   - Se diseña con mentalidad **Mobile-First**: la interfaz cuenta con navegación adaptable (Sidebar colapsable en PC y Bottom Bar táctil en pantallas móviles).
   - Se implementan los márgenes de seguridad para Android (`viewport-fit=cover` y `env(safe-area-inset-bottom)`).
2. **Fase Final (Android Studio):** Con un solo comando (`npx cap add android`), el proyecto genera una carpeta nativa de Android Studio con Gradle, `AndroidManifest.xml` y la `MainActivity.java/kt`.

---

## 2. Comandos Clave del Ciclo de Vida

### En Desarrollo Diario (PC):
```bash
# Iniciar servidor de desarrollo en navegador local
npm run dev
```

### Para Compilar y Abrir en Android Studio (Fase Final):
```bash
# 1. Compilar los assets optimizados de React
npm run build

# 2. Agregar la plataforma Android (se ejecuta solo la primera vez)
npx cap add android

# 3. Sincronizar cambios de React con la carpeta nativa de Android
npm run cap:sync

# 4. Abrir automáticamente en tu Android Studio instalado
npm run cap:open
```

---

## 3. Preparación de Capacidades Nativas para Android

El archivo [capacitor.config.json](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/capacitor.config.json) ya está configurado con el identificador del paquete:
- **Package ID:** `com.focustasks.app`
- **Nombre:** FocusTasks
- **Directorio Web:** `dist`

### Recordatorios locales en Android

Los recordatorios se programan en el dispositivo con `@capacitor/local-notifications`. Android los conserva aunque FocusTasks quede en segundo plano o se cierre; la app solicita permiso para notificaciones y alarmas exactas. El canal usa prioridad alta y sonido/vibración del sistema, cuyo volumen se controla desde Android.

Al recibir el recordatorio, Android muestra una notificación sonora. Al tocarla se abre FocusTasks y la alarma de la app suena en bucle hasta detenerla o posponerla. Si el usuario cierra sesión en ese dispositivo, se cancelan los recordatorios locales. Una sesión cerrada desde otro dispositivo o expirada mientras el teléfono está desconectado no puede verificarse antes de que Android muestre una alarma local.

Las notificaciones locales requieren que el plugin esté incluido en la APK: después de cambiar dependencias nativas hay que compilar e instalar una APK nueva. Subir solo `dist` a Vercel actualiza la web, pero no instala plugins ni permisos nuevos en una APK existente. En navegador de escritorio, el sonido en bucle solo funciona mientras la app está abierta.

---

## 4. Estructura de Componentes en React

| Módulo | Componente | Descripción |
|---|---|---|
| **Kanban** | [KanbanBoard.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/features/tasks/KanbanBoard.tsx) | Tablero interactivo con filtro por asignaturas y confetti al completar. |
| **Cuadernos** | [NotebookView.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/features/notebook/NotebookView.tsx) | Organizador de cuadernos y apuntes. |
| **Editor** | [NotebookEditor.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/components/notebook/NotebookEditor.tsx) | Resaltado con paleta de colores, formato y exportación a `.md` / PDF. |
| **Enfoque** | [PomodoroTimer.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/features/focus/PomodoroTimer.tsx) | Temporizador 25m/5m/15m con vinculación a tareas académicas. |
| **Asignaturas** | [SubjectManager.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/features/subjects/SubjectManager.tsx) | Gestión de materias, docentes y asignación de colores. |
| **Modal Tareas** | [TaskModal.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/features/tasks/TaskModal.tsx) | Creación de tareas con selector de anticipación personalizable. |
| **Layout Híbrido** | [AppLayout.tsx](file:///c:/Users/alvea/OneDrive/Escritorio/FocusTaks/src/components/layout/AppLayout.tsx) | Sidebar para PC + Barra inferior para Android. |
