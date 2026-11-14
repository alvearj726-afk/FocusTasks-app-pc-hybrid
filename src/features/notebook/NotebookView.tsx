import React, { useState } from 'react';
import {
  Plus,
  Bookmark,
  FileText,
  ChevronRight,
  ChevronLeft,
  Trash2,
  AlertTriangle,
  BookOpen,
  Pencil,
  Clock,
  GraduationCap,
  X,
  Check,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { NotebookEditor, NoteData } from '../../components/notebook/NotebookEditor';
import { Notebook } from '../../types';

// Pantallas de navegación para mobile
type MobileScreen = 'notebooks' | 'notes' | 'editor';

const NOTEBOOK_COLORS = [
  '#008779', // Focus Teal
  '#00ADB5', // Focus Cyan
  '#2563EB', // Azul Real
  '#7C3AED', // Violeta
  '#DB2777', // Magenta
  '#E11D48', // Carmesí
  '#D97706', // Ámbar
  '#059669', // Esmeralda
];

const stripHtmlPreview = (html: string): string => {
  if (!html) return 'Apunte en blanco — toca para empezar a escribir...';
  const text = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text || 'Apunte con elementos visuales o imágenes...';
};

const formatNoteDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const NotebookView: React.FC = () => {
  const {
    notebooks,
    notes,
    subjects,
    activeNotebookId,
    activeNoteId,
    setActiveNotebookId,
    setActiveNoteId,
    addNotebook,
    updateNotebook,
    addNote,
    updateNote,
    deleteNote,
    deleteNotebook,
  } = useAppStore();

  // Modal de Crear / Editar Cuaderno
  const [isNotebookModalOpen, setIsNotebookModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [notebookTitle, setNotebookTitle] = useState('');
  const [notebookColor, setNotebookColor] = useState(NOTEBOOK_COLORS[0]);
  const [notebookSubjectId, setNotebookSubjectId] = useState<string>('');

  // Modal de Eliminar Cuaderno
  const [confirmDeleteNotebookId, setConfirmDeleteNotebookId] = useState<string | null>(null);

  // Edición rápida del título de un apunte
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteTitle, setEditingNoteTitle] = useState('');

  // Navegación de pantallas en mobile: 'notebooks' | 'notes' | 'editor'
  // Si ya hay un apunte activo en memoria (por ejemplo al volver de la cámara o al recargar), abrir directo el editor
  const [mobileScreen, setMobileScreen] = useState<MobileScreen>(() => {
    return activeNoteId ? 'editor' : activeNotebookId ? 'notes' : 'notebooks';
  });

  const currentNotebook = notebooks.find((nb) => nb.id === activeNotebookId) || notebooks[0];
  const currentNotes = notes.filter((n) => n.notebookId === (currentNotebook?.id || ''));
  const currentNote =
    currentNotes.find((n) => n.id === activeNoteId) ||
    (currentNotes.length > 0 ? currentNotes[0] : null);
  const subject = subjects.find((s) => s.id === currentNotebook?.subjectId);

  const notebookToDelete = notebooks.find((nb) => nb.id === confirmDeleteNotebookId);
  const notesToDeleteCount = notes.filter((n) => n.notebookId === confirmDeleteNotebookId).length;

  const openCreateNotebookModal = () => {
    setEditingNotebook(null);
    setNotebookTitle('');
    setNotebookColor(NOTEBOOK_COLORS[notebooks.length % NOTEBOOK_COLORS.length]);
    setNotebookSubjectId('');
    setIsNotebookModalOpen(true);
  };

  const openEditNotebookModal = (nb: Notebook, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingNotebook(nb);
    setNotebookTitle(nb.title);
    setNotebookColor(nb.color || NOTEBOOK_COLORS[0]);
    setNotebookSubjectId(nb.subjectId || '');
    setIsNotebookModalOpen(true);
  };

  const handleSaveNotebookForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = notebookTitle.trim();
    if (!cleanTitle) return;

    const chosenSub = subjects.find((s) => s.id === notebookSubjectId);
    const finalColor = notebookColor || chosenSub?.color || '#008779';

    if (editingNotebook) {
      updateNotebook(editingNotebook.id, {
        title: cleanTitle,
        color: finalColor,
        subjectId: notebookSubjectId || undefined,
      });
    } else {
      const id = addNotebook({
        title: cleanTitle,
        color: finalColor,
        description: '',
        subjectId: notebookSubjectId || undefined,
      });
      setActiveNotebookId(id);
      setActiveNoteId(null);
      setMobileScreen('notes');
    }

    setIsNotebookModalOpen(false);
    setEditingNotebook(null);
    setNotebookTitle('');
  };

  const handleConfirmDeleteNotebook = () => {
    if (!confirmDeleteNotebookId) return;
    deleteNotebook(confirmDeleteNotebookId);
    setConfirmDeleteNotebookId(null);
    setMobileScreen('notebooks');
  };

  const handleCreateNote = () => {
    if (!currentNotebook) return;
    const todayStr = new Date().toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const newId = addNote({
      notebookId: currentNotebook.id,
      title: `Apunte ${todayStr}`,
      contentHtml: '',
      tags: [],
      isPinned: false,
    });
    setActiveNoteId(newId);
    setMobileScreen('editor');
  };

  const handleStartRenameNote = (noteId: string, currentTitle: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingNoteId(noteId);
    setEditingNoteTitle(currentTitle);
  };

  const handleConfirmRenameNote = async (noteId: string, e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.stopPropagation();
    const clean = editingNoteTitle.trim();
    if (clean) {
      await updateNote(noteId, { title: clean });
    }
    setEditingNoteId(null);
    setEditingNoteTitle('');
  };

  const handleSaveNote = async (updatedData: NoteData): Promise<boolean> => {
    if (!currentNote) return false;
    return await updateNote(currentNote.id, {
      title: updatedData.title,
      contentHtml: updatedData.contentHtml,
    });
  };

  const handleDeleteNote = (noteId: string) => {
    deleteNote(noteId);
    const remaining = currentNotes.filter((n) => n.id !== noteId);
    setActiveNoteId(remaining.length > 0 ? remaining[0].id : null);
    if (remaining.length === 0) setMobileScreen('notes');
  };

  const handleSelectNotebook = (nbId: string) => {
    setActiveNotebookId(nbId);
    setMobileScreen('notes');
  };

  const handleSelectNote = (noteId: string) => {
    if (editingNoteId === noteId) return;
    setActiveNoteId(noteId);
    setMobileScreen('editor');
  };

  // ─── MODAL CREAR / EDITAR CUADERNO ──────────────────────────────────────────
  const NotebookFormModal = () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-full shadow-sm"
              style={{ backgroundColor: notebookColor }}
            />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {editingNotebook ? 'Editar Cuaderno' : 'Nuevo Cuaderno'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsNotebookModalOpen(false)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveNotebookForm} className="p-6 space-y-4">
          {/* Vista previa mini de la portada del cuaderno */}
          <div className="flex items-center justify-center py-2">
            <div
              className="relative w-36 h-24 rounded-r-2xl rounded-l-md shadow-lg flex flex-col justify-between p-3 text-white overflow-hidden transition-colors"
              style={{
                background: `linear-gradient(135deg, ${notebookColor} 0%, ${notebookColor}dd 100%)`,
              }}
            >
              {/* Lomo y anillos del cuaderno */}
              <div className="absolute left-0 top-0 bottom-0 w-3.5 bg-black/25 flex flex-col justify-evenly items-center py-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="w-2 h-1 rounded-full bg-white/70" />
                ))}
              </div>
              <div className="pl-3">
                <span className="text-[9px] uppercase tracking-widest opacity-80 font-bold block">
                  Cuaderno
                </span>
                <p className="text-xs font-extrabold leading-tight line-clamp-2 mt-0.5">
                  {notebookTitle.trim() || 'Título del cuaderno'}
                </p>
              </div>
              <div className="pl-3 flex items-center justify-between text-[9px] opacity-85 font-semibold">
                <span>FocusTasks</span>
                <BookOpen className="w-3 h-3" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Nombre del Cuaderno *
            </label>
            <input
              autoFocus
              type="text"
              required
              placeholder="Ej. Redes y Telecomunicaciones, Cálculo..."
              value={notebookTitle}
              onChange={(e) => setNotebookTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal"
            />
          </div>

          {subjects.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Vincular a Materia (Opcional)
              </label>
              <select
                value={notebookSubjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setNotebookSubjectId(id);
                  const found = subjects.find((s) => s.id === id);
                  if (found?.color) setNotebookColor(found.color);
                }}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-focus-teal"
              >
                <option value="">— Sin materia específica —</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.professorName ? ` (Prof. ${s.professorName})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
              Color de la Portada
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              {NOTEBOOK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNotebookColor(c)}
                  className={`w-8 h-8 rounded-full transition-transform flex items-center justify-center ${
                    notebookColor === c
                      ? 'scale-110 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900'
                      : 'hover:scale-105 opacity-85'
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {notebookColor === c && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsNotebookModalOpen(false)}
              className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!notebookTitle.trim()}
              className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 disabled:opacity-50 rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
            >
              {editingNotebook ? 'Guardar Cambios' : 'Crear Cuaderno'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  // ─── MODAL CONFIRMACIÓN ELIMINAR ────────────────────────────────────────────
  const DeleteModal = () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-sm p-6">
        <div className="flex items-center justify-center w-14 h-14 mx-auto mb-4 rounded-full bg-rose-100 dark:bg-rose-950/60 border-2 border-rose-200 dark:border-rose-800">
          <AlertTriangle className="w-7 h-7 text-rose-600 dark:text-rose-400" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white text-center mb-1">
          ¿Eliminar cuaderno?
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center mb-1">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            "{notebookToDelete?.title}"
          </span>
        </p>
        {notesToDeleteCount > 0 ? (
          <p className="text-xs text-rose-600 dark:text-rose-400 text-center font-semibold mb-4">
            ⚠️ Se eliminarán {notesToDeleteCount}{' '}
            {notesToDeleteCount === 1 ? 'apunte' : 'apuntes'}. No se puede deshacer.
          </p>
        ) : (
          <p className="text-xs text-slate-400 text-center mb-4">
            Este cuaderno está vacío. No se puede deshacer.
          </p>
        )}
        <div className="flex gap-3">
          <button
            onClick={() => setConfirmDeleteNotebookId(null)}
            className="flex-1 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl transition active:scale-95"
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirmDeleteNotebook}
            className="flex-1 py-3 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition active:scale-95"
          >
            Sí, eliminar
          </button>
        </div>
      </div>
    </div>
  );

  // ─── PANTALLA MÓVIL: ESTANTERÍA DE CUADERNOS REALES ─────────────────────────
  const NotebooksScreen = () => (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-focus-teal block">
            Biblioteca Académica
          </span>
          <h2 className="text-base font-black text-slate-900 dark:text-white">Mis Cuadernos</h2>
        </div>
        <button
          onClick={openCreateNotebookModal}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-focus-teal to-focus-cyan text-white text-xs font-bold rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Cuaderno</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {notebooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-16 text-center px-6">
            <BookOpen className="w-14 h-14 text-slate-200 dark:text-slate-700 mb-3" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300 mb-1">
              Aún no tienes cuadernos creados
            </p>
            <p className="text-xs text-slate-400 mb-5">
              Crea un cuaderno por cada asignatura para organizar tus apuntes de clase.
            </p>
            <button
              onClick={openCreateNotebookModal}
              className="px-5 py-2.5 bg-focus-teal text-white font-bold text-xs rounded-xl shadow-md active:scale-95 transition"
            >
              + Crear mi primer cuaderno
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {notebooks.map((nb) => {
              const nbNotes = notes.filter((n) => n.notebookId === nb.id);
              const nbSubject = subjects.find((s) => s.id === nb.subjectId);
              const coverColor = nb.color || nbSubject?.color || '#008779';
              const isSelected = currentNotebook?.id === nb.id;

              return (
                <div
                  key={nb.id}
                  onClick={() => handleSelectNotebook(nb.id)}
                  className={`group relative flex rounded-2xl overflow-hidden border transition-all cursor-pointer active:scale-[0.99] ${
                    isSelected
                      ? 'bg-teal-50/40 dark:bg-slate-800/90 border-focus-teal ring-1 ring-focus-teal/40 shadow-md'
                      : 'bg-white dark:bg-slate-800/70 border-slate-200/90 dark:border-slate-700/70 hover:shadow-md'
                  }`}
                >
                  {/* Lomo físico del cuaderno con anillos de espiral */}
                  <div
                    className="w-6 shrink-0 flex flex-col justify-evenly items-center py-2 relative"
                    style={{
                      background: `linear-gradient(180deg, ${coverColor} 0%, ${coverColor}cc 100%)`,
                    }}
                  >
                    {[0, 1, 2, 3, 4].map((ring) => (
                      <span
                        key={ring}
                        className="w-3 h-1.5 rounded-full bg-slate-900/35 dark:bg-black/50 border border-white/40 shadow-inner"
                      />
                    ))}
                  </div>

                  {/* Portada del cuaderno */}
                  <div className="flex-1 p-3.5 min-w-0 flex flex-col justify-between gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {/* Etiqueta tipo sticker de cuaderno */}
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider mb-1"
                          style={{
                            backgroundColor: `${coverColor}18`,
                            color: coverColor,
                          }}
                        >
                          <BookOpen className="w-3 h-3 shrink-0" />
                          <span className="truncate max-w-[180px]">
                            {nbSubject ? nbSubject.name : 'Cuaderno de Apuntes'}
                          </span>
                        </div>

                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                          {nb.title}
                        </h3>

                        {nbSubject?.professorName && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <GraduationCap className="w-3 h-3 shrink-0 text-focus-teal" />
                            <span>Prof. {nbSubject.professorName}</span>
                          </p>
                        )}
                      </div>

                      {/* Cinta marcapáginas superior */}
                      <Bookmark
                        className="w-4 h-4 shrink-0 -mt-1"
                        style={{ color: coverColor, fill: `${coverColor}35` }}
                      />
                    </div>

                    {/* Pie del cuaderno: cantidad de hojas + acciones Editar / Eliminar */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700/60">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                        <FileText className="w-3.5 h-3.5" style={{ color: coverColor }} />
                        <span>
                          {nbNotes.length} {nbNotes.length === 1 ? 'hoja de apunte' : 'hojas de apuntes'}
                        </span>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => openEditNotebookModal(nb, e)}
                          title="Editar cuaderno"
                          aria-label="Editar cuaderno"
                          className="p-2 text-slate-400 hover:text-focus-teal dark:hover:text-teal-300 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-950/40 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteNotebookId(nb.id);
                          }}
                          title="Eliminar cuaderno"
                          aria-label="Eliminar cuaderno"
                          className="p-2 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // ─── PANTALLA MÓVIL: HOJAS DE APUNTES DEL CUADERNO ──────────────────────────
  const NotesScreen = () => {
    const coverColor = currentNotebook?.color || subject?.color || '#008779';
    return (
      <div className="flex flex-col h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        {/* Cabecera estilo portada del cuaderno abierto */}
        <div
          className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
          style={{
            background: `linear-gradient(90deg, ${coverColor}18 0%, transparent 100%)`,
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              onClick={() => setMobileScreen('notebooks')}
              className="p-2 hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl transition text-slate-600 dark:text-slate-300 shrink-0"
              aria-label="Volver a cuadernos"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
              <span
                className="text-[10px] font-extrabold uppercase tracking-wider block truncate"
                style={{ color: coverColor }}
              >
                {subject ? subject.name : 'Cuaderno'}
              </span>
              <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                {currentNotebook?.title || 'Cuaderno'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {currentNotebook && (
              <button
                type="button"
                onClick={(e) => openEditNotebookModal(currentNotebook, e)}
                title="Editar cuaderno"
                className="p-2 text-slate-500 hover:text-focus-teal dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={handleCreateNote}
              className="flex items-center gap-1 px-3.5 py-2 bg-gradient-to-r from-focus-teal to-focus-cyan text-white text-xs font-bold rounded-xl shadow-md shadow-teal-500/20 active:scale-95 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo Apunte</span>
            </button>
          </div>
        </div>

        {/* Lista de hojas de apuntes */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {currentNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-16 text-center px-6">
              <FileText className="w-12 h-12 text-slate-200 dark:text-slate-700 mb-3" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300 mb-1">
                Este cuaderno aún no tiene apuntes
              </p>
              <p className="text-xs text-slate-400 mb-5">
                Agrega tu primera hoja de apuntes para esta asignatura.
              </p>
              <button
                onClick={handleCreateNote}
                className="px-5 py-2.5 bg-focus-teal text-white font-bold text-xs rounded-xl shadow-md active:scale-95 transition"
              >
                + Crear primer apunte
              </button>
            </div>
          ) : (
            currentNotes.map((note, idx) => {
              const isActive = currentNote?.id === note.id;
              const isRenaming = editingNoteId === note.id;
              const preview = stripHtmlPreview(note.contentHtml);

              return (
                <div
                  key={note.id}
                  onClick={() => handleSelectNote(note.id)}
                  className={`relative rounded-2xl border p-3.5 transition-all cursor-pointer overflow-hidden ${
                    isActive
                      ? 'bg-amber-50/40 dark:bg-slate-800/90 border-focus-teal shadow-sm'
                      : 'bg-amber-50/20 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/70 hover:border-focus-teal/50'
                  }`}
                >
                  {/* Margen izquierdo rojo/teal estilo hoja de cuaderno rayada */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1.5"
                    style={{ backgroundColor: coverColor }}
                  />

                  <div className="pl-2.5 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          Hoja #{currentNotes.length - idx} • {formatNoteDate(note.updatedAt)}
                        </span>

                        {isRenaming ? (
                          <form
                            onSubmit={(e) => void handleConfirmRenameNote(note.id, e)}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1.5 mt-1"
                          >
                            <input
                              autoFocus
                              type="text"
                              value={editingNoteTitle}
                              onChange={(e) => setEditingNoteTitle(e.target.value)}
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs font-bold rounded-lg border border-focus-teal bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                            />
                            <button
                              type="submit"
                              className="p-1.5 rounded-lg bg-focus-teal text-white"
                              title="Guardar nombre"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                            {note.title || 'Apunte sin título'}
                          </h4>
                        )}
                      </div>

                      {!isRenaming && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleStartRenameNote(note.id, note.title, e)}
                            title="Renombrar apunte"
                            className="p-1.5 text-slate-400 hover:text-focus-teal dark:hover:text-teal-300 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/40 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteNote(note.id);
                            }}
                            title="Eliminar apunte"
                            className="p-1.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                        </div>
                      )}
                    </div>

                    {/* Extracto con renglones sutiles */}
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed border-t border-dashed border-slate-200/80 dark:border-slate-700/60 pt-1.5">
                      {preview}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  // ─── PANTALLA: EDITOR ────────────────────────────────────────────────────────
  const EditorScreen = () => (
    <div className="flex flex-col h-full">
      {/* Barra de regreso en mobile */}
      <div className="flex items-center justify-between gap-2 px-1 pb-2 lg:hidden">
        <button
          onClick={() => setMobileScreen('notes')}
          className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl active:scale-95 transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Hojas del cuaderno</span>
        </button>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
          📓 {currentNotebook?.title}
        </span>
      </div>

      <div key={`editor-panel-${currentNotebook?.id ?? 'none'}`} className="flex-1 overflow-hidden">
        {currentNote ? (
          <NotebookEditor
            key={currentNote.id}
            initialNote={{
              id: currentNote.id,
              notebookId: currentNotebook?.id || '',
              notebookTitle: currentNotebook?.title || 'Cuaderno FocusTasks',
              subjectName: subject?.name || '',
              subjectColor: subject?.color || currentNotebook?.color || '#008779',
              title: currentNote.title,
              contentHtml: currentNote.contentHtml,
              tags: currentNote.tags,
              lastSaved: new Date(currentNote.updatedAt),
            }}
            onSave={handleSaveNote}
          />
        ) : (
          <div className="flex flex-col items-center justify-center h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center">
            <div
              className="w-16 h-16 rounded-3xl flex items-center justify-center mb-4"
              style={{
                backgroundColor: `${currentNotebook?.color || '#008779'}20`,
                border: `2px solid ${currentNotebook?.color || '#008779'}40`,
              }}
            >
              <Bookmark className="w-8 h-8" style={{ color: currentNotebook?.color }} />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              {currentNotebook?.title}
            </h3>
            <p className="text-xs text-slate-400 mb-5">Este cuaderno no tiene apuntes aún.</p>
            <button
              onClick={handleCreateNote}
              className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-focus-teal to-focus-cyan text-white font-bold text-xs rounded-xl active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Crear Primer Apunte</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // ─── LAYOUT DESKTOP (lg+): panel lateral con cuadernos + hojas + editor ─────
  const DesktopLayout = () => (
    <div className="hidden lg:flex flex-row h-full gap-4">
      {/* Panel lateral */}
      <div className="w-80 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm shrink-0 overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            📓 Mis Cuadernos
          </span>
          <button
            onClick={openCreateNotebookModal}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-focus-teal/10 text-focus-teal hover:bg-focus-teal hover:text-white rounded-lg transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo</span>
          </button>
        </div>

        <div className="flex flex-col space-y-2 mb-4 overflow-y-auto max-h-60 pr-0.5">
          {notebooks.map((nb) => {
            const nbNotes = notes.filter((n) => n.notebookId === nb.id);
            const nbSubject = subjects.find((s) => s.id === nb.subjectId);
            const coverColor = nb.color || nbSubject?.color || '#008779';
            const isSelected = currentNotebook?.id === nb.id;
            return (
              <div
                key={nb.id}
                onClick={() => setActiveNotebookId(nb.id)}
                className={`group relative flex items-center rounded-xl overflow-hidden border transition cursor-pointer ${
                  isSelected
                    ? 'bg-teal-50/70 dark:bg-teal-950/40 border-focus-teal shadow-sm'
                    : 'bg-slate-50/60 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {/* Lomo mini con anillos */}
                <div
                  className="w-3 self-stretch shrink-0 flex flex-col justify-evenly items-center py-1"
                  style={{ backgroundColor: coverColor }}
                >
                  {[0, 1, 2].map((r) => (
                    <span key={r} className="w-1.5 h-1 rounded-full bg-black/35" />
                  ))}
                </div>

                <div className="flex-1 min-w-0 px-2.5 py-2 flex items-center justify-between gap-1">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-extrabold truncate ${
                        isSelected
                          ? 'text-focus-teal dark:text-teal-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {nb.title}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {nbNotes.length} {nbNotes.length === 1 ? 'apunte' : 'apuntes'}
                      {nbSubject ? ` • ${nbSubject.name}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => openEditNotebookModal(nb, e)}
                      title="Editar cuaderno"
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-focus-teal rounded transition"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteNotebookId(nb.id);
                      }}
                      title="Eliminar cuaderno"
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 rounded transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {notebooks.length === 0 && (
            <div className="text-center py-6 text-xs text-slate-400">
              No tienes cuadernos.{' '}
              <button
                onClick={openCreateNotebookModal}
                className="text-focus-teal hover:underline font-semibold"
              >
                Crear uno
              </button>
            </div>
          )}
        </div>

        <div className="w-full h-[1px] bg-slate-200 dark:bg-slate-800 my-2" />

        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            📄 Hojas de Apuntes ({currentNotes.length})
          </span>
          {currentNotebook && (
            <button
              onClick={handleCreateNote}
              className="flex items-center space-x-1 px-2.5 py-1 text-xs font-bold text-focus-teal hover:bg-teal-50 dark:hover:bg-slate-800 rounded-lg transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Hoja</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {currentNotes.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No hay apuntes en este cuaderno.
            </div>
          ) : (
            currentNotes.map((note) => {
              const isActive = currentNote?.id === note.id;
              const isRenaming = editingNoteId === note.id;
              const preview = stripHtmlPreview(note.contentHtml);
              return (
                <div
                  key={note.id}
                  onClick={() => handleSelectNote(note.id)}
                  className={`group relative rounded-xl p-2.5 cursor-pointer text-xs border transition overflow-hidden ${
                    isActive
                      ? 'bg-focus-teal/10 dark:bg-teal-900/30 text-focus-teal dark:text-teal-300 border-focus-teal/40 font-bold'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1"
                    style={{ backgroundColor: currentNotebook?.color || '#008779' }}
                  />
                  <div className="pl-2 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => void handleConfirmRenameNote(note.id, e)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 flex-1 min-w-0"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={editingNoteTitle}
                            onChange={(e) => setEditingNoteTitle(e.target.value)}
                            className="flex-1 min-w-0 px-2 py-0.5 text-xs font-bold rounded border border-focus-teal bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                          />
                          <button type="submit" className="p-1 rounded bg-focus-teal text-white">
                            <Check className="w-3 h-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <span className="truncate font-bold">
                            {note.title || 'Apunte sin título'}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartRenameNote(note.id, note.title, e)}
                              title="Renombrar apunte"
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-focus-teal rounded transition"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteNote(note.id);
                              }}
                              title="Eliminar apunte"
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 rounded transition"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] font-normal text-slate-400 line-clamp-1">
                      {preview}
                    </p>
                    <span className="text-[10px] font-normal text-slate-400 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      {formatNoteDate(note.updatedAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Editor desktop */}
      <div
        key={`editor-panel-${currentNotebook?.id ?? 'none'}`}
        className="flex-1 flex flex-col h-full overflow-hidden"
      >
        {currentNote ? (
          <NotebookEditor
            key={currentNote.id}
            initialNote={{
              id: currentNote.id,
              notebookId: currentNotebook?.id || '',
              notebookTitle: currentNotebook?.title || 'Cuaderno FocusTasks',
              subjectName: subject?.name || '',
              subjectColor: subject?.color || currentNotebook?.color || '#008779',
              title: currentNote.title,
              contentHtml: currentNote.contentHtml,
              tags: currentNote.tags,
              lastSaved: new Date(currentNote.updatedAt),
            }}
            onSave={handleSaveNote}
          />
        ) : notebooks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center shadow-sm">
            <Bookmark className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-3" />
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              Sin cuadernos
            </h3>
            <button
              onClick={openCreateNotebookModal}
              className="mt-4 px-6 py-3 bg-gradient-to-r from-focus-teal to-focus-cyan text-white font-bold text-xs rounded-xl active:scale-95 transition"
            >
              Crear primer cuaderno
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center h-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center shadow-sm">
            <div
              className="w-16 h-16 rounded-3xl flex items-center justify-center mb-4"
              style={{
                backgroundColor: `${currentNotebook?.color || '#008779'}20`,
                border: `2px solid ${currentNotebook?.color || '#008779'}40`,
              }}
            >
              <Bookmark className="w-8 h-8" style={{ color: currentNotebook?.color }} />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              {currentNotebook?.title}
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              Cuaderno vacío. Crea la primera hoja de apuntes.
            </p>
            <button
              onClick={handleCreateNote}
              className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-focus-teal to-focus-cyan text-white font-bold text-xs rounded-xl active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Crear Primer Apunte</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // ─── LAYOUT MOBILE (< lg): navegación por pantallas ─────────────────────────
  const MobileLayout = () => (
    <div className="flex lg:hidden flex-col h-full">
      {mobileScreen === 'notebooks' && NotebooksScreen()}
      {mobileScreen === 'notes' && NotesScreen()}
      {mobileScreen === 'editor' && EditorScreen()}
    </div>
  );

  return (
    <div className="h-[calc(100vh-140px)]">
      {isNotebookModalOpen && NotebookFormModal()}
      {confirmDeleteNotebookId && DeleteModal()}
      {MobileLayout()}
      {DesktopLayout()}
    </div>
  );
};

export default NotebookView;
