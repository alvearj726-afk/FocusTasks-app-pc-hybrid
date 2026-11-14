package com.focustasks.app.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;

/**
 * Servicio en primer plano que hace sonar la alarma en bucle (canal de ALARMA del sistema)
 * y vibra hasta que el usuario pulse "Detener" o "Posponer". Abre la pantalla de alarma completa.
 */
public class AlarmService extends Service {

    private static final String TAG = "FocusAlarm";

    public static final String ACTION_START = "com.focustasks.app.alarm.START";
    public static final String ACTION_STOP = "com.focustasks.app.alarm.STOP";
    public static final String ACTION_SNOOZE = "com.focustasks.app.alarm.SNOOZE";
    public static final String ACTION_CLOSE_UI = "com.focustasks.app.alarm.CLOSE_UI";

    public static final String EXTRA_ID = "id";
    public static final String EXTRA_TASK_ID = "taskId";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBJECT = "subject";

    // Usamos el canal v5 que ya tiene permisos de pantalla de bloqueo y flotantes en Xiaomi
    static final String CHANNEL_ID = "focus-tasks-alarms-v5";
    static final int NOTIFICATION_ID = 770707;

    private static final long AUTO_STOP_MS = 10 * 60 * 1000L;
    private static final float VOLUME = 0.75f;

    public static volatile boolean isRinging = false;

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoStop = this::stopAlarm;

    private int currentId;
    private String currentTaskId = "";
    private String currentTitle = "Actividad pendiente";
    private String currentSubject = "";

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;

        if (ACTION_STOP.equals(action)) {
            stopAlarm();
            return START_NOT_STICKY;
        }
        if (ACTION_SNOOZE.equals(action)) {
            snooze();
            return START_NOT_STICKY;
        }
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        currentId = intent.getIntExtra(EXTRA_ID, 0);
        currentTaskId = nonNull(intent.getStringExtra(EXTRA_TASK_ID));
        currentTitle = nonNull(intent.getStringExtra(EXTRA_TITLE));
        currentSubject = nonNull(intent.getStringExtra(EXTRA_SUBJECT));
        if (currentTitle.isEmpty()) currentTitle = "Actividad pendiente";

