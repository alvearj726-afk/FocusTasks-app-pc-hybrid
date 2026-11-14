/**
 * FocusTasks - Notification & Smart Reminder Engine
 * Arquitectura de Evaluación de Fechas y Disparo de Alertas Personalizadas
 */

import cron from 'node-cron';
import nodemailer from 'nodemailer';
import { Pool } from 'pg';

// Tipos de datos del motor
export type TimeUnit = 'MINUTES' | 'HOURS' | 'DAYS';

export interface NotificationRuleInput {
  taskId: string;
  userId: string;
  channel: 'EMAIL' | 'PUSH' | 'IN_APP';
  offsetValue: number;
  offsetUnit: TimeUnit;
  taskDueDate: Date;
}

export interface PendingAlert {
  ruleId: string;
  taskId: string;
  taskTitle: string;
  taskDueDate: Date;
  taskPriority: string;
  subjectName: string;
  userId: string;
  userEmail: string;
  userName: string;
  channel: string;
  offsetValue: number;
  offsetUnit: string;
}

export class NotificationEngine {
  private dbPool: Pool;
  private mailTransporter: nodemailer.Transporter;

  constructor(dbPool: Pool) {
    this.dbPool = dbPool;

    // Configuración del transporte de correo (SMTP / SendGrid / Amazon SES)
    this.mailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.mailtrap.io',
      port: Number(process.env.SMTP_PORT) || 2525,
      auth: {
        user: process.env.SMTP_USER || 'focustasks-mailer',
        pass: process.env.SMTP_PASS || 'secret-token',
      },
    });
  }

  /**
   * 1. Cálculo Matemático de Anticipación Personalizable
   * Convierte cualquier regla (ej. 2 días antes, 3 horas antes) a un timestamp exacto en UTC.
   */
  public static calculateScheduledTime(dueDate: Date, offsetValue: number, offsetUnit: TimeUnit): Date {
    const dueTimeMs = new Date(dueDate).getTime();
    let offsetMs = 0;

    switch (offsetUnit) {
      case 'MINUTES':
        offsetMs = offsetValue * 60 * 1000;
        break;
      case 'HOURS':
        offsetMs = offsetValue * 60 * 60 * 1000;
        break;
      case 'DAYS':
        offsetMs = offsetValue * 24 * 60 * 60 * 1000;
        break;
      default:
        throw new Error(`Unidad de tiempo no soportada: ${offsetUnit}`);
    }

    const scheduledTimestamp = dueTimeMs - offsetMs;
    return new Date(scheduledTimestamp);
  }

  /**
   * 2. Registrar o Actualizar Reglas de Notificación para una Tarea
   */
  public async scheduleTaskReminder(rule: NotificationRuleInput): Promise<string> {
    const scheduledAt = NotificationEngine.calculateScheduledTime(
      rule.taskDueDate,
      rule.offsetValue,
      rule.offsetUnit
    );

    const query = `
      INSERT INTO notification_rules (
        task_id, user_id, channel, offset_value, offset_unit, scheduled_at, is_sent
      ) VALUES ($1, $2, $3, $4, $5, $6, FALSE)
      RETURNING id;
    `;

    const values = [
      rule.taskId,
      rule.userId,
      rule.channel,
      rule.offsetValue,
      rule.offsetUnit,
      scheduledAt.toISOString(),
    ];

    const result = await this.dbPool.query(query, values);
    return result.rows[0].id;
  }

  /**
   * 3. Motor Evaluador de Disparo (Ejecutado periódicamente, ej. cada minuto)
   * Utiliza 'FOR UPDATE SKIP LOCKED' para garantizar alta disponibilidad y evitar
   * que múltiples réplicas del Backend envíen recordatorios duplicados.
   */
  public async processPendingRemindersBatch(): Promise<number> {
    const client = await this.dbPool.connect();
    let processedCount = 0;

    try {
      await client.query('BEGIN');

      // Seleccionar y bloquear alertas pendientes cuya fecha programada ya llegó
      const fetchQuery = `
        SELECT 
          r.id AS "ruleId",
          r.channel,
          r.offset_value AS "offsetValue",
          r.offset_unit AS "offsetUnit",
          t.id AS "taskId",
          t.title AS "taskTitle",
          t.due_date AS "taskDueDate",
          t.priority AS "taskPriority",
          coalesce(s.name, 'Actividad General') AS "subjectName",
          u.id AS "userId",
          u.email AS "userEmail",
          u.full_name AS "userName"
        FROM notification_rules r
        INNER JOIN tasks t ON r.task_id = t.id
        INNER JOIN users u ON r.user_id = u.id
        LEFT JOIN subjects s ON t.subject_id = s.id
        WHERE r.is_sent = FALSE
          AND r.scheduled_at <= NOW()
          AND t.status != 'COMPLETED'
        ORDER BY r.scheduled_at ASC
        LIMIT 50
        FOR UPDATE OF r SKIP LOCKED;
      `;

      const result = await client.query<PendingAlert>(fetchQuery);
      const pendingAlerts = result.rows;

      for (const alert of pendingAlerts) {
        try {
          if (alert.channel === 'EMAIL') {
            await this.sendEmailNotification(alert);
          } else if (alert.channel === 'PUSH') {
            await this.sendPushNotification(alert);
          }

          // Marcar como enviada
          await client.query(
            `UPDATE notification_rules 
             SET is_sent = TRUE, sent_at = NOW() 
             WHERE id = $1`,
            [alert.ruleId]
          );

          // Registrar en log de auditoría
          await client.query(
            `INSERT INTO notification_logs (
              notification_rule_id, user_id, task_id, channel, status, payload
            ) VALUES ($1, $2, $3, $4, 'SENT', $5)`,
            [
              alert.ruleId,
              alert.userId,
              alert.taskId,
              alert.channel,
              JSON.stringify({ to: alert.userEmail, sentAt: new Date() }),
            ]
          );

          processedCount++;
        } catch (alertError: any) {
          // Registrar fallo sin detener el lote completo
          await client.query(
            `INSERT INTO notification_logs (
              notification_rule_id, user_id, task_id, channel, status, error_message
            ) VALUES ($1, $2, $3, $4, 'FAILED', $5)`,
            [
              alert.ruleId,
              alert.userId,
              alert.taskId,
              alert.channel,
              alertError.message || 'Error desconocido',
            ]
          );
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[NotificationEngine] Error al procesar lote de alertas:', error);
    } finally {
      client.release();
    }

    return processedCount;
  }

  /**
   * 4. Envió de Plantilla HTML con Identidad Visual FocusTasks
   */
  private async sendEmailNotification(alert: PendingAlert): Promise<void> {
    const formattedDueDate = new Date(alert.taskDueDate).toLocaleString('es-CO', {
      dateStyle: 'full',
      timeStyle: 'short',
    });

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F8FAFC; margin: 0; padding: 24px; }
          .card { max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05); }
          .header { background: linear-gradient(135deg, #0B192C 0%, #1E3E62 100%); padding: 32px 24px; text-align: center; color: white; }
          .header h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px; }
          .badge { display: inline-block; background-color: rgba(0, 173, 181, 0.2); color: #00ADB5; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; margin-top: 8px; border: 1px solid rgba(0, 173, 181, 0.4); }
          .content { padding: 32px 28px; color: #334155; line-height: 1.6; }
          .task-box { background-color: #F0FDFA; border-left: 4px solid #008779; padding: 16px 20px; border-radius: 8px; margin: 20px 0; }
          .btn { display: inline-block; background: #008779; color: white; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 600; font-size: 14px; text-align: center; }
          .footer { padding: 20px 24px; background-color: #F1F5F9; text-align: center; font-size: 12px; color: #64748B; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <h1>FocusTasks</h1>
            <div class="badge">Recordatorio Inteligente</div>
          </div>
          <div class="content">
            <p>Hola <strong>${alert.userName}</strong>,</p>
            <p>Te recordamos que se acerca la fecha límite de una de tus entregas académicas:</p>
            
            <div class="task-box">
              <div style="font-size: 11px; font-weight: 700; color: #008779; text-transform: uppercase;">
                ${alert.subjectName} • Prioridad: ${alert.taskPriority}
              </div>
              <h2 style="margin: 6px 0; font-size: 18px; color: #0F172A;">${alert.taskTitle}</h2>
              <p style="margin: 4px 0; font-size: 13px; color: #475569;">
                ⏰ <strong>Vencimiento:</strong> ${formattedDueDate}
              </p>
              <p style="margin: 4px 0; font-size: 12px; color: #64748B;">
                🔔 Notificado con ${alert.offsetValue} ${alert.offsetUnit.toLowerCase()} de anticipación.
              </p>
            </div>

            <div style="text-align: center; margin: 30px 0;">
              <a href="https://app.focustasks.com/tasks/${alert.taskId}" class="btn">
                Abrir Tarea en FocusTasks
              </a>
            </div>

            <p style="font-size: 13px; color: #64748B;">
              Consejo de productividad: Recuerda utilizar el <strong>Modo Pomodoro</strong> en FocusTasks para estudiar en bloques concentrados de 25 minutos.
            </p>
          </div>
          <div class="footer">
            FocusTasks Platform • Gestión Académica y Productividad Integral
          </div>
        </div>
      </body>
      </html>
    `;

    await this.mailTransporter.sendMail({
      from: '"FocusTasks Notificaciones" <no-reply@focustasks.com>',
      to: alert.userEmail,
      subject: `⏰ [Recordatorio FocusTasks] ${alert.taskTitle} (${alert.subjectName})`,
      html: emailHtml,
    });
  }

  /**
   * 5. Despacho para Notificaciones Push (Firebase Cloud Messaging / Expo para Android)
   */
  private async sendPushNotification(alert: PendingAlert): Promise<void> {
    // Ejemplo de integración con FCM / WebPush para Android y PC
    console.log(`[Push Notification] Enviando push a usuario ${alert.userId} para tarea "${alert.taskTitle}"`);
    // firebaseAdmin.messaging().send(...)
  }

  /**
   * 6. Inicialización del Cron Job de Fondo
   * Se ejecuta cada 60 segundos
   */
  public startScheduler(): void {
    console.log('[NotificationEngine] Scheduler activo. Evaluando alertas cada minuto...');
    cron.schedule('* * * * *', async () => {
      const processed = await this.processPendingRemindersBatch();
      if (processed > 0) {
        console.log(`[NotificationEngine] Se procesaron ${processed} recordatorios pendientes.`);
      }
    });
  }
}

