/**
 * FocusTasks - Alarm & Sound Notification Service
 * Genera alarmas sonoras continuas mediante Web Audio API nativo del navegador.
 * No requiere archivos MP3 externos y suena en bucle hasta que el usuario la detiene.
 */

class AlarmService {
  private audioCtx: AudioContext | null = null;
  private isPlaying: boolean = false;
  private intervalId: any = null;

  private initAudio() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  /**
   * Reproduce una secuencia de alarma potente y penetrante con volumen alto
   */
  private playChimeTone() {
    if (!this.audioCtx) return;

    try {
      const now = this.audioCtx.currentTime;

      // Vibración continua en Android / móviles
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([400, 150, 400, 150, 400]);
      }

      // Primer Tono de Alarma (La5 - 880 Hz) - Onda Sine suave para cuidar el altavoz
      const osc1 = this.audioCtx.createOscillator();
      const gain1 = this.audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880.0, now);
      gain1.gain.setValueAtTime(0.42, now);
      gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.36);
      osc1.connect(gain1);
      gain1.connect(this.audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.36);

      // Segundo Tono de Alarma (Re6 - 1174.66 Hz) - Frecuencia clara pero con volumen moderado
      const osc2 = this.audioCtx.createOscillator();
      const gain2 = this.audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1174.66, now + 0.18);
      gain2.gain.setValueAtTime(0.38, now + 0.18);
      gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.56);
      osc2.connect(gain2);
      gain2.connect(this.audioCtx.destination);
      osc2.start(now + 0.18);
      osc2.stop(now + 0.56);
    } catch (e) {
      console.warn('AudioContext error:', e);
    }
  }

  /**
   * Inicia la alarma sonora continua. No se detiene hasta llamar a stopAlarm().
   */
  public startAlarm() {
    if (this.isPlaying) return;
    this.initAudio();
    this.isPlaying = true;

    // Tocar el primer sonido de inmediato
    this.playChimeTone();

    // Repetir continuamente cada 1.1 segundos
    this.intervalId = setInterval(() => {
      if (this.isPlaying) {
        this.playChimeTone();
      }
    }, 1100);
  }

  /**
   * Detiene la alarma sonora por completo.
   */
  public stopAlarm() {
    this.isPlaying = false;
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(0);
    }
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const alarmService = new AlarmService();
