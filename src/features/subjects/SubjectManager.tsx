import React, { useState } from 'react';
import {
  Plus,
  BookOpen,
  GraduationCap,
  Trash2,
  Pencil,
  Check,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Subject } from '../../types';

const COLOR_OPTIONS = [
  '#008779', // Focus Teal
  '#00ADB5', // Focus Cyan
  '#0284C7', // Azul Cielo
  '#2563EB', // Azul Real
  '#7C3AED', // Violeta
  '#EC4899', // Magenta
  '#E11D48', // Carmesí
  '#D97706', // Ámbar
  '#10B981', // Esmeralda
];

export const SubjectManager: React.FC = () => {
  const {
    subjects,
    tasks,
    addSubject,
    updateSubject,
    deleteSubject,
    setSelectedSubjectFilter,
    setActiveTab,
  } = useAppStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [professorName, setProfessorName] = useState('');
  const [color, setColor] = useState(COLOR_OPTIONS[0]);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const subjectToDelete = subjects.find((s) => s.id === confirmDeleteId);
  const tasksToDeleteCount = tasks.filter((t) => t.subjectId === confirmDeleteId).length;

  const openCreateModal = () => {
    setEditingSubject(null);
    setName('');
    setCode('');
    setProfessorName('');
    setColor(COLOR_OPTIONS[subjects.length % COLOR_OPTIONS.length]);
    setIsModalOpen(true);
  };

  const openEditModal = (sub: Subject) => {
    setEditingSubject(sub);
    setName(sub.name);
    setCode(sub.code || '');
    setProfessorName(sub.professorName || '');
    setColor(sub.color || COLOR_OPTIONS[0]);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const payload = {
      name: name.trim(),
      code: code.trim() || 'ACAD-01',
      professorName: professorName.trim() || 'Docente Asignado',
      color,
    };

    if (editingSubject) {
      updateSubject(editingSubject.id, payload);
    } else {
      addSubject(payload);
    }

    setName('');
    setCode('');
    setProfessorName('');
    setEditingSubject(null);
    setIsModalOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteId) return;
    deleteSubject(confirmDeleteId);
    setConfirmDeleteId(null);
  };

  const handleGoToSubjectTasks = (subjectId: string) => {
    setSelectedSubjectFilter(subjectId);
    setActiveTab('kanban');
  };

  return (
    <div className="flex flex-col space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-slate-900/90 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-focus-teal block">
            Plan de Estudios
          </span>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
            Mis Asignaturas ({subjects.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Gestiona tus materias, docentes y consulta el avance de tus entregas.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="flex shrink-0 items-center justify-center space-x-2 px-4 py-2.5 bg-gradient-to-r from-focus-teal to-focus-cyan text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-teal-500/20 hover:from-teal-700 hover:to-cyan-600 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Asignatura</span>
        </button>
      </div>

      {/* Lista de Tarjetas de Asignaturas */}
      {subjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 bg-white dark:bg-slate-900/80 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
          <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-3" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-1">
            Aún no has registrado asignaturas
          </h3>
          <p className="text-xs text-slate-400 mb-4 max-w-sm">
            Registra tus materias del semestre para asociarlas a tus entregas, alarmas y cuadernos.
          </p>
          <button
            onClick={openCreateModal}
            className="px-5 py-2.5 bg-focus-teal text-white font-bold text-xs rounded-xl shadow-md active:scale-95 transition"
          >
            + Registrar primera asignatura
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((sub) => {
            const subjectTasks = tasks.filter((t) => t.subjectId === sub.id);
            const completedCount = subjectTasks.filter((t) => t.status === 'COMPLETED').length;
            const pendingCount = subjectTasks.length - completedCount;
            const progressPct =
              subjectTasks.length > 0 ? Math.round((completedCount / subjectTasks.length) * 100) : 0;

            return (
              <div
                key={sub.id}
                className="group relative bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                {/* Franja superior con el color de la materia */}
                <div
                  className="h-2 w-full"
                  style={{
                    background: `linear-gradient(90deg, ${sub.color} 0%, ${sub.color}bb 100%)`,
                  }}
                />

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    {/* Fila superior: Código + Botones Editar / Eliminar */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-lg tracking-wide"
                        style={{
                          backgroundColor: `${sub.color}18`,
                          color: sub.color,
                          border: `1px solid ${sub.color}35`,
                        }}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span>{sub.code || 'ACAD'}</span>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(sub)}
                          className="p-2 text-slate-400 hover:text-focus-teal dark:hover:text-teal-300 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 transition active:scale-95"
                          title="Editar asignatura"
                          aria-label="Editar asignatura"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sub.id)}
                          className="p-2 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition active:scale-95"
                          title="Eliminar asignatura"
                          aria-label="Eliminar asignatura"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Nombre de la materia */}
                    <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug mb-2.5">
                      {sub.name}
                    </h3>

                    {/* Tarjeta de Profesor */}
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/60">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${sub.color}20`, color: sub.color }}
                      >
                        <GraduationCap className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block leading-none">
                          Profesor(a)
                        </span>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate block mt-0.5">
                          {sub.professorName || 'No especificado'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Barra de avance y métricas de entregas */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 space-y-2.5">
                    {subjectTasks.length > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-400">Avance de entregas</span>
                          <span className="font-extrabold" style={{ color: sub.color }}>
                            {progressPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${progressPct}%`, backgroundColor: sub.color }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{pendingCount} pend.</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{completedCount} listas</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleGoToSubjectTasks(sub.id)}
                        className="inline-flex items-center gap-1 text-xs font-bold hover:underline transition"
                        style={{ color: sub.color }}
                      >
                        <span>{subjectTasks.length} totales</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal para Crear / Editar Asignatura */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: color }} />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {editingSubject ? 'Editar Asignatura' : 'Registrar Nueva Asignatura'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Nombre de la Materia *
                </label>
                <input
                  autoFocus
                  type="text"
                  required
                  placeholder="Ej. Arquitectura de Software..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm outline-none focus:ring-2 focus:ring-focus-teal"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Código / Grupo
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. IS-501"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm outline-none focus:ring-2 focus:ring-focus-teal"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Profesor(a)
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre del docente"
                    value={professorName}
                    onChange={(e) => setProfessorName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm outline-none focus:ring-2 focus:ring-focus-teal"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Color Identificador
                </label>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setColor(c)}
                      className={`w-8 h-8 rounded-full transition-transform flex items-center justify-center ${
                        color === c
                          ? 'scale-110 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900'
                          : 'hover:scale-105 opacity-85'
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {color === c && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
                >
                  {editingSubject ? 'Guardar Cambios' : 'Guardar Asignatura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmación antes de Eliminar Asignatura */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-sm p-6 text-center">
            <div className="flex items-center justify-center w-14 h-14 mx-auto mb-4 rounded-full bg-rose-100 dark:bg-rose-950/60 border-2 border-rose-200 dark:border-rose-800">
              <AlertTriangle className="w-7 h-7 text-rose-600 dark:text-rose-400" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mb-1">
              ¿Eliminar asignatura?
            </h3>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2">
              "{subjectToDelete?.name}"
            </p>
            {tasksToDeleteCount > 0 ? (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold mb-5">
                ⚠️ También se eliminarán {tasksToDeleteCount}{' '}
                {tasksToDeleteCount === 1 ? 'actividad asociada' : 'actividades asociadas'}.
              </p>
            ) : (
              <p className="text-xs text-slate-400 mb-5">
                Esta asignatura no tiene actividades registradas.
              </p>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl transition active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition active:scale-95"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubjectManager;
