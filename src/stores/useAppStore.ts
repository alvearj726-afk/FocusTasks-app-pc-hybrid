import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { Task, Subject, Notebook, Note, NotificationRule, TaskStatus, TaskPriority, TaskType, UserProfile } from '../types';
import { alarmService } from '../services/alarmService';
import { syncService } from '../services/syncService';
import { localReminderService } from '../services/localReminderService';
import { generateUUID } from '../utils/uuid';

export interface ActiveAlarmInfo {
  taskId?: string;
  taskTitle: string;
  subjectName?: string;
  professorName?: string;
  message?: string;
  isRinging: boolean;
  notificationId?: number;
}

interface AppState {
  // Autenticación & Perfil (RBAC - RNF-SEC-01)
  userProfile: UserProfile | null;
  setUserProfile: (profile: UserProfile | null) => void;
  isAuthModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  syncWithSupabase: (userId: string) => Promise<void>;

  // Theme
  isDarkMode: boolean;
  toggleDarkMode: () => void;

  // Active View
  activeTab: 'kanban' | 'notebook' | 'pomodoro' | 'subjects' | 'calendar';
  setActiveTab: (tab: 'kanban' | 'notebook' | 'pomodoro' | 'subjects' | 'calendar') => void;

  // Active Alarm System (Notificación en pantalla)
  activeAlarm: ActiveAlarmInfo | null;
  triggerAlarm: (
    taskTitle: string,
    subjectName?: string,
    taskId?: string,
    message?: string,
    notificationId?: number,
    professorName?: string
  ) => void;
  stopAlarm: () => void;
  snoozeAlarm: () => void;

  // Alarmas que ya sonaron (persistido) para no repetirlas cada vez que se abre la app
  firedAlarmKeys: string[];
  hasAlarmFired: (key: string) => boolean;
  markAlarmFired: (key: string) => void;

  // Edición de actividades
  editingTaskId: string | null;
  setEditingTaskId: (taskId: string | null) => void;

  // Navegación directa a una actividad al tocar la notificación
  focusedTaskId: string | null;
  setFocusedTaskId: (taskId: string | null) => void;
  navigateToTask: (taskId: string) => void;

  // Subjects
  subjects: Subject[];
  addSubject: (subject: Omit<Subject, 'id'>) => void;
  updateSubject: (id: string, updates: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;

  // Tasks
  tasks: Task[];
  selectedSubjectFilter: string | null;
  setSelectedSubjectFilter: (subjectId: string | null) => void;
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'completedPomodoros' | 'kanbanOrder'>) => Promise<string>;
  updateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  updateTask: (task: Task) => void;
  deleteTask: (taskId: string) => void;
  incrementTaskPomodoro: (taskId: string) => void;

  // Notebooks & Notes
  notebooks: Notebook[];
  notes: Note[];
  activeNotebookId: string | null;
  activeNoteId: string | null;
  setActiveNotebookId: (id: string | null) => void;
  setActiveNoteId: (id: string | null) => void;
  addNotebook: (notebook: Omit<Notebook, 'id' | 'createdAt'>) => string;
  updateNotebook: (id: string, updates: Partial<Notebook>) => void;
  deleteNotebook: (id: string) => void;
  addNote: (note: Omit<Note, 'id' | 'updatedAt'>) => string;
  updateNote: (id: string, updates: Partial<Note>) => Promise<boolean>;
  deleteNote: (id: string) => void;

  // Pomodoro Timer State
  totalFocusMinutesToday: number;
  addFocusMinutes: (minutes: number) => void;
  pomodoro: {
    mode: 'work' | 'shortBreak' | 'longBreak';
    durationMinutes: number;
    timeLeft: number;
    isRunning: boolean;
    sessionsCompleted: number;
    activeTaskId: string | null;
  };
  setPomodoroState: (updates: Partial<AppState['pomodoro']>) => void;
  resetPomodoro: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Autenticación & Perfil (RBAC - RNF-SEC-01)
      userProfile: null,
      setUserProfile: (profile) => {
        const previousProfile = get().userProfile;
        if (!profile || (previousProfile && previousProfile.id !== profile.id)) {
          alarmService.stopAlarm();
          void localReminderService.cancelAll().catch((error: unknown) => {
            console.error('No se pudieron cancelar los recordatorios locales:', error);
          });
        }
        if (!profile) {
          set({
            userProfile: null,
            activeAlarm: null,
            subjects: [],
            tasks: [],
            notebooks: [],
            notes: [],
            activeNotebookId: null,
            activeNoteId: null,
          });
        } else {
          set({
            userProfile: profile,
            ...(previousProfile?.id !== profile.id
              ? {
                  subjects: [],
                  tasks: [],
                  notebooks: [],
                  notes: [],
                  activeNotebookId: null,
                  activeNoteId: null,
                }
              : {}),
          });
        }
      },
      isAuthModalOpen: false,
      setAuthModalOpen: (open) => set({ isAuthModalOpen: open }),

