import React from 'react';
import { Bell, Calendar, CheckCircle2, X, BookOpen, GraduationCap, ArrowRight } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';

export const AlarmModal: React.FC = () => {
  const { activeAlarm, stopAlarm, navigateToTask, tasks, subjects } = useAppStore();

  if (!activeAlarm || !activeAlarm.isRinging) return null;

  const task = activeAlarm.taskId ? tasks.find((t) => t.id === activeAlarm.taskId) : undefined;
  const subject = task?.subjectId
    ? subjects.find((s) => s.id === task.subjectId)
    : subjects.find((s) => s.name === activeAlarm.subjectName);

  const subjectName = activeAlarm.subjectName || subject?.name || 'General';
  const professorName = activeAlarm.professorName || subject?.professorName;

  const handleGoToTask = () => {
    if (activeAlarm.taskId) {
      navigateToTask(activeAlarm.taskId);
    } else {
      stopAlarm();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-teal-500/50 dark:border-teal-500/60 rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center">
        <button
          onClick={stopAlarm}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          title="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-14 h-14 rounded-2xl bg-teal-500/15 text-focus-teal dark:text-teal-300 flex items-center justify-center mb-3">
          <Bell className="w-7 h-7" />
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/70 text-focus-teal dark:text-teal-300 text-[11px] font-bold uppercase tracking-wider mb-2 border border-teal-200 dark:border-teal-800">
          Notificación de Actividad
        </span>

        <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight mb-3">
          {activeAlarm.taskTitle}
        </h3>

        {/* Información de Materia y Profesor */}
        <div className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 mb-3 text-left space-y-2 text-xs">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <BookOpen className="w-4 h-4 text-focus-teal shrink-0" />
            <span className="text-slate-500 dark:text-slate-400 font-medium">Materia:</span>
            <span className="font-bold truncate">{subjectName}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <GraduationCap className="w-4 h-4 text-focus-teal shrink-0" />
            <span className="text-slate-500 dark:text-slate-400 font-medium">Profesor(a):</span>
            <span className="font-bold truncate">
              {professorName?.trim() ? professorName : 'Sin profesor registrado'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
            <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="font-semibold">
              {activeAlarm.message || 'Recuerda entregar esta actividad a tiempo.'}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full mt-2">
          {activeAlarm.taskId && (
            <button
              onClick={handleGoToTask}
              className="w-full flex-1 flex items-center justify-center gap-2 py-3 px-5 bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 text-white font-bold text-sm rounded-xl shadow-md active:scale-95 transition"
            >
              <span>Ir a la actividad</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={stopAlarm}
            className={`w-full ${activeAlarm.taskId ? 'sm:w-auto' : 'flex-1'} flex items-center justify-center gap-1.5 py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl transition`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default AlarmModal;
