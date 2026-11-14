import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Flame,
  ArrowRight,
  ArrowLeft,
  Calendar,
  Filter,
  ChevronDown,
  ClipboardList,
  Zap,
  Eye,
  CheckCircle2,
  User,
  Pencil,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAppStore } from '../../stores/useAppStore';
import { Task, TaskStatus, TaskPriority } from '../../types';

interface KanbanBoardProps {
  onOpenNewTaskModal: () => void;
}

// Configuración de columnas con colores fuertes y distintos
const COLUMNS: {
  id: TaskStatus;
  title: string;
  icon: React.ReactNode;
  headerBg: string;
  headerText: string;
  headerBorder: string;
  badgeBg: string;
  colBg: string;
  accentBar: string;
}[] = [
  {
    id: 'TODO',
    title: 'Por Hacer',
    icon: <ClipboardList className="w-4 h-4" />,
    headerBg: 'bg-slate-700',
    headerText: 'text-white',
    headerBorder: 'border-slate-500',
    badgeBg: 'bg-slate-500 text-white',
    colBg: 'bg-slate-100/80 dark:bg-slate-900/60',
    accentBar: 'bg-slate-500',
  },
  {
    id: 'IN_PROGRESS',
    title: 'En Progreso',
    icon: <Zap className="w-4 h-4" />,
    headerBg: 'bg-amber-500',
    headerText: 'text-white',
    headerBorder: 'border-amber-400',
    badgeBg: 'bg-amber-700 text-white',
    colBg: 'bg-amber-50/80 dark:bg-amber-950/20',
    accentBar: 'bg-amber-500',
  },
  {
    id: 'REVIEW',
    title: 'En Revisión',
    icon: <Eye className="w-4 h-4" />,
    headerBg: 'bg-violet-600',
    headerText: 'text-white',
    headerBorder: 'border-violet-500',
    badgeBg: 'bg-violet-800 text-white',
    colBg: 'bg-violet-50/80 dark:bg-violet-950/20',
    accentBar: 'bg-violet-600',
  },
  {
    id: 'COMPLETED',
    title: 'Completadas',
    icon: <CheckCircle2 className="w-4 h-4" />,
    headerBg: 'bg-emerald-600',
    headerText: 'text-white',
    headerBorder: 'border-emerald-500',
    badgeBg: 'bg-emerald-800 text-white',
    colBg: 'bg-emerald-50/80 dark:bg-emerald-950/20',
    accentBar: 'bg-emerald-600',
  },
];

const PRIORITY_CONFIG: Record<
  TaskPriority,
  { label: string; bg: string; text: string; weight: number; cardBorder: string }
> = {
  URGENT: {
    label: '🔴 Urgente',
    bg: 'bg-rose-100 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-700',
    text: 'text-rose-700 dark:text-rose-300 font-bold',
    weight: 4,
    cardBorder: 'border-rose-400/80 dark:border-rose-500/70 ring-1 ring-rose-400/25',
  },
  HIGH: {
    label: '🟠 Alta',
    bg: 'bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700',
    text: 'text-amber-700 dark:text-amber-300 font-bold',
    weight: 3,
    cardBorder: 'border-amber-400/80 dark:border-amber-500/60',
  },
  MEDIUM: {
    label: '🔵 Media',
    bg: 'bg-blue-50 dark:bg-blue-950/60',
    text: 'text-blue-700 dark:text-blue-300',
    weight: 2,
    cardBorder: 'border-slate-200/90 dark:border-slate-700/60',
  },
  LOW: {
    label: '⚪ Baja',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-400',
    weight: 1,
    cardBorder: 'border-slate-200/90 dark:border-slate-700/60',
  },
};

