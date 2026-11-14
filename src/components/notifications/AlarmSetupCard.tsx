import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Settings2, RefreshCw } from 'lucide-react';
import { FocusAlarm, FocusAlarmSettingsTarget, FocusAlarmStatus } from '../../plugins/focusAlarm';
import { localReminderService } from '../../services/localReminderService';

interface Item {
  ok: boolean;
  label: string;
  hint: string;
  target: FocusAlarmSettingsTarget;
}

/**
 * Verifica y abre los ajustes de Android necesarios para que la alarma nativa
 * suene con la app cerrada y aparezca sobre la pantalla de bloqueo (V.2.0.8).
 */
export const AlarmSetupCard: React.FC = () => {
  const [status, setStatus] = useState<FocusAlarmStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await FocusAlarm.getStatus());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el estado de las alarmas.');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  if (!localReminderService.isAvailable()) return null;

  const open = (target: FocusAlarmSettingsTarget) => {
    if (target === 'notifications' && status && !status.notifications) {
      void localReminderService.requestPermission().then(refresh);
      return;
    }
    void FocusAlarm.openSettings({ target });
  };

  const items: Item[] = status
    ? [
        { ok: status.notifications, label: 'Notificaciones', hint: 'Necesarias para mostrar la pantalla de alarma', target: 'notifications' },
        { ok: status.exactAlarm, label: 'Alarmas exactas', hint: 'Para que suene al minuto exacto', target: 'exact' },
        { ok: status.fullScreen, label: 'Pantalla completa', hint: 'Mostrar la alarma sobre el bloqueo', target: 'fullscreen' },
        { ok: status.batteryUnrestricted, label: 'Sin restricción de batería', hint: 'Elige "Sin restricciones"', target: 'battery' },
      ]
    : [];

  const isXiaomi = status ? /xiaomi|redmi|poco/.test(status.manufacturer) : false;
  const allOk = items.length > 0 && items.every((i) => i.ok);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/60 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
          <Settings2 className="w-3.5 h-3.5 text-focus-teal" />
          Permisos de la alarma {allOk ? '— todo listo ✅' : ''}
        </span>
        <button type="button" onClick={() => void refresh()} className="p-1 text-slate-400 hover:text-focus-teal" title="Actualizar">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {error && <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}

      {items.map((item) => (
        <div key={item.target} className="flex items-center justify-between gap-2 text-[11px]">
          <span className="flex items-center gap-1.5 min-w-0">
            {item.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span className="truncate">
              <strong className="text-slate-700 dark:text-slate-200">{item.label}</strong>
              <span className="text-slate-500 dark:text-slate-400"> · {item.hint}</span>
            </span>
          </span>
          {!item.ok && (
            <button
              type="button"
              onClick={() => open(item.target)}
              className="shrink-0 px-2 py-0.5 rounded-lg bg-amber-500 text-white font-bold"
            >
              Activar
            </button>
          )}
        </div>
      ))}

      {isXiaomi && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            <strong>Xiaomi / Redmi / POCO:</strong> activa también estos dos (una sola vez):
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => open('autostart')}
              className="px-2 py-1 rounded-lg text-[11px] font-bold border border-focus-teal text-focus-teal dark:text-teal-300"
            >
              Inicio automático
            </button>
            <button
              type="button"
              onClick={() => open('miuiPermissions')}
              className="px-2 py-1 rounded-lg text-[11px] font-bold border border-focus-teal text-focus-teal dark:text-teal-300"
            >
              Pantalla de bloqueo y ventanas emergentes
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlarmSetupCard;

