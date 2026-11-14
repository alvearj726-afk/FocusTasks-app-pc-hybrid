import React, { useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Flame,
  CheckCircle2,
  Coffee,
  Sparkles,
  Award,
  Zap,
  Volume2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAppStore } from '../../stores/useAppStore';

export const PomodoroTimer: React.FC = () => {
  const {
    pomodoro,
    setPomodoroState,
    resetPomodoro,
    tasks,
    incrementTaskPomodoro,
    totalFocusMinutesToday,
    addFocusMinutes,
    triggerAlarm,
  } = useAppStore();

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const elapsedSecondsRef = useRef<number>(0);

  // Cuenta regresiva y acumulación en tiempo real de minutos de estudio
  useEffect(() => {
    if (pomodoro.isRunning) {
      timerRef.current = setInterval(() => {
        if (pomodoro.timeLeft > 1) {
          setPomodoroState({ timeLeft: pomodoro.timeLeft - 1 });

          // Cada 60 segundos de trabajo activo, acumular 1 minuto de enfoque
          if (pomodoro.mode === 'work') {
            elapsedSecondsRef.current += 1;
            if (elapsedSecondsRef.current >= 60) {
              addFocusMinutes(1);
              elapsedSecondsRef.current = 0;
            }
          }
        } else {
          // Temporizador finalizado al 100%
          handleTimerCompleted();
        }
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [pomodoro.isRunning, pomodoro.timeLeft, pomodoro.mode]);

  // Manejo de término de sesión
  const handleTimerCompleted = () => {
    confetti({
      particleCount: 120,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#008779', '#00ADB5', '#F59E0B', '#10B981'],
    });

    const activeTask = tasks.find((t) => t.id === pomodoro.activeTaskId);

    if (pomodoro.mode === 'work') {
      // Incrementar bloques de la tarea seleccionada
      if (pomodoro.activeTaskId) {
        incrementTaskPomodoro(pomodoro.activeTaskId);
      }

      // Si quedaron segundos residuales, sumar el minuto
      if (elapsedSecondsRef.current > 20) {
        addFocusMinutes(1);
      }
      elapsedSecondsRef.current = 0;

      const nextSessions = (pomodoro.sessionsCompleted || 0) + 1;
      const isLongBreak = nextSessions % 4 === 0;

      // Disparar Alarma Sonora Continua
      triggerAlarm(
        '¡Bloque de Enfoque Completado!',
        activeTask ? activeTask.title : 'Sesión de Estudio FocusTasks',
        activeTask?.id,
        `¡Excelente trabajo! Has completado tu sesión de estudio de ${pomodoro.durationMinutes || 25} minutos.`
      );

      setPomodoroState({
        mode: isLongBreak ? 'longBreak' : 'shortBreak',
        durationMinutes: isLongBreak ? 15 : 5,
        timeLeft: (isLongBreak ? 15 : 5) * 60,
        isRunning: false,
        sessionsCompleted: nextSessions,
      });
    } else {
      // Fin del descanso
      triggerAlarm(
        '¡Descanso Finalizado!',
        'FocusTasks',
        undefined,
        'Tu tiempo de descanso ha terminado. ¡Hora de concentrarse de nuevo!'
      );

      setPomodoroState({
        mode: 'work',
        durationMinutes: 25,
        timeLeft: 25 * 60,
        isRunning: false,
      });
    }
  };

  // Guardar y completar sesión actual manualmente
  const handleCompleteCurrentSession = () => {
    handleTimerCompleted();
  };

  // Cambio de duración de enfoque
  const handleSetWorkDuration = (minutes: number) => {
    elapsedSecondsRef.current = 0;
    setPomodoroState({
      mode: 'work',
      durationMinutes: minutes,
      timeLeft: minutes * 60,
      isRunning: false,
    });
  };

  // Cambio de descanso
  const handleSetBreakDuration = (minutes: number, isLong: boolean = false) => {
    elapsedSecondsRef.current = 0;
    setPomodoroState({
      mode: isLong ? 'longBreak' : 'shortBreak',
      durationMinutes: minutes,
      timeLeft: minutes * 60,
      isRunning: false,
    });
  };

  const minutes = Math.floor(pomodoro.timeLeft / 60);
  const seconds = pomodoro.timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const activeTask = tasks.find((t) => t.id === pomodoro.activeTaskId);

  return (
    <div className="flex flex-col items-center justify-center max-w-2xl mx-auto py-6 px-4 w-full">
      {/* 1. Selector de Presets de Enfoque & Descanso */}
      <div className="flex flex-col items-center space-y-3 mb-6 w-full">
        {/* Bloques de Estudio */}
        <div className="flex items-center space-x-1.5 bg-slate-200/80 dark:bg-slate-800/80 p-1.5 rounded-2xl flex-wrap justify-center">
          <span className="text-[11px] font-black uppercase text-slate-500 dark:text-slate-400 px-2 flex items-center space-x-1">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>Enfoque:</span>
          </span>
          {[
            { mins: 5, label: '5 min (Express)' },
            { mins: 15, label: '15 min' },
            { mins: 25, label: '25 min (Estándar)' },
            { mins: 45, label: '45 min' },
          ].map((item) => (
            <button
              key={item.mins}
              onClick={() => handleSetWorkDuration(item.mins)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                pomodoro.mode === 'work' && pomodoro.durationMinutes === item.mins
                  ? 'bg-focus-teal text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Bloques de Descanso */}
        <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 bg-slate-200/60 dark:bg-slate-800/60 p-1 rounded-xl">
          <span className="text-[10px] font-bold uppercase text-slate-400 px-2 flex items-center space-x-1">
            <Coffee className="w-3 h-3 text-teal-500" />
            <span>Descanso:</span>
          </span>
          <button
            onClick={() => handleSetBreakDuration(5, false)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
              pomodoro.mode === 'shortBreak'
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            5 min (Corto)
          </button>
          <button
            onClick={() => handleSetBreakDuration(15, true)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
              pomodoro.mode === 'longBreak'
                ? 'bg-teal-600 text-white font-bold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            15 min (Largo)
          </button>
        </div>
      </div>

      {/* 2. Reloj Central */}
      <div className="relative flex aspect-square w-[min(18rem,calc(100vw-5rem))] flex-col items-center justify-center rounded-full border-8 border-teal-500/20 dark:border-teal-500/10 shadow-2xl bg-white dark:bg-slate-900 mb-6 transition-colors sm:w-80">
        <div className="text-5xl sm:text-7xl font-extrabold tracking-tight text-slate-800 dark:text-slate-100 font-mono">
          {formattedTime}
        </div>
        <span className="px-4 text-center text-[10px] sm:text-xs uppercase font-bold tracking-widest text-focus-teal mt-2">
          {pomodoro.mode === 'work' ? `Estudio Concentrado (${pomodoro.durationMinutes || 25}m)` : 'Momento de Descanso'}
        </span>

        {/* Tarea Activa */}
        {activeTask && (
          <div className="mt-4 px-3 py-1 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-full text-xs font-semibold text-teal-800 dark:text-teal-300 max-w-[210px] truncate text-center">
            {activeTask.title}
          </div>
        )}
      </div>

      {/* 3. Controles Principales */}
      <div className="flex w-full max-w-md flex-wrap items-center justify-center gap-3 mb-6">
        <button
          onClick={resetPomodoro}
          title="Reiniciar sesión"
          className="p-3.5 rounded-2xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        <button
          onClick={() => setPomodoroState({ isRunning: !pomodoro.isRunning })}
          className="flex items-center space-x-2 px-5 sm:px-8 py-3.5 rounded-2xl bg-gradient-to-r from-focus-teal to-focus-cyan hover:from-teal-700 hover:to-cyan-600 text-white font-bold shadow-lg shadow-teal-500/25 active:scale-95 transition"
        >
          {pomodoro.isRunning ? (
            <>
              <Pause className="w-5 h-5" />
              <span>Pausar</span>
            </>
          ) : (
            <>
              <Play className="w-5 h-5 fill-white" />
              <span>Iniciar Enfoque</span>
            </>
          )}
        </button>

        {/* Botón para finalizar y guardar la sesión inmediatamente */}
        <button
          onClick={handleCompleteCurrentSession}
          title="Completar y Guardar Sesión Ahora"
          className="flex items-center space-x-1.5 px-4 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Guardar</span>
        </button>
      </div>

      {/* 4. Selector de Tarea Asignada al Bloque */}
      <div className="w-full max-w-md bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 shadow-sm mb-6">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
          Vincular este bloque de estudio a una actividad:
        </label>
        <select
          value={pomodoro.activeTaskId || ''}
          onChange={(e) => setPomodoroState({ activeTaskId: e.target.value || null })}
          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-medium focus:ring-2 focus:ring-focus-teal outline-none"
        >
          <option value="">(Sin vincular / Estudio general libre)</option>
          {tasks
            .filter((t) => t.status !== 'COMPLETED')
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.completedPomodoros}/{t.estimatedPomodoros} bloques)
              </option>
            ))}
        </select>
      </div>

      {/* 5. Métricas de Enfoque Sincronizadas y Persistentes */}
      <div className="grid grid-cols-2 gap-4 w-full max-w-md text-center">
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-3xl font-black text-focus-teal">
            {pomodoro.sessionsCompleted || 0}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Sesiones Guardadas Hoy
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-3xl font-black text-amber-500">
            {totalFocusMinutesToday || (pomodoro.sessionsCompleted || 0) * 25} min
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
            Tiempo Total de Enfoque
          </div>
        </div>
      </div>
    </div>
  );
};

export default PomodoroTimer;
