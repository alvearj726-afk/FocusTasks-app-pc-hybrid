package com.focustasks.app.alarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import com.focustasks.app.MainActivity;

/**
 * Programa las alarmas con AlarmManager.setAlarmClock: el mismo mecanismo que usa la app Reloj.
 * Android lo trata como un despertador real (muestra el icono ⏰) y lo dispara aunque la app esté cerrada.
 */
public final class AlarmScheduler {

    private static final String TAG = "FocusAlarm";
    public static final String ACTION_FIRE = "com.focustasks.app.ALARM_FIRE";
    public static final String EXTRA_ALARM_ID = "alarmId";

    private AlarmScheduler() {}

    private static int immutable() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }

    private static PendingIntent firePendingIntent(Context ctx, int id, int repeatCount) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        i.setAction(ACTION_FIRE);
        i.putExtra(EXTRA_ALARM_ID, id);
        i.putExtra("repeatCount", repeatCount);
        return PendingIntent.getBroadcast(ctx, id, i, PendingIntent.FLAG_UPDATE_CURRENT | immutable());
    }

    public static boolean canScheduleExact(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    public static void schedule(Context ctx, AlarmStore.Alarm a) {
        Context app = ctx.getApplicationContext();
        AlarmStore.save(app, a);
        scheduleInternal(app, a, a.at, 0);
    }

    public static void scheduleFollowUp(Context ctx, AlarmStore.Alarm a, int repeatCount) {
        Context app = ctx.getApplicationContext();
        long nextTrigger = System.currentTimeMillis() + 35_000L;
        scheduleInternal(app, a, nextTrigger, repeatCount);
    }

    private static void scheduleInternal(Context app, AlarmStore.Alarm a, long triggerAt, int repeatCount) {
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        PendingIntent fire = firePendingIntent(app, a.id, repeatCount);
        Intent show = new Intent(app, MainActivity.class);
        show.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent showPi = PendingIntent.getActivity(
            app, a.id ^ 0x20000000, show, PendingIntent.FLAG_UPDATE_CURRENT | immutable());

        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAt, showPi), fire);
            Log.i(TAG, "Alarma " + a.id + " programada con setAlarmClock para " + triggerAt + " (repeat=" + repeatCount + ")");
        } catch (SecurityException e) {
            Log.w(TAG, "Sin permiso de alarma exacta, usando setAndAllowWhileIdle", e);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, fire);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, fire);
            }
        }
    }

    public static void cancel(Context ctx, int id) {
        Context app = ctx.getApplicationContext();
        AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
        PendingIntent fire = firePendingIntent(app, id, 0);
        if (am != null) am.cancel(fire);
        fire.cancel();
        AlarmStore.remove(app, id);
    }

    /** Vuelve a programar todo tras reinicio, actualización de la app o cambio de hora. */
    public static void rescheduleAll(Context ctx) {
        long now = System.currentTimeMillis();
        for (AlarmStore.Alarm a : AlarmStore.all(ctx)) {
            if (a.at > now) {
                schedule(ctx, a);
            } else if (now - a.at < 15 * 60 * 1000L) {
                // Se perdió hace poco (celular apagado): sonar en unos segundos
                a.at = now + 5000L;
                schedule(ctx, a);
            } else {
                AlarmStore.remove(ctx, a.id);
            }
        }
    }
}
