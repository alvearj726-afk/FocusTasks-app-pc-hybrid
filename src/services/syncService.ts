import { supabase } from '../lib/supabase';
import { Subject, Task, Notebook, Note, NotificationRule } from '../types';

const NOTIFS_MARKER = '\n<!--FT_NOTIFS:';
const NOTIFS_END = '-->';

const encodeDescriptionWithNotifs = (description: string, notifications: NotificationRule[]): string => {
  const cleanDesc = (description || '').split(NOTIFS_MARKER)[0];
  if (!notifications || notifications.length === 0) return cleanDesc;
  try {
    return `${cleanDesc}${NOTIFS_MARKER}${JSON.stringify(notifications)}${NOTIFS_END}`;
  } catch {
    return cleanDesc;
  }
};

const decodeDescriptionAndNotifs = (rawDescription: string | null | undefined): {
  description: string;
  notifications: NotificationRule[];
} => {
  const raw = rawDescription || '';
  const idx = raw.indexOf(NOTIFS_MARKER);
  if (idx === -1) {
    return { description: raw, notifications: [] };
  }
  const cleanDesc = raw.slice(0, idx);
  const startJson = idx + NOTIFS_MARKER.length;
  const endIdx = raw.indexOf(NOTIFS_END, startJson);
  if (endIdx === -1) {
    return { description: cleanDesc, notifications: [] };
  }
  try {
    const parsed = JSON.parse(raw.slice(startJson, endIdx));
    return {
      description: cleanDesc,
      notifications: Array.isArray(parsed) ? parsed : [],
    };
  } catch {
    return { description: cleanDesc, notifications: [] };
  }
};

