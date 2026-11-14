import React, { useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Calendar as CalendarIcon,
  Plus, Clock, CheckCircle2, Flame, CalendarDays, User, Pencil, Trash2,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAppStore } from '../../stores/useAppStore';
import { Task, TaskPriority, TaskStatus } from '../../types';

interface CalendarAlmanacProps {
  onOpenNewTaskModalWithDate?: (dateStr: string) => void;
  onOpenNewTaskModal: () => void;
}

const MONTH_NAMES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const WEEKDAYS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const PRIORITY_BADGES: Record<
  TaskPriority,
  { label: string; dot: string; weight: number; cardBorder: string; badgeClass: string }
> = {
  URGENT: {
    label: 'Urgente',
    dot: 'bg-rose-500 animate-pulse',
    weight: 4,
    cardBorder: 'border-rose-400/80 dark:border-rose-500/70 ring-1 ring-rose-400/20',
    badgeClass: 'px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 font-bold border border-rose-300 dark:border-rose-700',
  },
  HIGH: {
    label: 'Alta',
    dot: 'bg-amber-500',
    weight: 3,
    cardBorder: 'border-amber-400/80 dark:border-amber-500/60',
    badgeClass: 'px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 font-bold border border-amber-300 dark:border-amber-700',
  },
  MEDIUM: {
    label: 'Media',
    dot: 'bg-blue-500',
    weight: 2,
    cardBorder: 'border-slate-200 dark:border-slate-700/80',
    badgeClass: 'text-slate-500 font-semibold',
  },
  LOW: {
    label: 'Baja',
    dot: 'bg-slate-400',
    weight: 1,
    cardBorder: 'border-slate-200 dark:border-slate-700/80',
    badgeClass: 'text-slate-400 font-semibold',
  },
};

const sortAgendaTasks = (a: Task, b: Task) => {
  // Las completadas van al final
  if (a.status === 'COMPLETED' && b.status !== 'COMPLETED') return 1;
  if (a.status !== 'COMPLETED' && b.status === 'COMPLETED') return -1;
  // Primero las de mayor prioridad (Urgente > Alta > Media > Baja)
  const pw = (PRIORITY_BADGES[b.priority]?.weight ?? 0) - (PRIORITY_BADGES[a.priority]?.weight ?? 0);
  if (pw !== 0) return pw;
  // A igual prioridad, la que vence más temprano primero
  return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
};

