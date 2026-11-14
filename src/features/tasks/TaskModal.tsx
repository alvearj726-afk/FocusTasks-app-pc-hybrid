import React, { useState, useEffect } from 'react';
import { X, Bell, Clock, Smartphone, User } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Task, TaskType, TaskPriority, TaskStatus, TimeUnit } from '../../types';
import { localReminderService } from '../../services/localReminderService';
import { formatDueDateReadable } from '../../services/emailReminderService';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDueDate?: string;
  editingTask?: Task;
}

type ReminderPresetType = '1m' | '5m' | '10m' | '30m' | '1h' | '12h' | '1d' | '2d' | 'custom';

const resolvePresetFromRule = (offsetValue: number, offsetUnit: TimeUnit): ReminderPresetType => {
  if (offsetUnit === 'MINUTES' && offsetValue === 1) return '1m';
  if (offsetUnit === 'MINUTES' && offsetValue === 5) return '5m';
  if (offsetUnit === 'MINUTES' && offsetValue === 10) return '10m';
  if (offsetUnit === 'MINUTES' && offsetValue === 30) return '30m';
  if (offsetUnit === 'HOURS' && offsetValue === 1) return '1h';
  if (offsetUnit === 'HOURS' && offsetValue === 12) return '12h';
  if (offsetUnit === 'DAYS' && offsetValue === 1) return '1d';
  if (offsetUnit === 'DAYS' && offsetValue === 2) return '2d';
  return 'custom';
};

const formatLocalDateForInput = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

