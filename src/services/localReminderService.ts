import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { NotificationRule, Subject, Task } from '../types';
import { formatDueDateReadable } from './emailReminderService';

const REMINDER_CHANNEL_ID = 'focus-tasks-alarms-v5';
const LATE_REMINDER_GRACE_MS = 60 * 1000;

export interface ReminderNotificationData {
  userId: string;
  taskId: string;
  taskTitle: string;
  subjectName?: string;
  professorName?: string;
  dueDate?: string;
  notificationRuleId: string;
  message?: string;
}

const isReminderNotificationData = (value: unknown): value is ReminderNotificationData => {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.userId === 'string' &&
    typeof data.taskId === 'string' &&
    typeof data.taskTitle === 'string' &&
    typeof data.notificationRuleId === 'string'
  );
};

const toNativeId = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash & 0x7fffffff) || 1;
};

/**
 * V.2.0.10: Notificación simple en pantalla y en el celular.
 * Incluye Actividad, Materia, Nombre del Profesor y Fecha de Entrega,
 * y al tocarla lleva directamente a la actividad.
 */
class LocalReminderService {
  private scheduledIds = new Set<number>();

  public isAvailable(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications');
  }

  public readNotificationData(notification: LocalNotificationSchema): ReminderNotificationData | null {
    return isReminderNotificationData(notification.extra) ? notification.extra : null;
  }

  public async requestPermission(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    if (!Capacitor.isPluginAvailable('LocalNotifications')) return;

    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') {
      throw new Error('Permite las notificaciones de FocusTasks en Android para recibir recordatorios.');
    }