      syncWithSupabase: async (userId: string) => {
        try {
          const [fetchedSubjects, fetchedTasks, fetchedNotebooks, fetchedNotes] = await Promise.all([
            syncService.fetchSubjects(userId),
            syncService.fetchTasks(userId),
            syncService.fetchNotebooks(userId),
            syncService.fetchNotes(userId),
          ]);

          const currentTasks = get().tasks;
          const mergedTasks = fetchedTasks.map((t) => {
            const existing = currentTasks.find((ct) => ct.id === t.id);
            return t.notifications.length === 0 && existing && existing.notifications.length > 0
              ? { ...t, notifications: existing.notifications }
              : t;
          });

          // Conservar el cuaderno y apunte que el usuario tenía abiertos para que una rotación o recarga no lo saque de su hoja
          const currentActiveNotebookId = get().activeNotebookId;
          const currentActiveNoteId = get().activeNoteId;
          const validNotebookId =
            currentActiveNotebookId && fetchedNotebooks.some((nb) => nb.id === currentActiveNotebookId)
              ? currentActiveNotebookId
              : fetchedNotebooks.length > 0
                ? fetchedNotebooks[0].id
                : null;
          const validNoteId =
            currentActiveNoteId && fetchedNotes.some((n) => n.id === currentActiveNoteId)
              ? currentActiveNoteId
              : fetchedNotes.find((n) => n.notebookId === validNotebookId)?.id ??
                (fetchedNotes.length > 0 ? fetchedNotes[0].id : null);

          set({
            subjects: fetchedSubjects,
            tasks: mergedTasks,
            notebooks: fetchedNotebooks,
            notes: fetchedNotes,
            activeNotebookId: validNotebookId,
            activeNoteId: validNoteId,
          });

          // Si estamos en Android, asegurar que las alarmas futuras que aún no estén en Android queden programadas sin cancelar las ya activas
          if (localReminderService.isAvailable()) {
            void localReminderService.syncMissingTaskReminders(userId, mergedTasks, fetchedSubjects);
          }
        } catch (err) {
          console.warn('Error al sincronizar con Supabase:', err);
        }
      },

      isDarkMode: false,
      toggleDarkMode: () => set((state) => ({ isDarkMode: !state.isDarkMode })),

      activeTab: 'calendar',
      setActiveTab: (tab) => set({ activeTab: tab }),

      // Sistema de Recordatorio Simple (sin alarma sonora continua)
      activeAlarm: null,
      triggerAlarm: (taskTitle, subjectName, taskId, message, notificationId, professorName) => {
        set({
          activeAlarm: {
            taskId,
            notificationId,
            taskTitle,
            subjectName,
            professorName,
            message: message || 'Recuerda entregar esta actividad programada.',
            isRinging: true,
          },
        });
      },
      stopAlarm: () => {
        const notificationId = get().activeAlarm?.notificationId;
        try {
          alarmService.stopAlarm();
        } catch {
          // ignore
        }
        set({ activeAlarm: null });
        if (notificationId !== undefined) {
          void localReminderService.dismissNotification(notificationId).catch(() => {});
        }
      },
      focusedTaskId: null,
      setFocusedTaskId: (taskId) => set({ focusedTaskId: taskId }),

      firedAlarmKeys: [],
      hasAlarmFired: (key) => get().firedAlarmKeys.includes(key),
      markAlarmFired: (key) => {
        const current = get().firedAlarmKeys;
        if (current.includes(key)) return;
        // Conservar solo las 300 más recientes
        set({ firedAlarmKeys: [...current, key].slice(-300) });
      },

