import { registerPlugin } from '@capacitor/core';

export interface FocusAlarmStatus {
  exactAlarm: boolean;
  notifications: boolean;
  fullScreen: boolean;
  batteryUnrestricted: boolean;
  manufacturer: string;
  sdk: number;
}

export type FocusAlarmSettingsTarget =
  | 'exact'
  | 'fullscreen'
  | 'battery'
  | 'notifications'
  | 'autostart'
  | 'miuiPermissions'
  | 'app';

export interface FocusAlarmScheduled {
  id: number;
  taskId: string;
  title: string;
  at: number;
}

export interface FocusAlarmPlugin {
  schedule(options: {
    id: number;
    taskId: string;
    title: string;
    subject?: string;
    at: number;
  }): Promise<{ id: number; exact: boolean }>;
  cancel(options: { id: number }): Promise<void>;
  cancelByTask(options: { taskId: string }): Promise<void>;
  cancelAll(): Promise<void>;
  getScheduled(): Promise<{ alarms: FocusAlarmScheduled[] }>;
  stop(): Promise<void>;
  getStatus(): Promise<FocusAlarmStatus>;
  openSettings(options: { target: FocusAlarmSettingsTarget }): Promise<void>;
  setSystemClockAlarm(options: { title: string; at: number }): Promise<{ created: boolean }>;
}

/** Plugin nativo propio (android/app/src/main/java/com/focustasks/app/alarm). */
export const FocusAlarm = registerPlugin<FocusAlarmPlugin>('FocusAlarm');