    await LocalNotifications.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: '📌 Recordatorios FocusTasks',
      description: 'Notificaciones de entregas y actividades académicas',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#008779',
    });
  }

  private buildNotificationTexts(
    taskTitle: string,
    subjectName: string | undefined,
    professorName: string | undefined,
    dueFormatted: string
  ) {
    const cleanProf = professorName?.trim();
    const subjectLine = subjectName
      ? cleanProf
        ? `${subjectName} • Prof. ${cleanProf}`
        : subjectName
      : cleanProf
        ? `Prof. ${cleanProf}`
        : 'Actividad académica';

    const title = `📌 ${taskTitle}`;
    const body = `📚 ${subjectLine} | 📅 Entrega: ${dueFormatted}`;
    const largeBody = [
      `📌 Actividad: ${taskTitle}`,
      `📚 Materia: ${subjectName || 'General'}`,
      `👨‍🏫 Profesor(a): ${cleanProf || 'No especificado'}`,
      `📅 Entrega: ${dueFormatted}`,
      `👉 Toca para abrir la actividad`,
    ].join('\n');

    return { title, body, largeBody, summaryText: subjectLine };
  }

  public async scheduleTaskReminder(
    userId: string,
    taskId: string,
    taskTitle: string,
    subjectName: string | undefined,
    rule: NotificationRule,
    dueDateIso?: string,
    professorName?: string
  ): Promise<number | null> {
    if (!this.isAvailable()) return null;

    const at = new Date(rule.scheduledAt);
    if (Number.isNaN(at.getTime())) {
      throw new Error('La fecha del recordatorio no es válida.');
    }
    if (at.getTime() < Date.now() - LATE_REMINDER_GRACE_MS) {
      throw new Error('La hora calculada para el recordatorio ya pasó. Selecciona una hora futura.');
    }

    await this.requestPermission();
    const id = toNativeId(`${userId}:${taskId}:${rule.id}`);
    const now = Date.now();
    const scheduledAt = at.getTime() <= now + 5000 ? new Date(now + 10000) : at;

    const dueFormatted = dueDateIso ? formatDueDateReadable(dueDateIso) : formatDueDateReadable(rule.scheduledAt);
    const { title, body, largeBody, summaryText } = this.buildNotificationTexts(
      taskTitle,
      subjectName,
      professorName,
      dueFormatted
    );

    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          largeBody,
          summaryText,
          schedule: { at: scheduledAt, allowWhileIdle: true },
          channelId: REMINDER_CHANNEL_ID,
          foreground: true,
          isExactNotification: true,
          extra: {
            userId,
            taskId,
            taskTitle,
            subjectName,
            professorName,
            dueDate: dueDateIso,
            notificationRuleId: rule.id,
            message: `Debe entregarse el ${dueFormatted}`,
          } satisfies ReminderNotificationData,
        },
      ],
    });

    this.scheduledIds.add(id);
    return id;
  }

  /** Envía una notificación simple inmediata en el celular / navegador y permite tocarla para ir a la actividad. */
  public async sendInstantNotification(
    taskTitle: string,
    subjectName: string | undefined,
    dueDateIso: string,
    professorName?: string,
    taskId?: string,
    userId?: string
  ): Promise<void> {
    const dueFormatted = formatDueDateReadable(dueDateIso);
    const { title, body, largeBody, summaryText } = this.buildNotificationTexts(
      taskTitle,
      subjectName,
      professorName,
      dueFormatted
    );

    if (!this.isAvailable()) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission !== 'granted') {
          await Notification.requestPermission();
        }
        if (Notification.permission === 'granted') {
          new Notification(title, { body: largeBody });
        }
      }
      return;
    }

    await this.requestPermission();
    const id = (Date.now() & 0x3fffffff) || 1;
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          largeBody,
          summaryText,
          schedule: { at: new Date(Date.now() + 1200), allowWhileIdle: true },
          channelId: REMINDER_CHANNEL_ID,
          foreground: true,
          isExactNotification: true,
          extra: {
            userId: userId || '',
            taskId: taskId || '',
            taskTitle,
            subjectName,
            professorName,
            dueDate: dueDateIso,
            notificationRuleId: `instant-${id}`,
            message: `Debe entregarse el ${dueFormatted}`,
          } satisfies ReminderNotificationData,
        },
      ],
    });
  }

  public async syncMissingTaskReminders(
    userId: string,
    tasks: Task[],
    subjects: Subject[]
  ): Promise<void> {
    if (!this.isAvailable()) return;
    try {
      const pending = await LocalNotifications.getPending();
      const pendingIds = new Set<number>(pending.notifications.map((n) => n.id));
      const now = Date.now();

      for (const task of tasks) {
        if (task.status === 'COMPLETED') continue;
        const subject = subjects.find((s) => s.id === task.subjectId);
        for (const notif of task.notifications) {
          const id = toNativeId(`${userId}:${task.id}:${notif.id}`);
          if (this.scheduledIds.has(id) || pendingIds.has(id)) {
            this.scheduledIds.add(id);
            continue;
          }
          const schedMs = new Date(notif.scheduledAt).getTime();
          if (!Number.isNaN(schedMs) && schedMs > now + 5000) {
            try {
              await this.scheduleTaskReminder(
                userId,
                task.id,
                task.title,
                subject?.name,
                notif,
                task.dueDate,
                subject?.professorName
              );
            } catch (err) {
              console.warn('No se pudo sincronizar recordatorio en Android:', err);
            }
          }
        }
      }
    } catch (err) {
      console.warn('No se pudieron verificar los recordatorios pendientes:', err);
    }
  }

  public async cancelTaskReminders(userId: string, taskId: string): Promise<void> {
    if (!this.isAvailable()) return;
    try {
      const [scheduled, delivered] = await Promise.all([
        LocalNotifications.getAll({ state: 'SCHEDULED' }),
        LocalNotifications.getAll({ state: 'TRIGGERED' }),
      ]);
      const matches = (notification: LocalNotificationSchema) => {
        const data = this.readNotificationData(notification);
        return data?.userId === userId && data.taskId === taskId;
      };

      const scheduledIds = scheduled.notifications.filter(matches).map(({ id }) => {
        this.scheduledIds.delete(id);
        return { id };
      });
      const deliveredIds = delivered.notifications.filter(matches).map(({ id }) => {
        this.scheduledIds.delete(id);
        return id;
      });
      if (scheduledIds.length > 0) {
        await LocalNotifications.cancel({ notifications: scheduledIds });
      }
      if (deliveredIds.length > 0) {
        await LocalNotifications.removeDeliveredNotificationsById({ ids: deliveredIds });
      }
    } catch (err) {
      console.warn('Error al cancelar notificaciones de la tarea:', err);
    }
  }

  public async dismissNotification(id: number): Promise<void> {
    if (!this.isAvailable()) return;
    this.scheduledIds.delete(id);
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [id] });
  }

  public async dismissAllDelivered(): Promise<void> {
    if (!this.isAvailable()) return;
    await LocalNotifications.removeAllDeliveredNotifications();
  }

  public async cancelAll(): Promise<void> {
    if (!this.isAvailable()) return;
    this.scheduledIds.clear();
    await LocalNotifications.cancelAll();
    await LocalNotifications.removeAllDeliveredNotifications();
  }
}

export const localReminderService = new LocalReminderService();
