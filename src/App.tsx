import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from './stores/useAppStore';
import { AppLayout } from './components/layout/AppLayout';
import { CalendarAlmanac } from './features/calendar/CalendarAlmanac';
import { KanbanBoard } from './features/tasks/KanbanBoard';
import { TaskModal } from './features/tasks/TaskModal';
import { NotebookView } from './features/notebook/NotebookView';
import { PomodoroTimer } from './features/focus/PomodoroTimer';
import { SubjectManager } from './features/subjects/SubjectManager';
import { AlarmModal } from './components/notifications/AlarmModal';
import { AuthModal } from './features/auth/AuthModal';
import { AuthScreen } from './features/auth/AuthScreen';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { supabase } from './lib/supabase';
import { authService } from './services/authService';
import { localReminderService, ReminderNotificationData } from './services/localReminderService';
import { formatDueDateReadable } from './services/emailReminderService';

/** Identificador estable de una alarma: cambia si se edita la hora, así la nueva hora vuelve a sonar. */
const alarmKey = (taskId: string, ruleId: string, scheduledAt: string) => `${taskId}:${ruleId}:${scheduledAt}`;

/** Solo se muestra en pantalla una alarma si su hora llegó hace menos de esto (evita avisos viejos al abrir la app). */
const ALARM_SHOW_WINDOW_MS = 10 * 60 * 1000;

