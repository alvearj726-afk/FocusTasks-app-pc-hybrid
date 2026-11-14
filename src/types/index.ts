export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskType = 'TASK' | 'WORKSHOP' | 'EXAM' | 'PROJECT';
export type TimeUnit = 'MINUTES' | 'HOURS' | 'DAYS';

export interface Subject {
  id: string;
  name: string;
  code: string;
  professorName?: string;
  professorEmail?: string;
  color: string; // hex
  icon?: string;
  schedule?: {
    dayOfWeek: number; // 1: Lunes, 7: Domingo
    startTime: string; // "08:00"
    endTime: string;   // "10:00"
    room?: string;
  }[];
}

export interface NotificationRule {
  id: string;
  offsetValue: number;
  offsetUnit: TimeUnit;
  channel: 'EMAIL' | 'PUSH' | 'IN_APP';
  scheduledAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  subjectId?: string;
  type: TaskType;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string; // ISO date string
  estimatedPomodoros: number;
  completedPomodoros: number;
  kanbanOrder: number;
  notifications: NotificationRule[];
  createdAt: string;
}

export interface Notebook {
  id: string;
  title: string;
  subjectId?: string;
  color: string;
  description?: string;
  createdAt: string;
}

export interface Note {
  id: string;
  notebookId: string;
  title: string;
  contentHtml: string;
  tags: string[];
  isPinned: boolean;
  updatedAt: string;
}

export interface PomodoroSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
}

export type UserRole = 'student' | 'teacher' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: UserRole;
  createdAt?: string;
}