const sortByPriorityAndDue = (a: Task, b: Task) => {
  const pw = (PRIORITY_CONFIG[b.priority]?.weight ?? 0) - (PRIORITY_CONFIG[a.priority]?.weight ?? 0);
  if (pw !== 0) return pw;
  return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
};

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ onOpenNewTaskModal }) => {
  const {
    tasks,
    subjects,
    selectedSubjectFilter,
    setSelectedSubjectFilter,
    focusedTaskId,
    setFocusedTaskId,
    updateTaskStatus,
    deleteTask,
    setEditingTaskId,
    setPomodoroState,
    setActiveTab,
  } = useAppStore();

  const [filterOpen, setFilterOpen] = useState(false);
  const taskCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Si venimos de tocar una notificación en pantalla, desplazar hacia la actividad y resaltarla
  useEffect(() => {
    if (!focusedTaskId) return;
    const timer = setTimeout(() => {
      const el = taskCardRefs.current[focusedTaskId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);

    const clearTimer = setTimeout(() => {
      setFocusedTaskId(null);
    }, 8000);

    return () => {
      clearTimeout(timer);
      clearTimeout(clearTimer);
    };
  }, [focusedTaskId, setFocusedTaskId]);

  // Filtrado de tareas
  const filteredTasks = selectedSubjectFilter
    ? tasks.filter((t) => t.subjectId === selectedSubjectFilter)
    : tasks;

  const activeSubject = subjects.find((s) => s.id === selectedSubjectFilter);
  const filterLabel = activeSubject ? activeSubject.name : 'Todas las asignaturas';

  // Mover estado de tarea
  const handleMoveStatus = (task: Task, newStatus: TaskStatus) => {
    updateTaskStatus(task.id, newStatus);
    if (newStatus === 'COMPLETED') {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#008779', '#00ADB5', '#10B981', '#F59E0B'],
      });
    }
  };

  // Vincular tarea al temporizador Pomodoro
  const handleStartFocus = (task: Task) => {
    setPomodoroState({
      activeTaskId: task.id,
      mode: 'work',
      timeLeft: 25 * 60,
      isRunning: true,
    });
    setActiveTab('pomodoro');
  };

  // Formato amigable de fecha de entrega
  const formatDue = (dateStr: string) => {
    const diff = new Date(dateStr).getTime() - Date.now();
    const days = Math.round(diff / (1000 * 60 * 60 * 24));
    if (days < 0) return { text: 'Vencida', urgent: true };
    if (days === 0) return { text: 'Vence hoy', urgent: true };
    if (days === 1) return { text: 'Vence mañana', urgent: true };
    return { text: `Vence en ${days} días`, urgent: false };
  };

  return (
    <div className="flex flex-col h-full space-y-4">

      {/* ── HEADER: Filtro + Nueva Tarea ── */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">

        {/* MOBILE: Dropdown compacto */}
        <div className="relative flex-1 min-w-0 md:hidden">
          <button
            onClick={() => setFilterOpen(!filterOpen)}
            className="w-full min-w-0 flex items-center justify-between gap-2 px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 shadow-sm active:scale-95 transition-all"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Filter className="w-4 h-4 text-focus-teal shrink-0" />
              <span className="truncate block">{filterLabel}</span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${filterOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Menú desplegable */}
          {filterOpen && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-50 overflow-hidden">
              <button
                onClick={() => { setSelectedSubjectFilter(null); setFilterOpen(false); }}
                className={`w-full text-left px-4 py-3 text-sm font-medium transition-colors ${
                  selectedSubjectFilter === null
                    ? 'bg-focus-teal/10 text-focus-teal'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                Todas las asignaturas
              </button>
              {subjects.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => { setSelectedSubjectFilter(sub.id); setFilterOpen(false); }}
                  className={`w-full text-left px-4 py-3 text-sm font-medium flex items-center gap-2 transition-colors border-t border-slate-100 dark:border-slate-700 ${
                    selectedSubjectFilter === sub.id
                      ? 'bg-focus-teal/10 text-focus-teal'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span className="truncate">{sub.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* DESKTOP: Chips horizontales */}
        <div className="hidden md:flex items-center gap-2 flex-wrap flex-1">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <button
            onClick={() => setSelectedSubjectFilter(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              selectedSubjectFilter === null
                ? 'bg-focus-teal text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Todas las asignaturas
          </button>
          {subjects.map((sub) => (
            <button
              key={sub.id}
              onClick={() => setSelectedSubjectFilter(sub.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                selectedSubjectFilter === sub.id
                  ? 'bg-focus-teal text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              <span>{sub.name}</span>
            </button>
          ))}
        </div>

        {/* Botón Nueva Tarea */}
        <button
          onClick={onOpenNewTaskModal}
          className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition-all shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Nueva Tarea</span>
          <span className="sm:hidden">Nueva</span>
        </button>
      </div>

      {/* ── COLUMNAS KANBAN ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 flex-1 items-start">
        {COLUMNS.map((col) => {
          const colTasks = filteredTasks
            .filter((t) => t.status === col.id)
            .slice()
            .sort(sortByPriorityAndDue);

          return (
            <div
              key={col.id}
              className={`flex flex-col ${col.colBg} border border-slate-200 dark:border-slate-700/60 rounded-2xl overflow-hidden min-h-[300px] shadow-sm`}
            >
              {/* ── Encabezado de Columna ── */}
              <div className={`${col.headerBg} px-4 py-3 flex items-center justify-between`}>
                <div className="flex items-center gap-2">
                  <span className={col.headerText}>{col.icon}</span>
                  <span className={`font-bold text-sm tracking-wide ${col.headerText}`}>
                    {col.title}
                  </span>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${col.badgeBg}`}>
                  {colTasks.length}
                </span>
              </div>

              {/* ── Lista de Tarjetas ── */}
              <div className="flex flex-col gap-3 p-3 flex-1 overflow-y-auto">
                {colTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-slate-400 text-xs text-center border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl mx-1 my-1">
                    <span className="text-2xl mb-1 opacity-40">📋</span>
                    <span>Sin tareas en esta etapa</span>
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const subject = subjects.find((s) => s.id === task.subjectId);
                    const priority = PRIORITY_CONFIG[task.priority];
                    const dueInfo = formatDue(task.dueDate);
                    const isFocused = focusedTaskId === task.id;

                    return (
                      <div
                        key={task.id}
                        ref={(el) => {
                          taskCardRefs.current[task.id] = el;
                        }}
                        onClick={() => {
                          if (isFocused) setFocusedTaskId(null);
                        }}
                        className={`bg-white dark:bg-slate-800/90 border rounded-xl transition-all flex flex-col gap-2.5 overflow-hidden ${
                          isFocused
                            ? 'border-focus-teal ring-2 ring-focus-teal shadow-lg shadow-teal-500/25 scale-[1.01]'
                            : `${priority.cardBorder} shadow-sm hover:shadow-md`
                        }`}
                      >
                        {/* Barra de acento superior (rojo para urgente, ámbar para alta, o color de columna) */}
                        <div
                          className={`h-1.5 w-full ${
                            isFocused
                              ? 'bg-focus-teal'
                              : task.priority === 'URGENT' && col.id !== 'COMPLETED'
                                ? 'bg-rose-500'
                                : task.priority === 'HIGH' && col.id !== 'COMPLETED'
                                  ? 'bg-amber-500'
                                  : col.accentBar
                          } rounded-t-xl`}
                        />

                        <div className="px-3.5 pb-3 flex flex-col gap-2.5">
                          {isFocused && (
                            <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-teal-500/15 text-focus-teal dark:text-teal-300 text-[11px] font-bold">
                              <span>📍 Actividad abierta desde la notificación</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFocusedTaskId(null);
                                }}
                                className="underline text-[10px]"
                              >
                                OK
                              </button>
                            </div>
                          )}

                          {/* Cabecera: Materia, Profesor y Prioridad */}
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-1 text-[11px]">
                              {subject ? (
                                <span
                                  className="px-2 py-0.5 rounded-md font-bold truncate max-w-[175px]"
                                  style={{
                                    backgroundColor: `${subject.color}15`,
                                    color: subject.color,
                                    border: `1px solid ${subject.color}30`,
                                  }}
                                >
                                  📚 {subject.name}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md font-semibold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                  📚 General
                                </span>
                              )}
                              <span className={`px-2 py-0.5 rounded-md font-semibold ml-auto ${priority.bg} ${priority.text}`}>
                                {priority.label}
                              </span>
                            </div>

                            {subject && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-medium px-1">
                                <User className="w-3 h-3 text-focus-teal shrink-0" />
                                <span className="truncate">
                                  Prof. {subject.professorName || 'No especificado'}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Título y Descripción */}
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {task.title}
                            </h4>
                            {task.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            )}
                          </div>

                          {/* Vencimiento & Pomodoros */}
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                            <div
                              className={`flex items-center gap-1 font-medium ${
                                dueInfo.urgent ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                              }`}
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>{dueInfo.text}</span>
                            </div>

                            <button
                              onClick={() => handleStartFocus(task)}
                              title="Iniciar bloque de enfoque (Pomodoro)"
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-teal-50 dark:hover:bg-teal-950/60 text-slate-600 dark:text-slate-300 hover:text-focus-teal transition"
                            >
                              <Flame className="w-3.5 h-3.5 text-amber-500" />
                              <span className="font-semibold text-[11px]">
                                {task.completedPomodoros}/{task.estimatedPomodoros}
                              </span>
                            </button>
                          </div>

                          {/* Controles de Flujo */}
                          <div className="flex items-center justify-between pt-0.5">
                            <div className="flex items-center gap-1">
                              {col.id !== 'TODO' && (
                                <button
                                  onClick={() => {
                                    const prevMap: Record<TaskStatus, TaskStatus> = {
                                      TODO: 'TODO',
                                      IN_PROGRESS: 'TODO',
                                      REVIEW: 'IN_PROGRESS',
                                      COMPLETED: 'REVIEW',
                                    };
                                    handleMoveStatus(task, prevMap[col.id]);
                                  }}
                                  title="Mover a etapa anterior"
                                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {col.id !== 'COMPLETED' && (
                                <button
                                  onClick={() => {
                                    const nextMap: Record<TaskStatus, TaskStatus> = {
                                      TODO: 'IN_PROGRESS',
                                      IN_PROGRESS: 'REVIEW',
                                      REVIEW: 'COMPLETED',
                                      COMPLETED: 'COMPLETED',
                                    };
                                    handleMoveStatus(task, nextMap[col.id]);
                                  }}
                                  title="Avanzar etapa"
                                  className="p-1.5 text-slate-400 hover:text-focus-teal dark:hover:text-teal-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setEditingTaskId(task.id)}
                                className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-focus-teal dark:text-slate-400 dark:hover:text-teal-400 transition px-2 py-1 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/40"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Editar</span>
                              </button>
                              <button
                                onClick={() => deleteTask(task.id)}
                                className="text-[11px] text-slate-400 hover:text-rose-500 transition px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default KanbanBoard;