export const TaskModal: React.FC<TaskModalProps> = ({ isOpen, onClose, initialDueDate, editingTask }) => {
  const { subjects, addTask, updateTask, triggerAlarm, userProfile } = useAppStore();
  const isEditMode = Boolean(editingTask);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [type, setType] = useState<TaskType>('TASK');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [dueDate, setDueDate] = useState<string>(
    initialDueDate || formatLocalDateForInput(new Date(Date.now() + 70 * 60 * 1000))
  );
  const [estimatedPomodoros, setEstimatedPomodoros] = useState(3);

  // Sistema de Anticipación de Notificaciones (RF-03)
  const [enableNotification, setEnableNotification] = useState(true);
  const [reminderPreset, setReminderPreset] = useState<ReminderPresetType>('10m');
  const [customOffsetValue, setCustomOffsetValue] = useState<string>('15');
  const [customOffsetUnit, setCustomOffsetUnit] = useState<TimeUnit>('MINUTES');
  const [formError, setFormError] = useState<string | null>(null);
  const [notificationTestMessage, setNotificationTestMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTestingNotification, setIsTestingNotification] = useState(false);

  const selectedSubject = subjects.find((s) => s.id === subjectId);

  // Sincronizar campos al abrir modal (creación o edición)
  useEffect(() => {
    if (isOpen) {
      setFormError(null);
      setNotificationTestMessage(null);
      if (editingTask) {
        setTitle(editingTask.title);
        setDescription(editingTask.description || '');
        setSubjectId(editingTask.subjectId || subjects[0]?.id || '');
        setType(editingTask.type || 'TASK');
        setPriority(editingTask.priority || 'MEDIUM');
        setStatus(editingTask.status || 'TODO');
        setEstimatedPomodoros(editingTask.estimatedPomodoros || 1);
        const parsedDue = new Date(editingTask.dueDate);
        setDueDate(
          !Number.isNaN(parsedDue.getTime())
            ? formatLocalDateForInput(parsedDue)
            : formatLocalDateForInput(new Date(Date.now() + 70 * 60 * 1000))
        );
        const firstNotif = editingTask.notifications?.[0];
        if (firstNotif) {
          setEnableNotification(true);
          const preset = resolvePresetFromRule(firstNotif.offsetValue, firstNotif.offsetUnit);
          setReminderPreset(preset);
          setCustomOffsetValue(String(firstNotif.offsetValue || 15));
          setCustomOffsetUnit(firstNotif.offsetUnit || 'MINUTES');
        } else {
          setEnableNotification(false);
        }
      } else {
        setTitle('');
        setDescription('');
        setSubjectId(subjects[0]?.id || '');
        setType('TASK');
        setPriority('MEDIUM');
        setStatus('TODO');
        setEstimatedPomodoros(3);
        setEnableNotification(true);
        setReminderPreset('10m');
        if (initialDueDate) {
          const candidate = initialDueDate.length === 10 ? `${initialDueDate}T09:00` : initialDueDate.slice(0, 16);
          const candidateDate = new Date(candidate);
          const now = new Date();
          const isToday =
            candidateDate.getFullYear() === now.getFullYear() &&
            candidateDate.getMonth() === now.getMonth() &&
            candidateDate.getDate() === now.getDate();
          if (isToday && candidateDate.getTime() <= Date.now() + 65 * 60 * 1000) {
            setDueDate(formatLocalDateForInput(new Date(Date.now() + 70 * 60 * 1000)));
          } else {
            setDueDate(candidate);
          }
        } else {
          setDueDate(formatLocalDateForInput(new Date(Date.now() + 70 * 60 * 1000)));
        }
      }
    }
  }, [isOpen, initialDueDate, editingTask, subjects]);

  // Si no hay materias seleccionadas, asignar la primera
  useEffect(() => {
    if (!subjectId && subjects.length > 0) {
      setSubjectId(subjects[0].id);
    }
  }, [subjects, subjectId]);

  if (!isOpen) return null;

  // Prueba rápida de la notificación en pantalla
  const handleTestNotification = async () => {
    setFormError(null);
    setIsTestingNotification(true);
    const sampleTitle = title.trim() || 'Entrega de Proyecto Académico';
    const sampleDueIso = dueDate ? new Date(dueDate).toISOString() : new Date(Date.now() + 3600 * 1000).toISOString();

    try {
      await localReminderService.sendInstantNotification(
        sampleTitle,
        selectedSubject?.name,
        sampleDueIso,
        selectedSubject?.professorName
      );
      triggerAlarm(
        sampleTitle,
        selectedSubject?.name,
        undefined,
        `Debe entregarse: ${formatDueDateReadable(sampleDueIso)}`,
        undefined,
        selectedSubject?.professorName
      );
      setNotificationTestMessage(
        `📲 Notificación en pantalla enviada: "${sampleTitle}" • ${selectedSubject?.name || 'General'} (${selectedSubject?.professorName || 'Sin profesor'})`
      );
    } catch (error) {
      console.error('No se pudo enviar la notificación:', error);
      setNotificationTestMessage(null);
      setFormError(error instanceof Error ? error.message : 'No se pudo enviar la notificación.');
    } finally {
      setIsTestingNotification(false);
    }
  };

  const getComputedScheduledDate = (): { date: Date; offsetValue: number; offsetUnit: TimeUnit } | null => {
    if (!dueDate) return null;
    const taskDateObj = new Date(dueDate);
    if (Number.isNaN(taskDateObj.getTime())) return null;

    let offsetValue = 10;
    let offsetUnit: TimeUnit = 'MINUTES';

    if (reminderPreset === '1m') {
      offsetValue = 1;
      offsetUnit = 'MINUTES';
    } else if (reminderPreset === '5m') {
      offsetValue = 5;
      offsetUnit = 'MINUTES';
    } else if (reminderPreset === '10m') {
      offsetValue = 10;
      offsetUnit = 'MINUTES';
    } else if (reminderPreset === '30m') {
      offsetValue = 30;
      offsetUnit = 'MINUTES';
    } else if (reminderPreset === '1h') {
      offsetValue = 1;
      offsetUnit = 'HOURS';
    } else if (reminderPreset === '12h') {
      offsetValue = 12;
      offsetUnit = 'HOURS';
    } else if (reminderPreset === '1d') {
      offsetValue = 1;
      offsetUnit = 'DAYS';
    } else if (reminderPreset === '2d') {
      offsetValue = 2;
      offsetUnit = 'DAYS';
    } else {
      offsetValue = Math.max(1, parseInt(customOffsetValue, 10) || 1);
      offsetUnit = customOffsetUnit;
    }

    let offsetMs = 0;
    if (offsetUnit === 'MINUTES') offsetMs = offsetValue * 60 * 1000;
    else if (offsetUnit === 'HOURS') offsetMs = offsetValue * 3600 * 1000;
    else if (offsetUnit === 'DAYS') offsetMs = offsetValue * 86400 * 1000;

    return {
      date: new Date(taskDateObj.getTime() - offsetMs),
      offsetValue,
      offsetUnit,
    };
  };

  const computedInfo = getComputedScheduledDate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);

    const taskDateObj = new Date(dueDate);
    if (Number.isNaN(taskDateObj.getTime())) {
      setFormError('La fecha de entrega no es válida.');
      setIsSubmitting(false);
      return;
    }

    let notification: { id: string; offsetValue: number; offsetUnit: TimeUnit; channel: 'IN_APP'; scheduledAt: string } | undefined;

    if (enableNotification) {
      if (!computedInfo) {
        setFormError('No se pudo calcular la fecha del recordatorio.');
        setIsSubmitting(false);
        return;
      }

      // Como el input datetime-local trunca los segundos a :00, permitimos el minuto en curso (margen de 59s)
      if (computedInfo.date.getTime() < Date.now() - 59000) {
        setFormError(
          `La hora del recordatorio (${computedInfo.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) ya pasó en el reloj del dispositivo. Selecciona una hora de entrega posterior o menor anticipación.`
        );
        setIsSubmitting(false);
        return;
      }

      // Si el aviso cae en el minuto actual o faltan menos de 15s (por los segundos :00 truncados),
      // damos 20s de margen desde que guarda para que alcance a bloquear el celular y Android dispare la alarma exacta.
      const effectiveScheduledTime =
        computedInfo.date.getTime() <= Date.now() + 15000
          ? new Date(Date.now() + 20000)
          : computedInfo.date;

      notification = {
        id: `notif-${Date.now()}`,
        offsetValue: computedInfo.offsetValue,
        offsetUnit: computedInfo.offsetUnit,
        channel: 'IN_APP' as const,
        scheduledAt: effectiveScheduledTime.toISOString(),
      };
    }

    let taskCreated = false;
    try {
      if (notification && userProfile) await localReminderService.requestPermission();

      let taskId: string;
      if (editingTask) {
        taskId = editingTask.id;
        // Cancelar cualquier recordatorio anterior de esta tarea antes de reprogramar
        if (userProfile) {
          await localReminderService.cancelTaskReminders(userProfile.id, taskId).catch(() => {});
        }
        updateTask({
          ...editingTask,
          title: title.trim(),
          description: description.trim(),
          subjectId: subjectId || undefined,
          type,
          priority,
          status,
          dueDate: taskDateObj.toISOString(),
          estimatedPomodoros,
          notifications: notification ? [notification] : [],
        });
      } else {
        taskId = await addTask({
          title: title.trim(),
          description: description.trim(),
          subjectId: subjectId || undefined,
          type,
          priority,
          status,
          dueDate: taskDateObj.toISOString(),
          estimatedPomodoros,
          notifications: notification ? [notification] : [],
        });
      }
      taskCreated = true;

      if (notification && userProfile) {
        const subjectObj = subjects.find((subject) => subject.id === subjectId);
        const subjectName = subjectObj?.name;
        const professorName = subjectObj?.professorName;
        const dueIso = taskDateObj.toISOString();

        // Solo se programa la alarma para la hora del recordatorio.
        // (Antes se enviaba también una notificación inmediata al crear la tarea, lo que hacía
        // sonar la alarma al instante y luego otra vez a la hora programada.)
        await localReminderService.scheduleTaskReminder(
          userProfile.id,
          taskId,
          title.trim(),
          subjectName,
          notification,
          dueIso,
          professorName
        );
      }

      setTitle('');
      setDescription('');
      onClose();
    } catch (error) {
      console.error('No se pudo guardar la tarea o programar el recordatorio:', error);
      if (taskCreated) {
        setTitle('');
        setDescription('');
      }
      setFormError(
        taskCreated
          ? `La actividad se guardó, pero el recordatorio no pudo programarse: ${error instanceof Error ? error.message : 'error desconocido'}.`
          : error instanceof Error
            ? error.message
            : 'No se pudo guardar la actividad.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <span className="w-3 h-3 rounded-full bg-focus-teal" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {isEditMode ? 'Editar Actividad' : 'Crear Nueva Tarea o Actividad'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Título */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Título de la Entrega / Actividad *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Taller #2 de Grafos o Examen Parcial..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-focus-teal transition text-sm"
            />
          </div>

          {/* Asignatura & Tipo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Materia / Asignatura
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-focus-teal transition text-sm"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}{sub.professorName ? ` — Prof. ${sub.professorName}` : ''}
                  </option>
                ))}
              </select>
              {selectedSubject && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                  <User className="w-3.5 h-3.5 text-focus-teal shrink-0" />
                  <span className="truncate">
                    <strong>Profesor(a):</strong> {selectedSubject.professorName || 'No especificado'}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Tipo de Actividad
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TaskType)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-focus-teal transition text-sm"
              >
                <option value="TASK">Tarea Regular</option>
                <option value="WORKSHOP">Taller Práctico</option>
                <option value="EXAM">Examen / Parcial</option>
                <option value="PROJECT">Proyecto Final</option>
              </select>
            </div>
          </div>

          {/* Prioridad & Fecha Límite */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Prioridad
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as TaskPriority[]).map((p) => {
                  const labels: Record<TaskPriority, string> = {
                    LOW: 'Baja',
                    MEDIUM: 'Media',
                    HIGH: 'Alta',
                    URGENT: 'Urgente',
                  };
                  return (
                    <button
                      type="button"
                      key={p}
                      onClick={() => setPriority(p)}
                      className={`py-1.5 text-xs font-bold rounded-lg border transition-all ${
                        priority === p
                          ? 'border-focus-teal bg-focus-teal/10 text-focus-teal dark:text-teal-400'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {labels[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Fecha y Hora de Entrega *
              </label>
              <input
                type="datetime-local"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-focus-teal transition text-sm"
              />
            </div>
          </div>

          {/* Configuración de Notificación en Pantalla */}
          <div className="p-4 rounded-2xl bg-teal-50/60 dark:bg-slate-800/60 border border-teal-200/60 dark:border-slate-700/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Bell className="w-4 h-4 text-focus-teal dark:text-teal-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Notificación en pantalla (Actividad, Materia y Profesor)
                </span>
              </div>
              <input
                type="checkbox"
                checked={enableNotification}
                onChange={(e) => setEnableNotification(e.target.checked)}
                className="rounded text-focus-teal focus:ring-focus-teal h-4 w-4"
              />
            </div>

            {enableNotification && (
              <div className="space-y-3 pt-2 border-t border-teal-100 dark:border-slate-700">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: '1m', label: '1 min antes' },
                    { id: '5m', label: '5 min antes' },
                    { id: '10m', label: '10 min antes' },
                    { id: '30m', label: '30 min antes' },
                    { id: '1h', label: '1 hora antes' },
                    { id: '12h', label: '12 horas antes' },
                    { id: '1d', label: '1 día antes' },
                    { id: 'custom', label: 'Personalizado' },
                  ].map((preset) => (
                    <button
                      type="button"
                      key={preset.id}
                      onClick={() => setReminderPreset(preset.id as ReminderPresetType)}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg border transition ${
                        reminderPreset === preset.id
                          ? 'bg-focus-teal text-white border-focus-teal font-bold'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {reminderPreset === 'custom' && (
                  <div className="flex items-center space-x-2 pt-1">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={customOffsetValue}
                      onChange={(e) => setCustomOffsetValue(e.target.value)}
                      placeholder="1"
                      className="w-20 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-bold text-center"
                    />
                    <select
                      value={customOffsetUnit}
                      onChange={(e) => setCustomOffsetUnit(e.target.value as TimeUnit)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold"
                    >
                      <option value="MINUTES">Minutos antes</option>
                      <option value="HOURS">Horas antes</option>
                      <option value="DAYS">Días antes</option>
                    </select>
                  </div>
                )}

                {/* Vista previa del aviso */}
                {computedInfo && (
                  <div
                    className={`text-xs p-2.5 rounded-xl border flex items-center space-x-2 transition ${
                      computedInfo.date.getTime() >= Date.now() - 59000
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      {computedInfo.date.getTime() >= Date.now() - 59000 ? (
                        <>
                          <strong>Notificación programada:</strong> te avisará el{' '}
                          {computedInfo.date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} a las{' '}
                          <strong className="underline decoration-focus-teal decoration-2">
                            {computedInfo.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </strong>{' '}
                          indicando la actividad y su fecha límite de entrega.
                        </>
                      ) : (
                        <>
                          ⚠️ La hora calculada (<strong>{computedInfo.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>) ya pasó. Ajusta la hora de entrega.
                        </>
                      )}
                    </span>
                  </div>
                )}

                {/* Botón para probar la notificación en pantalla */}
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isTestingNotification}
                    onClick={() => void handleTestNotification()}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-300 dark:border-teal-700/60 rounded-xl text-xs font-bold transition active:scale-95 disabled:opacity-60"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{isTestingNotification ? 'Mostrando…' : '📲 Probar notificación en pantalla'}</span>
                  </button>
                </div>

                {notificationTestMessage && (
                  <p role="status" className="break-words text-xs font-medium text-teal-700 dark:text-teal-300">
                    {notificationTestMessage}
                  </p>
                )}
              </div>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </p>
          )}

          {/* Botones de Acción */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-sm font-bold text-white bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 rounded-xl shadow-md transition active:scale-95 disabled:cursor-wait disabled:opacity-60"
            >
              {isSubmitting ? 'Guardando…' : isEditMode ? 'Guardar Cambios' : 'Guardar Tarea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TaskModal;