export const syncService = {
  // Sincronizar Materias con PostgreSQL
  async fetchSubjects(userId: string): Promise<Subject[]> {
    const { data, error } = await supabase
      .from('subjects')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error || !data) {
      if (error) console.error('Error al cargar materias:', error);
      return [];
    }

    return data.map((s) => ({
      id: s.id,
      name: s.name,
      code: s.room || '',
      professorName: s.teacher || '',
      color: s.color || '#008779',
      icon: s.icon,
    }));
  },

  async insertSubject(userId: string, subject: Subject): Promise<string | null> {
    const { data, error } = await supabase
      .from('subjects')
      .insert([
        {
          id: subject.id,
          user_id: userId,
          name: subject.name,
          teacher: subject.professorName || '',
          room: subject.code || '',
          color: subject.color,
          icon: subject.icon || 'BookOpen',
        },
      ])
      .select('id')
      .single();

    if (error || !data) {
      if (error) console.error('Error insertando materia:', error);
      return null;
    }
    return data.id;
  },

  async updateSubject(subjectId: string, updates: Partial<Subject>) {
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.professorName !== undefined) payload.teacher = updates.professorName;
    if (updates.code !== undefined) payload.room = updates.code;
    if (updates.color !== undefined) payload.color = updates.color;

    const { error } = await supabase.from('subjects').update(payload).eq('id', subjectId);
    if (error) console.error('Error actualizando materia:', error);
  },

  async deleteSubject(subjectId: string) {
    const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
    if (error) console.error('Error eliminando materia:', error);
  },

  // Sincronizar Tareas con PostgreSQL
  async fetchTasks(userId: string): Promise<Task[]> {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('due_date', { ascending: true });

    if (error || !data) {
      if (error) console.error('Error al cargar tareas:', error);
      return [];
    }

    return data.map((t) => {
      const { description, notifications } = decodeDescriptionAndNotifs(t.description);
      return {
        id: t.id,
        title: t.title,
        description,
        subjectId: t.subject_id || undefined,
        type: 'TASK',
        priority: t.priority,
        status: t.status,
        dueDate: t.due_date,
        estimatedPomodoros: t.estimated_pomodoros || 1,
        completedPomodoros: t.completed_pomodoros || 0,
        kanbanOrder: 0,
        notifications,
        createdAt: t.created_at,
      };
    });
  },

  async insertTask(userId: string, task: Task): Promise<string | null> {
    const { data, error } = await supabase
      .from('tasks')
      .insert([
        {
          id: task.id,
          user_id: userId,
          subject_id: task.subjectId || null,
          title: task.title,
          description: encodeDescriptionWithNotifs(task.description || '', task.notifications || []),
          due_date: task.dueDate,
          priority: task.priority,
          status: task.status,
          estimated_pomodoros: task.estimatedPomodoros || 1,
        },
      ])
      .select('id')
      .single();

    if (error || !data) {
      if (error) console.error('Error insertando tarea:', error);
      return null;
    }
    return data.id;
  },

  async updateTaskStatus(taskId: string, status: string) {
    const { error } = await supabase
      .from('tasks')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', taskId);
    if (error) console.error('Error actualizando estado de tarea:', error);
  },

  async updateTask(task: Task) {
    const { error } = await supabase
      .from('tasks')
      .update({
        subject_id: task.subjectId || null,
        title: task.title,
        description: encodeDescriptionWithNotifs(task.description || '', task.notifications || []),
        due_date: task.dueDate,
        priority: task.priority,
        status: task.status,
        estimated_pomodoros: task.estimatedPomodoros || 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', task.id);
    if (error) console.error('Error actualizando tarea:', error);
  },

  async deleteTask(taskId: string) {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (error) console.error('Error eliminando tarea:', error);
  },

  // Sincronizar Cuadernos
  async fetchNotebooks(userId: string): Promise<Notebook[]> {
    const { data, error } = await supabase
      .from('notebooks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error || !data) {
      if (error) console.error('Error al cargar cuadernos:', error);
      return [];
    }

    return data.map((nb) => ({
      id: nb.id,
      title: nb.title,
      color: nb.color || '#008779',
      description: nb.description || '',
      subjectId: nb.subject_id || undefined,
      createdAt: nb.created_at,
    }));
  },

  async insertNotebook(userId: string, notebook: Notebook): Promise<string | null> {
    const { data, error } = await supabase
      .from('notebooks')
      .insert([
        {
          id: notebook.id,
          user_id: userId,
          title: notebook.title,
          color: notebook.color,
          description: notebook.description || '',
          subject_id: notebook.subjectId || null,
        },
      ])
      .select('id')
      .single();

    if (error || !data) {
      if (error) console.error('Error insertando cuaderno:', error);
      return null;
    }
    return data.id;
  },

  async updateNotebook(notebookId: string, updates: Partial<Notebook>) {
    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.color !== undefined) payload.color = updates.color;
    if (updates.description !== undefined) payload.description = updates.description;
    if ('subjectId' in updates) payload.subject_id = updates.subjectId || null;

    const { error } = await supabase.from('notebooks').update(payload).eq('id', notebookId);
    if (error) console.error('Error actualizando cuaderno:', error);
  },

  async deleteNotebook(notebookId: string) {
    const { error } = await supabase.from('notebooks').delete().eq('id', notebookId);
    if (error) console.error('Error eliminando cuaderno:', error);
  },

  // Sincronizar Notas / Apuntes
  async fetchNotes(userId: string): Promise<Note[]> {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error || !data) {
      if (error) console.error('Error al cargar apuntes:', error);
      return [];
    }

    return data.map((n) => ({
      id: n.id,
      notebookId: n.notebook_id,
      title: n.title,
      contentHtml: n.content_html || '',
      tags: n.tags || [],
      isPinned: n.is_pinned || false,
      updatedAt: n.updated_at,
    }));
  },

  async insertNote(userId: string, note: Note): Promise<string | null> {
    const { data, error } = await supabase
      .from('notes')
      .insert([
        {
          id: note.id,
          user_id: userId,
          notebook_id: note.notebookId,
          title: note.title,
          content_html: note.contentHtml || '',
          tags: note.tags || [],
          is_pinned: note.isPinned || false,
        },
      ])
      .select('id')
      .single();

    if (error || !data) {
      if (error) console.error('Error insertando apunte:', error);
      return null;
    }
    return data.id;
  },

  async updateNote(noteId: string, updates: Partial<Note>): Promise<boolean> {
    const { error } = await supabase
      .from('notes')
      .update({
        title: updates.title,
        content_html: updates.contentHtml,
        updated_at: new Date().toISOString(),
      })
      .eq('id', noteId);
    if (error) {
      console.error('Error actualizando apunte:', error);
      return false;
    }
    return true;
  },

  async deleteNote(noteId: string) {
    const { error } = await supabase.from('notes').delete().eq('id', noteId);
    if (error) console.error('Error eliminando apunte:', error);
  },
};