      editingTaskId: null,
      setEditingTaskId: (taskId) => set({ editingTaskId: taskId }),
      navigateToTask: (taskId) => {
        const notificationId = get().activeAlarm?.notificationId;
        set({
          selectedSubjectFilter: null,
          activeTab: 'kanban',
          focusedTaskId: taskId,
          activeAlarm: null,
        });
        if (notificationId !== undefined) {
          void localReminderService.dismissNotification(notificationId).catch(() => {});
        }
      },
      snoozeAlarm: () => {
        const current = get().activeAlarm;
        const user = get().userProfile;
        alarmService.stopAlarm();
        set({ activeAlarm: null });
        if (current?.notificationId !== undefined) {
          void localReminderService.dismissNotification(current.notificationId).catch((error: unknown) => {
            console.error('No se pudo descartar la notificación pospuesta:', error);
          });
        }
        void localReminderService.dismissAllDelivered().catch((error: unknown) => {
          console.error('No se pudieron limpiar las notificaciones activas:', error);
        });

        if (current && user && localReminderService.isAvailable()) {
          const rule: NotificationRule = {
            id: `snooze-${Date.now()}`,
            offsetValue: 5,
            offsetUnit: 'MINUTES',
            channel: 'IN_APP',
            scheduledAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          };
          void localReminderService.scheduleTaskReminder(
            user.id,
            current.taskId || `alarm-${rule.id}`,
            current.taskTitle,
            current.subjectName,
            rule,
            '⏰ Alarma pospuesta (5 minutos transcurridos)'
          ).catch((error: unknown) => {
            console.error('No se pudo programar la alarma pospuesta:', error);
          });
        } else if (current) {
          setTimeout(() => {
            if (get().userProfile) {
              get().triggerAlarm(
                current.taskTitle,
                current.subjectName,
                current.taskId,
                '⏰ Alarma pospuesta (5 minutos transcurridos)'
              );
            }
          }, 5 * 60 * 1000);
        }
      },

      subjects: [],
      addSubject: (newSub) => {
        const id = generateUUID();
        const subject: Subject = { ...newSub, id };
        set((state) => ({
          subjects: [...state.subjects, subject],
        }));
        const user = get().userProfile;
        if (user) void syncService.insertSubject(user.id, subject);
      },
      updateSubject: (id, updates) => {
        set((state) => ({
          subjects: state.subjects.map((s) => (s.id === id ? { ...s, ...updates } : s)),
        }));
        const user = get().userProfile;
        if (user) void syncService.updateSubject(id, updates);
      },
      deleteSubject: (id) => {
        set((state) => ({
          subjects: state.subjects.filter((s) => s.id !== id),
          tasks: state.tasks.filter((t) => t.subjectId !== id),
        }));
        const user = get().userProfile;
        if (user) void syncService.deleteSubject(id);
      },