export const App: React.FC = () => {
  const {
    userProfile,
    activeTab,
    tasks,
    subjects,
    triggerAlarm,
    stopAlarm,
    navigateToTask,
    setUserProfile,
    syncWithSupabase,
    editingTaskId,
    setEditingTaskId,
  } = useAppStore();

  const editingTask = editingTaskId ? tasks.find((t) => t.id === editingTaskId) : undefined;

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskModalInitialDate, setTaskModalInitialDate] = useState<string | undefined>(undefined);
  const triggeredAlarmsRef = useRef<Set<string>>(new Set());

  // Solicitar permiso de notificaciones y escuchar cuando el usuario toca la notificación en pantalla
  useEffect(() => {
    if (localReminderService.isAvailable()) {
      void localReminderService.requestPermission().catch(() => {});
    }

    if (!Capacitor.isNativePlatform()) return;

    let actionListener: { remove: () => Promise<void> } | null = null;
    let receivedListener: { remove: () => Promise<void> } | null = null;

    void LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const extra = event.notification?.extra as ReminderNotificationData | undefined;
      if (extra?.taskId) {
        navigateToTask(extra.taskId);
      } else if (extra?.taskTitle) {
        const dueText = extra.dueDate
          ? `Debe entregarse: ${formatDueDateReadable(extra.dueDate)}`
          : undefined;
        triggerAlarm(
          extra.taskTitle,
          extra.subjectName,
          extra.taskId,
          dueText,
          event.notification?.id,
          extra.professorName
        );
      }
    }).then((handle) => {
      actionListener = handle;
    });

    void LocalNotifications.addListener('localNotificationReceived', (notification) => {
      const extra = notification?.extra as ReminderNotificationData | undefined;
      if (!extra?.taskTitle) return;
      // Las notificaciones instantáneas (prueba/confirmación) no deben disparar la alarma sonora
      if (extra.notificationRuleId?.startsWith('instant-')) return;
      if (extra.notificationRuleId) {
        triggeredAlarmsRef.current.add(extra.notificationRuleId);
        // Recordar (en disco) que esta alarma ya sonó para no repetirla al reabrir la app
        const state = useAppStore.getState();
        const rule = state.tasks
          .find((t) => t.id === extra.taskId)
          ?.notifications.find((n) => n.id === extra.notificationRuleId);
        if (rule) state.markAlarmFired(alarmKey(extra.taskId, rule.id, rule.scheduledAt));
      }
      const dueText = extra.dueDate
        ? `Debe entregarse: ${formatDueDateReadable(extra.dueDate)}`
        : undefined;
      triggerAlarm(
        extra.taskTitle,
        extra.subjectName,
        extra.taskId,
        dueText,
        notification.id,
        extra.professorName
      );
    }).then((handle) => {
      receivedListener = handle;
    });

    return () => {
      if (actionListener) void actionListener.remove();
      if (receivedListener) void receivedListener.remove();
    };
  }, [navigateToTask, triggerAlarm]);

  // Restaurar y escuchar sesión activa de Supabase (RNF-SEC-03)
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        authService.getProfile(session.user.id).then((profile) => {
          if (profile) {
            setUserProfile(profile);
            syncWithSupabase(session.user.id);
          }
        });
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        authService.getProfile(session.user.id).then((profile) => {
          if (profile) {
            setUserProfile(profile);
            syncWithSupabase(session.user.id);
          }
        });
      } else {
        setUserProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [setUserProfile, syncWithSupabase]);

  // Sincronización en tiempo real multiplataforma (PC <-> Android)
  useEffect(() => {
    if (!userProfile?.id) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`realtime-sync-${userProfile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          if (document.visibilityState !== 'visible') return;
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            syncWithSupabase(userProfile.id);
          }, 2500);
        }
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [userProfile?.id, syncWithSupabase]);

  // Motor evaluador en vivo: chequea cada 10 segundos las notificaciones pendientes (Solo si hay sesión activa)
  useEffect(() => {
    if (!userProfile) {
      stopAlarm();
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const { hasAlarmFired, markAlarmFired } = useAppStore.getState();
      tasks.forEach((task) => {
        if (task.status === 'COMPLETED') return;
        task.notifications.forEach((notif) => {
          if (!notif.scheduledAt || triggeredAlarmsRef.current.has(notif.id)) return;
          const key = alarmKey(task.id, notif.id, notif.scheduledAt);
          if (hasAlarmFired(key)) return;
          const schedTime = new Date(notif.scheduledAt).getTime();
          if (Number.isNaN(schedTime) || schedTime > now) return;

          // Ya llegó la hora: marcarla como sonada (en memoria y en disco) pase lo que pase
          triggeredAlarmsRef.current.add(notif.id);
          markAlarmFired(key);

          // Si pasó hace mucho (p. ej. la app estaba cerrada), no molestar con un aviso viejo
          if (schedTime < now - ALARM_SHOW_WINDOW_MS) return;

          const subject = subjects.find((s) => s.id === task.subjectId);
          const dueText = `Debe entregarse: ${formatDueDateReadable(task.dueDate)}`;
          triggerAlarm(
            task.title,
            subject?.name,
            task.id,
            dueText,
            undefined,
            subject?.professorName
          );
        });
      });
    }, 10000);

    return () => clearInterval(interval);
  }, [userProfile, tasks, subjects, triggerAlarm, stopAlarm]);

  const handleOpenTaskModal = (initialDate?: string) => {
    setTaskModalInitialDate(initialDate);
    setIsTaskModalOpen(true);
  };

  // Protección de Acceso (Zero Trust & RNF-SEC-01):
  // Si no hay sesión activa, muestra la pantalla de inicio de sesión / registro
  if (!userProfile) {
    return <AuthScreen />;
  }

  return (
    <AppLayout onOpenNewTaskModal={() => handleOpenTaskModal()}>
      {activeTab === 'calendar' && (
        <CalendarAlmanac
          onOpenNewTaskModal={() => handleOpenTaskModal()}
          onOpenNewTaskModalWithDate={(dateStr) => handleOpenTaskModal(dateStr)}
        />
      )}
      {activeTab === 'kanban' && (
        <KanbanBoard onOpenNewTaskModal={() => handleOpenTaskModal()} />
      )}
      {activeTab === 'notebook' && <NotebookView />}
      {activeTab === 'pomodoro' && <PomodoroTimer />}
      {activeTab === 'subjects' && <SubjectManager />}

      {/* Modal Global para Crear Actividades */}
      <TaskModal
        isOpen={isTaskModalOpen}
        initialDueDate={taskModalInitialDate}
        onClose={() => {
          setIsTaskModalOpen(false);
          setTaskModalInitialDate(undefined);
        }}
      />

      {/* Modal para Editar una Actividad existente */}
      <TaskModal
        isOpen={!!editingTask}
        editingTask={editingTask}
        onClose={() => setEditingTaskId(null)}
      />

      {/* Alarma Sonora y Modal de Notificación Continua */}
      <AlarmModal />

      {/* Modal de Autenticación Segura y RBAC (Supabase) */}
      <AuthModal />
    </AppLayout>
  );
};

export default App;