        acquireWakeLock();
        ensureChannels(this);
        Notification notification = buildNotification();
        boolean fgStarted = false;
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                : 0;
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type);
            fgStarted = true;
        } catch (Exception e) {
            Log.e(TAG, "startForeground con tipo falló, intentando startForeground estándar", e);
            try {
                startForeground(NOTIFICATION_ID, notification);
                fgStarted = true;
            } catch (Exception e2) {
                Log.e(TAG, "startForeground estándar falló, mostrando notificación directa", e2);
                showFallbackNotification(this, currentId, currentTitle, currentSubject);
            }
        }

        startSound();
        startVibration();
        isRinging = true;

        // Intentar abrir la pantalla de alarma directamente
        try {
            startActivity(buildActivityIntent());
        } catch (Exception e) {
            Log.w(TAG, "No se pudo abrir la pantalla de alarma desde el servicio", e);
        }

        handler.removeCallbacks(autoStop);
        handler.postDelayed(autoStop, AUTO_STOP_MS);
        return fgStarted ? START_STICKY : START_NOT_STICKY;
    }

    private static String nonNull(String s) {
        return s == null ? "" : s;
    }

    private Intent buildActivityIntent() {
        Intent i = new Intent(this, AlarmActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(EXTRA_ID, currentId);
        i.putExtra(EXTRA_TITLE, currentTitle);
        i.putExtra(EXTRA_SUBJECT, currentSubject);
        return i;
    }

    private static int immutable() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }

    private Notification buildNotification() {
        PendingIntent fullScreen = PendingIntent.getActivity(
            this, 1, buildActivityIntent(), PendingIntent.FLAG_UPDATE_CURRENT | immutable());
        PendingIntent stop = PendingIntent.getService(
            this, 2, new Intent(this, AlarmService.class).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT | immutable());
        PendingIntent snooze = PendingIntent.getService(
            this, 3, new Intent(this, AlarmService.class).setAction(ACTION_SNOOZE),
            PendingIntent.FLAG_UPDATE_CURRENT | immutable());

        String text = currentSubject.isEmpty()
            ? "¡Actividad pendiente! Pulsa DETENER para apagar la alarma."
            : currentSubject + " — Pulsa DETENER para apagar la alarma.";
        Notification n = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("⏰ ALARMA: " + currentTitle)
            .setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreen, true)
            .setContentIntent(fullScreen)
            .addAction(0, "DETENER", stop)
            .addAction(0, "Posponer 5 min", snooze)
            .build();
        n.flags |= Notification.FLAG_INSISTENT;
        return n;
    }

    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, "⏰ Alarmas FocusTasks", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Alarmas sonoras de actividades académicas — no silenciables");
            ch.setSound(alarmSoundUri(ctx), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
            ch.enableVibration(true);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.setBypassDnd(true);
            nm.createNotificationChannel(ch);
        }
    }

    static Uri alarmSoundUri(Context ctx) {
        int res = ctx.getResources().getIdentifier("alarm_sound", "raw", ctx.getPackageName());
        if (res != 0) {
            return Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + ctx.getPackageName() + "/" + res);
        }
        Uri def = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        return def != null ? def : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    /** Respaldo si Android no deja iniciar el servicio: notificación insistente con sonido de alarma. */
    static void showFallbackNotification(Context ctx, int id, String title, String subject) {
        try {
            ensureChannels(ctx);
            Intent i = new Intent(ctx, AlarmActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            i.putExtra(EXTRA_ID, id);
            i.putExtra(EXTRA_TITLE, title);
            i.putExtra(EXTRA_SUBJECT, subject);
            PendingIntent pi = PendingIntent.getActivity(ctx, 4, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
            PendingIntent stop = PendingIntent.getService(
                ctx, 5, new Intent(ctx, AlarmService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_UPDATE_CURRENT | immutable());
            Notification n = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("⏰ ALARMA: " + title)
                .setContentText(subject == null || subject.isEmpty() ? "¡Actividad pendiente!" : subject)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setFullScreenIntent(pi, true)
                .setContentIntent(pi)
                .addAction(0, "DETENER", stop)
                .setAutoCancel(true)
                .build();
            n.flags |= Notification.FLAG_INSISTENT;
            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID + 1, n);
        } catch (SecurityException e) {
            Log.e(TAG, "Sin permiso de notificaciones para el respaldo", e);
        }
    }

    private void acquireWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm == null) return;
        if (wakeLock != null && wakeLock.isHeld()) return;
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FocusTasks:NativeAlarm");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(AUTO_STOP_MS + 30_000L);
    }

    private void startSound() {
        releasePlayer();
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(attrs);
            player.setDataSource(this, alarmSoundUri(this));
            player.setLooping(true);
            player.prepare();
            player.setVolume(VOLUME, VOLUME);
            player.start();
        } catch (Exception e) {
            Log.e(TAG, "Fallo el sonido propio, usando el tono de alarma del sistema", e);
            releasePlayer();
            try {
                Uri def = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                player = new MediaPlayer();
                player.setAudioAttributes(attrs);
                player.setDataSource(this, def);
                player.setLooping(true);
                player.prepare();
                player.start();
            } catch (Exception e2) {
                Log.e(TAG, "Tampoco se pudo reproducir el tono del sistema", e2);
                releasePlayer();
            }
        }
    }

    private void startVibration() {
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = {0, 900, 700};
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
        } else {
            vibrator.vibrate(pattern, 0);
        }
    }

    private void releasePlayer() {
        if (player != null) {
            try {
                if (player.isPlaying()) player.stop();
            } catch (Exception ignored) {
            }
            try {
                player.release();
            } catch (Exception ignored) {
            }
            player = null;
        }
    }

    private void snooze() {
        if (currentId != 0) {
            AlarmScheduler.cancel(this, currentId);
        }
        AlarmStore.Alarm a = new AlarmStore.Alarm();
        a.id = (int) (System.currentTimeMillis() & 0x3fffffff) | 1;
        a.taskId = currentTaskId;
        a.title = currentTitle;
        a.subject = currentSubject;
        a.at = System.currentTimeMillis() + 5 * 60 * 1000L;
        AlarmScheduler.schedule(this, a);
        stopAlarm();
    }

    private void stopAlarm() {
        if (currentId != 0) {
            AlarmScheduler.cancel(this, currentId);
        }
        handler.removeCallbacks(autoStop);
        releasePlayer();
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        wakeLock = null;
        isRinging = false;

        Intent close = new Intent(ACTION_CLOSE_UI);
        close.setPackage(getPackageName());
        sendBroadcast(close);

        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID);
        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID + 1);
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(autoStop);
        releasePlayer();
        if (vibrator != null) vibrator.cancel();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        isRinging = false;
        super.onDestroy();
    }
}