      tasks: [],
      selectedSubjectFilter: null,
      setSelectedSubjectFilter: (subjectId) => set({ selectedSubjectFilter: subjectId }),
      addTask: async (newTask) => {
        const id = generateUUID();
        const fullTask: Task = {
          ...newTask,
          id,
          createdAt: new Date().toISOString(),
          completedPomodoros: 0,
          kanbanOrder: get().tasks.length,
        };
        set((state) => ({
          tasks: [...state.tasks, fullTask],
        }));
        const user = get().userProfile;
        if (user) {
          void syncService.insertTask(user.id, fullTask);
        }
        return id;
      },
      updateTaskStatus: (taskId, newStatus) => {
        if (newStatus === 'COMPLETED') {
          const user = get().userProfile;
          if (user) {
            void localReminderService.cancelTaskReminders(user.id, taskId).catch((error: unknown) => {
              console.error('No se pudieron cancelar los recordatorios de la tarea:', error);
            });
          }
          if (get().activeAlarm?.taskId === taskId) get().stopAlarm();
        }
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)),
        }));
        const user = get().userProfile;
        if (user) void syncService.updateTaskStatus(taskId, newStatus);
      },
      updateTask: (updatedTask) => {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
        }));
        const user = get().userProfile;
        if (user) void syncService.updateTask(updatedTask);
      },
      deleteTask: (taskId) => {
        const user = get().userProfile;
        if (user) {
          void localReminderService.cancelTaskReminders(user.id, taskId).catch((error: unknown) => {
            console.error('No se pudieron cancelar los recordatorios de la tarea:', error);
          });
        }
        if (get().activeAlarm?.taskId === taskId) get().stopAlarm();
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== taskId),
        }));
        if (user) void syncService.deleteTask(taskId);
      },
      incrementTaskPomodoro: (taskId) =>
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === taskId ? { ...t, completedPomodoros: t.completedPomodoros + 1 } : t
          ),
        })),

      notebooks: [],
      notes: [],
      activeNotebookId: null,
      activeNoteId: null,
      setActiveNotebookId: (id) => {
        const state = get();
        const firstNoteOfNewNotebook = state.notes.find((n) => n.notebookId === id) || null;
        set({ activeNotebookId: id, activeNoteId: firstNoteOfNewNotebook?.id ?? null });
      },
      setActiveNoteId: (id) => set({ activeNoteId: id }),
      addNotebook: (newNb) => {
        const id = generateUUID();
        const notebook: Notebook = { ...newNb, id, createdAt: new Date().toISOString() };
        set((state) => ({
          notebooks: [...state.notebooks, notebook],
          activeNotebookId: id,
        }));
        const user = get().userProfile;
        if (user) void syncService.insertNotebook(user.id, notebook);
        return id;
      },
      updateNotebook: (id, updates) => {
        set((state) => ({
          notebooks: state.notebooks.map((nb) => (nb.id === id ? { ...nb, ...updates } : nb)),
        }));
        const user = get().userProfile;
        if (user) void syncService.updateNotebook(id, updates);
      },
      deleteNotebook: (id) => {
        set((state) => {
          const remainingNotebooks = state.notebooks.filter((nb) => nb.id !== id);
          const remainingNotes = state.notes.filter((n) => n.notebookId !== id);
          const newActiveNotebookId =
            state.activeNotebookId === id
              ? (remainingNotebooks[0]?.id ?? null)
              : state.activeNotebookId;
          const newActiveNoteId = remainingNotes.find(
            (n) => n.notebookId === newActiveNotebookId
          )?.id ?? null;
          return {
            notebooks: remainingNotebooks,
            notes: remainingNotes,
            activeNotebookId: newActiveNotebookId,
            activeNoteId: newActiveNoteId,
          };
        });
        const user = get().userProfile;
        if (user) void syncService.deleteNotebook(id);
      },
      addNote: (newNote) => {
        const id = generateUUID();
        const note: Note = { ...newNote, id, updatedAt: new Date().toISOString() };
        set((state) => ({
          notes: [...state.notes, note],
          activeNoteId: id,
        }));
        const user = get().userProfile;
        if (user) void syncService.insertNote(user.id, note);
        return id;
      },
      updateNote: async (id, updates) => {
        set((state) => ({
          notes: state.notes.map((n) =>
            n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n
          ),
        }));
        const user = get().userProfile;
        if (user) {
          return await syncService.updateNote(id, updates);
        }
        return true;
      },
      deleteNote: (id) => {
        set((state) => ({
          notes: state.notes.filter((n) => n.id !== id),
        }));
        const user = get().userProfile;
        if (user) void syncService.deleteNote(id);
      },

      totalFocusMinutesToday: 0,
      addFocusMinutes: (minutes) =>
        set((state) => ({
          totalFocusMinutesToday: (state.totalFocusMinutesToday || 0) + minutes,
        })),

      pomodoro: {
        mode: 'work',
        durationMinutes: 25,
        timeLeft: 25 * 60,
        isRunning: false,
        sessionsCompleted: 0,
        activeTaskId: null,
      },
      setPomodoroState: (updates) =>
        set((state) => ({
          pomodoro: { ...state.pomodoro, ...updates },
        })),
      resetPomodoro: () =>
        set((state) => ({
          pomodoro: {
            ...state.pomodoro,
            mode: 'work',
            timeLeft: (state.pomodoro.durationMinutes || 25) * 60,
            isRunning: false,
          },
        })),
    }),
    {
      name: 'focustasks-storage',
      // No guardar en disco la alarma activa ni el editor abierto: evita que reaparezcan al reabrir la app
      partialize: (state) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { activeAlarm, editingTaskId, ...rest } = state;
        return rest;
      },
      storage: createJSONStorage((): StateStorage => ({
        getItem: (name: string) => {
          try {
            return localStorage.getItem(name);
          } catch {
            return null;
          }
        },
        setItem: (name: string, value: string) => {
          try {
            localStorage.setItem(name, value);
          } catch (err) {
            // Si localStorage supera los 5MB por fotos en apuntes, guardar versión ligera local
            // (el contenido completo ya queda en memoria y sincronizado en Supabase PostgreSQL)
            try {
              const parsed = JSON.parse(value);
              if (parsed?.state?.notes && Array.isArray(parsed.state.notes)) {
                parsed.state.notes = parsed.state.notes.map((n: Note) => ({
                  ...n,
                  contentHtml: (n.contentHtml || '').replace(
                    /src="data:image\/[^"]+"/g,
                    'data-cloud-image="true"'
                  ),
                }));
              }
              localStorage.setItem(name, JSON.stringify(parsed));
            } catch {
              console.warn('Cuota de localStorage alcanzada; sincronización activa en Supabase.', err);
            }
          }
        },
        removeItem: (name: string) => {
          try {
            localStorage.removeItem(name);
          } catch {
            // Ignore
          }
        },
      })),
    }
  )
);
