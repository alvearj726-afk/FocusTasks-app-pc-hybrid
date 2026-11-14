export interface EmailReminderPayload {
  toEmail: string;
  userName?: string;
  taskTitle: string;
  subjectName?: string;
  dueDateIso: string;
  priority?: string;
  description?: string;
  scheduledAtIso?: string;
}

const SENT_EMAILS_STORAGE_KEY = 'ft-sent-email-reminders-v209';

export const formatDueDateReadable = (dueDateIso: string): string => {
  const date = new Date(dueDateIso);
  if (Number.isNaN(date.getTime())) return dueDateIso;
  return date.toLocaleString('es-CO', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const priorityToSpanish = (priority?: string): string => {
  switch (priority) {
    case 'URGENT':
      return 'Urgente 🔴';
    case 'HIGH':
      return 'Alta 🟠';
    case 'MEDIUM':
      return 'Media 🟡';
    case 'LOW':
      return 'Baja 🟢';
    default:
      return 'Normal';
  }
};

class EmailReminderService {
  private getSentSet(): Set<string> {
    try {
      const raw = localStorage.getItem(SENT_EMAILS_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
      return new Set();
    }
  }

  public hasBeenSent(key: string): boolean {
    return this.getSentSet().has(key);
  }

  public markAsSent(key: string): void {
    try {
      const set = this.getSentSet();
      set.add(key);
      localStorage.setItem(SENT_EMAILS_STORAGE_KEY, JSON.stringify(Array.from(set).slice(-200)));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  /**
   * Envía un recordatorio por correo electrónico al correo registrado del usuario
   * indicando claramente la actividad, asignatura y fecha/hora límite de entrega.
   */
  public async sendTaskReminderEmail(payload: EmailReminderPayload): Promise<{ ok: boolean; message: string }> {
    const email = payload.toEmail?.trim();
    if (!email || !email.includes('@')) {
      return { ok: false, message: 'No hay un correo electrónico válido registrado en tu perfil.' };
    }

    const formattedDue = formatDueDateReadable(payload.dueDateIso);
    const subjectLine = `📌 Recordatorio FocusTasks: ${payload.taskTitle} (Entrega: ${formattedDue})`;

    try {
      const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(email)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: subjectLine,
          _template: 'table',
          _captcha: 'false',
          Estudiante: payload.userName || email,
          Actividad: payload.taskTitle,
          Asignatura: payload.subjectName || 'General',
          'Fecha y Hora de Entrega': formattedDue,
          Prioridad: priorityToSpanish(payload.priority),
          Detalles: payload.description?.trim() || 'Recuerda completar y entregar esta actividad a tiempo en FocusTasks.',
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { success?: string | boolean; message?: string };
      if (response.ok && (data.success === 'true' || data.success === true)) {
        return {
          ok: true,
          message: `Recordatorio enviado a ${email}.`,
        };
      }

      if (data.message && data.message.toLowerCase().includes('activate')) {
        return {
          ok: true,
          message: `Revisa tu bandeja de entrada (${email}) y confirma por única vez el correo de activación para recibir los recordatorios.`,
        };
      }

      return {
        ok: response.ok,
        message: data.message || `Solicitud de correo enviada a ${email}.`,
      };
    } catch (error) {
      console.warn('Error enviando recordatorio por correo:', error);
      return {
        ok: false,
        message: 'No se pudo conectar al servidor de correo. Verifica tu conexión a internet.',
      };
    }
  }
}

export const emailReminderService = new EmailReminderService();