export const CalendarAlmanac: React.FC<CalendarAlmanacProps> = ({ onOpenNewTaskModalWithDate, onOpenNewTaskModal }) => {
  const { tasks, subjects, selectedSubjectFilter, updateTaskStatus, deleteTask, setEditingTaskId, setPomodoroState, setActiveTab } = useAppStore();

  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  // Siempre arranca por defecto en la vista Almanaque / Mes
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');

  const filteredTasks = selectedSubjectFilter
    ? tasks.filter((t) => t.subjectId === selectedSubjectFilter)
    : tasks;

  const prevPeriod = () => {
    if (viewMode === 'month') setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    else if (viewMode === 'week') { const p = new Date(currentDate); p.setDate(p.getDate() - 7); setCurrentDate(p); }
  };
  const nextPeriod = () => {
    if (viewMode === 'month') setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    else if (viewMode === 'week') { const n = new Date(currentDate); n.setDate(n.getDate() + 7); setCurrentDate(n); }
  };
  const goToToday = () => { const t = new Date(); setCurrentDate(t); setSelectedDate(t); };

  const toDateKey = (d: Date | string) => {
    if (!d) return '';
    const date = new Date(d);
    if (isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  };
  const isSameDay = (d1: Date | string, d2: Date | string) => toDateKey(d1) === toDateKey(d2);

  const generateMonthDays = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    let startDow = firstDay.getDay() - 1;
    if (startDow === -1) startDow = 6;
    const days: { date: Date; isCurrentMonth: boolean }[] = [];
    const prevLast = new Date(year, month, 0).getDate();
    for (let i = startDow - 1; i >= 0; i--) days.push({ date: new Date(year, month-1, prevLast-i), isCurrentMonth: false });
    for (let d = 1; d <= lastDay.getDate(); d++) days.push({ date: new Date(year, month, d), isCurrentMonth: true });
    for (let i = 1; i <= 42 - days.length; i++) days.push({ date: new Date(year, month+1, i), isCurrentMonth: false });
    return days;
  };

  const generateWeekDays = () => {
    const curr = new Date(currentDate);
    let dow = curr.getDay() - 1;
    if (dow === -1) dow = 6;
    const monday = new Date(curr);
    monday.setDate(curr.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
  };

  const getTasksForDate = (target: Date) =>
    filteredTasks
      .filter((t) => t.dueDate && isSameDay(new Date(t.dueDate), target))
      .slice()
      .sort(sortAgendaTasks);

  const selectedDayTasks = getTasksForDate(selectedDate);

  const handleToggleComplete = (task: Task) => {
    const newStatus: TaskStatus = task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    updateTaskStatus(task.id, newStatus);
    if (newStatus === 'COMPLETED') confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 }, colors: ['#008779','#00ADB5','#10B981'] });
  };

  const handleStartFocus = (task: Task) => {
    setPomodoroState({ activeTaskId: task.id, mode: 'work', timeLeft: 25*60, isRunning: true });
    setActiveTab('pomodoro');
  };

  const openTaskModal = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const nowPlus70m = new Date(Date.now() + 70 * 60 * 1000);
    const defaultNineAm = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 9, 0, 0);
    let timePart = '09:00';
    if (isSameDay(date, new Date()) && defaultNineAm.getTime() <= Date.now() + 65 * 60 * 1000) {
      const hh = String(nowPlus70m.getHours()).padStart(2, '0');
      const mm = String(nowPlus70m.getMinutes()).padStart(2, '0');
      timePart = `${hh}:${mm}`;
    }
    if (onOpenNewTaskModalWithDate) onOpenNewTaskModalWithDate(`${y}-${m}-${d}T${timePart}`);
    else onOpenNewTaskModal();
  };

  const today = new Date();
  const monthDays = generateMonthDays();
  const weekDays = generateWeekDays();

  // Gesto de deslizar (móvil) para cambiar de mes / semana
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) nextPeriod();
      else prevPeriod();
    }
  };

  // ── Header Superior ───────────────────────────────────────────────────────
  const Header = () => {
    const isCurrentMonth = currentDate.getMonth() === today.getMonth() && currentDate.getFullYear() === today.getFullYear();
    const periodTitle = viewMode === 'month'
      ? `${MONTH_NAMES[currentDate.getMonth()]} ${currentDate.getFullYear()}`
      : `Semana ${Math.ceil(currentDate.getDate() / 7)} - ${MONTH_NAMES[currentDate.getMonth()]}`;

    return (
      <>
      {/* ── Header móvil: título + flechas arriba, acciones grandes abajo ── */}
      <div className="sm:hidden space-y-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={prevPeriod}
            aria-label="Anterior"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 active:scale-90 transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-black text-slate-800 dark:text-slate-100 capitalize text-center truncate">
            {periodTitle}
          </h2>
          <button
            onClick={nextPeriod}
            aria-label="Siguiente"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 active:scale-90 transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={goToToday}
            className="h-10 px-4 text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 active:scale-95 transition"
          >
            Hoy
          </button>
          <div className="flex flex-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl h-10">
            <button
              onClick={() => setViewMode('month')}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition ${
                viewMode === 'month' ? 'bg-focus-teal text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              Mes
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition ${
                viewMode === 'week' ? 'bg-focus-teal text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Clock className="w-4 h-4" />
              Semana
            </button>
          </div>
          <button
            onClick={() => openTaskModal(selectedDate || today)}
            aria-label="Añadir actividad"
            className="w-10 h-10 flex items-center justify-center bg-gradient-to-r from-focus-teal to-focus-cyan text-white rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* ── Header escritorio / tablet ── */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-focus-teal border border-teal-200/60 dark:border-teal-800/60">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-lg font-black text-slate-800 dark:text-slate-100 capitalize">
                {periodTitle}
              </h2>
              {isCurrentMonth && (
                <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-extrabold uppercase rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  Mes en curso
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={goToToday}
            className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Hoy
          </button>
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              onClick={prevPeriod}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={nextPeriod}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('month')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'month'
                  ? 'bg-focus-teal text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mes</span>
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'week'
                  ? 'bg-focus-teal text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Semana</span>
            </button>
          </div>

          <button
            onClick={() => openTaskModal(selectedDate || today)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-focus-teal to-focus-cyan text-white font-bold text-xs rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir</span>
          </button>
        </div>
      </div>
      </>
    );
  };

  // ── Panel Agenda ──────────────────────────────────────────────────────────
  const AgendaPanel = () => (
    <div className="w-full xl:w-80 flex flex-col bg-white dark:bg-slate-900/90 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 shrink-0 xl:max-h-none">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-focus-teal block">Agenda Diaria</span>
          <h3 className="text-base xl:text-sm font-bold text-slate-900 dark:text-slate-100 capitalize">
            {selectedDate.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </h3>
        </div>
        <div className="flex items-center space-x-2">
          {isSameDay(selectedDate, today) && (
            <span className="px-2.5 py-1 text-[11px] font-extrabold rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">Hoy</span>
          )}
          <button onClick={() => openTaskModal(selectedDate)} aria-label="Añadir actividad" className="p-2.5 xl:p-1.5 bg-focus-teal hover:bg-teal-700 text-white rounded-xl shadow-sm transition active:scale-95">
            <Plus className="w-4 h-4 xl:w-3.5 xl:h-3.5" />
          </button>
        </div>
      </div>

      <div className="my-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-around text-center">
        <div>
          <div className="text-lg font-black text-slate-800 dark:text-slate-100">{selectedDayTasks.length}</div>
          <div className="text-[10px] font-semibold text-slate-500 uppercase">Total</div>
        </div>
        <div className="w-[1px] h-8 bg-slate-200 dark:bg-slate-700" />
        <div>
          <div className="text-lg font-black text-focus-teal">{selectedDayTasks.filter(t=>t.status==='COMPLETED').length}</div>
          <div className="text-[10px] font-semibold text-slate-500 uppercase">Completadas</div>
        </div>
      </div>

      <div className="flex-1 xl:overflow-y-auto space-y-3">
        {selectedDayTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-slate-400 text-xs text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <CalendarIcon className="w-8 h-8 mb-2 text-slate-300 dark:text-slate-700" />
            <p className="font-medium">No hay entregas para esta fecha.</p>
            <button onClick={() => openTaskModal(selectedDate)} className="mt-3 text-xs font-bold text-focus-teal hover:underline flex items-center space-x-1">
              <Plus className="w-3.5 h-3.5" /><span>Agendar Tarea o Examen</span>
            </button>
          </div>
        ) : (
          selectedDayTasks.map((task) => {
            const subject = subjects.find(s=>s.id===task.subjectId);
            const priority = PRIORITY_BADGES[task.priority];
            const isCompleted = task.status === 'COMPLETED';
            const dueTime = new Date(task.dueDate).toLocaleTimeString('es-CO', { hour:'2-digit', minute:'2-digit' });
            return (
              <div key={task.id}
                className={`p-4 xl:p-3 rounded-2xl border transition-all flex flex-col space-y-2 ${isCompleted ? 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-70' : `bg-white dark:bg-slate-800 ${priority.cardBorder} shadow-sm`}`}>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    {subject && (
                      <span className="text-[11px] xl:text-[10px] font-bold px-2 py-0.5 rounded-md truncate max-w-[200px] xl:max-w-[150px]"
                        style={{ backgroundColor:`${subject.color}15`, color:subject.color }}>
                        📚 {subject.name}
                      </span>
                    )}
                    <div className={`flex items-center space-x-1.5 text-[10px] ${priority.badgeClass}`}>
                      <span className={`w-2 h-2 rounded-full ${priority.dot}`} />
                      <span>{priority.label}</span>
                    </div>
                  </div>
                  {subject && (
                    <div className="flex items-center gap-1 text-[11px] xl:text-[10px] text-slate-600 dark:text-slate-300 font-medium px-0.5">
                      <User className="w-3 h-3 text-focus-teal shrink-0" />
                      <span className="truncate">Prof. {subject.professorName || 'No especificado'}</span>
                    </div>
                  )}
                </div>
                <h4 className={`text-sm xl:text-xs font-bold leading-snug ${isCompleted ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>{task.title}</h4>
                <div className="flex items-center justify-between pt-2 xl:pt-1.5 border-t border-slate-100 dark:border-slate-700/50 text-xs xl:text-[11px] text-slate-500">
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5 xl:w-3 xl:h-3 text-slate-400" /><span>{dueTime}</span>
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      onClick={() => setEditingTaskId(task.id)}
                      title="Editar actividad"
                      aria-label="Editar actividad"
                      className="p-2 xl:p-1.5 rounded-lg text-slate-500 hover:text-focus-teal hover:bg-teal-50 dark:text-slate-400 dark:hover:text-teal-400 dark:hover:bg-teal-950/40 transition active:scale-95"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteTask(task.id)}
                      title="Eliminar actividad"
                      aria-label="Eliminar actividad"
                      className="p-2 xl:p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleStartFocus(task)}
                      className="flex items-center space-x-1 px-2.5 py-1.5 xl:px-2 xl:py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-focus-teal hover:bg-teal-100 transition active:scale-95">
                      <Flame className="w-3.5 h-3.5 xl:w-3 xl:h-3 text-amber-500" />
                      <span className="font-bold">{task.completedPomodoros}/{task.estimatedPomodoros}</span>
                    </button>
                    <button onClick={() => handleToggleComplete(task)}
                      className={`flex items-center space-x-1 px-2.5 py-1.5 xl:px-2 xl:py-0.5 rounded-lg font-bold transition active:scale-95 ${isCompleted ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 dark:bg-slate-700 dark:text-slate-200'}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isCompleted ? 'Lista' : 'Listo'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col xl:flex-row gap-4 xl:h-full">
      {/* Panel principal: calendario */}
      <div
        className="flex-1 flex flex-col bg-white dark:bg-slate-900/90 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm sm:overflow-hidden p-3 sm:p-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <Header />

        {/* VISTA MES — móvil: días redondos fáciles de tocar */}
        {viewMode === 'month' && (
          <div className="sm:hidden mt-3">
            <div className="grid grid-cols-7 text-center pb-2">
              {WEEKDAYS.map((w, idx) => (
                <div key={w} className={`text-xs font-bold ${idx >= 5 ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`}>
                  {w[0]}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1">
              {monthDays.map((item, idx) => {
                const dayTasks = getTasksForDate(item.date);
                const isCurrentDay = isSameDay(item.date, today);
                const isSelected = isSameDay(item.date, selectedDate);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedDate(item.date)}
                    className="flex flex-col items-center justify-start h-12 active:scale-90 transition"
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                        isSelected && isCurrentDay
                          ? 'bg-focus-teal text-white ring-2 ring-offset-2 ring-focus-teal ring-offset-white dark:ring-offset-slate-900'
                          : isCurrentDay
                            ? 'bg-focus-teal text-white'
                            : isSelected
                              ? 'bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 ring-2 ring-focus-teal'
                              : !item.isCurrentMonth
                                ? 'text-slate-300 dark:text-slate-700'
                                : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {item.date.getDate()}
                    </span>
                    <span className="flex gap-0.5 h-1.5 mt-0.5">
                      {dayTasks.slice(0, 3).map((task) => {
                        const sub = subjects.find((s) => s.id === task.subjectId);
                        return (
                          <span
                            key={task.id}
                            className={`w-1.5 h-1.5 rounded-full ${task.status === 'COMPLETED' ? 'opacity-40' : ''}`}
                            style={{ backgroundColor: sub?.color || '#008779' }}
                          />
                        );
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-center text-[10px] text-slate-400 dark:text-slate-600 mt-2">
              Desliza a los lados para cambiar de mes
            </p>
          </div>
        )}

        {/* VISTA MES — tablet / escritorio: grilla con chips */}
        {viewMode === 'month' && (
          <div className="hidden sm:flex flex-1 flex-col mt-3 overflow-hidden">
            {/* Cabecera días semana */}
            <div className="grid grid-cols-7 text-center font-bold py-1.5 border-b border-slate-100 dark:border-slate-800">
              {WEEKDAYS.map((w, idx) => (
                <div key={w} className={`text-[10px] sm:text-xs ${idx >= 5 ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  <span className="sm:hidden">{w[0]}</span>
                  <span className="hidden sm:inline">{w}</span>
                </div>
              ))}
            </div>
            {/* Celdas */}
            <div className="grid grid-cols-7 flex-1 border-b border-r border-slate-100 dark:border-slate-800">
              {monthDays.map((item, idx) => {
                const dayTasks = getTasksForDate(item.date);
                const isCurrentDay = isSameDay(item.date, today);
                const isSelected = isSameDay(item.date, selectedDate);
                return (
                  <div key={idx} onClick={() => setSelectedDate(item.date)}
                    className={`min-h-[48px] sm:min-h-[80px] p-1 border-t border-l border-slate-100 dark:border-slate-800 flex flex-col cursor-pointer transition-all ${
                      !item.isCurrentMonth ? 'bg-slate-50/50 dark:bg-slate-950/30 text-slate-300 dark:text-slate-700'
                        : isSelected ? 'bg-teal-50/50 dark:bg-teal-950/30 ring-2 ring-inset ring-focus-teal'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-[11px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center ${
                        isCurrentDay ? 'bg-focus-teal text-white font-black'
                          : isSelected ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                        {item.date.getDate()}
                      </span>
                      {dayTasks.length > 0 && (
                        <span className="text-[8px] font-bold px-1 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                          {dayTasks.length}
                        </span>
                      )}
                    </div>
                    {/* Chips en sm+ */}
                    <div className="hidden sm:flex flex-col space-y-0.5 overflow-hidden">
                      {dayTasks.slice(0,2).map(task => {
                        const sub = subjects.find(s=>s.id===task.subjectId);
                        return (
                          <div key={task.id}
                            className={`text-[9px] px-1 py-0.5 rounded truncate font-medium ${task.status==='COMPLETED' ? 'line-through opacity-50 bg-slate-100 dark:bg-slate-800 text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}
                            style={{ backgroundColor: task.status==='COMPLETED' ? undefined : `${sub?.color||'#008779'}20`, borderLeft:`2px solid ${sub?.color||'#008779'}` }}>
                            {task.title}
                          </div>
                        );
                      })}
                      {dayTasks.length > 2 && <div className="text-[8px] text-focus-teal font-bold px-1">+{dayTasks.length-2}</div>}
                    </div>
                    {/* Puntos en mobile */}
                    {dayTasks.length > 0 && (
                      <div className="sm:hidden flex gap-0.5 flex-wrap mt-0.5">
                        {dayTasks.slice(0,3).map(task => {
                          const sub = subjects.find(s=>s.id===task.subjectId);
                          return <span key={task.id} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: sub?.color||'#008779' }} />;
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VISTA SEMANA */}
        {viewMode === 'week' && (
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-7 gap-2 mt-4 overflow-y-auto">
            {weekDays.map((wDate) => {
              const dayTasks = getTasksForDate(wDate);
              const isCurrentDay = isSameDay(wDate, today);
              return (
                <div key={wDate.toISOString()} onClick={() => setSelectedDate(wDate)}
                  className={`flex flex-col bg-slate-50/80 dark:bg-slate-950/40 rounded-2xl p-3 border transition-all cursor-pointer ${isCurrentDay ? 'border-focus-teal shadow-md shadow-teal-500/10' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-slate-400 block">
                        {WEEKDAYS[wDate.getDay()===0 ? 6 : wDate.getDay()-1]}
                      </span>
                      <span className={`text-sm font-extrabold ${isCurrentDay ? 'text-focus-teal' : 'text-slate-800 dark:text-slate-200'}`}>
                        {wDate.getDate()} {MONTH_NAMES[wDate.getMonth()].slice(0,3)}
                      </span>
                    </div>
                    {isCurrentDay && <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-focus-teal text-white">Hoy</span>}
                  </div>
                  <div className="flex-1 space-y-2 overflow-y-auto">
                    {dayTasks.length === 0 ? (
                      <div className="flex items-center justify-center py-4 text-slate-400 text-[11px] text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">Sin pendientes</div>
                    ) : dayTasks.map(t => {
                      const sub = subjects.find(s=>s.id===t.subjectId);
                      const isDone = t.status==='COMPLETED';
                      return (
                        <div key={t.id}
                          className={`p-2.5 rounded-xl border text-xs flex flex-col space-y-1.5 ${isDone ? 'bg-slate-100 dark:bg-slate-800/50 opacity-60' : 'bg-white dark:bg-slate-800 shadow-sm border-slate-200 dark:border-slate-700'}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded truncate max-w-[120px]"
                              style={{ backgroundColor:`${sub?.color||'#008779'}15`, color:sub?.color||'#008779' }}>
                              {sub?.name||sub?.code||'ACAD'}
                            </span>
                            <button onClick={(e)=>{e.stopPropagation();handleToggleComplete(t);}} className="text-slate-400 hover:text-focus-teal">
                              <CheckCircle2 className={`w-4 h-4 ${isDone ? 'text-emerald-500 fill-emerald-500/20' : ''}`} />
                            </button>
                          </div>
                          {sub && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              👨‍🏫 Prof. {sub.professorName || 'No especificado'}
                            </span>
                          )}
                          <span className={`font-semibold leading-tight ${isDone ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>{t.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Panel Agenda: en mobile va DEBAJO con altura limitada */}
      <AgendaPanel />
    </div>
  );
};

export default CalendarAlmanac;
