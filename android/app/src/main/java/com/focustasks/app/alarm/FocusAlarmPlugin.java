package com.focustasks.app.alarm;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.AlarmClock;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Calendar;

/** Puente JS ⇄ Android para las alarmas nativas de FocusTasks. */
@CapacitorPlugin(name = "FocusAlarm")
public class FocusAlarmPlugin extends Plugin {

    @PluginMethod
    public void schedule(PluginCall call) {
        Integer id = call.getInt("id");
        Long at = call.getLong("at");
        if (id == null || at == null) {
            call.reject("Faltan 'id' o 'at'");
            return;
        }
        AlarmStore.Alarm a = new AlarmStore.Alarm();
        a.id = id;
        a.at = at;
        a.taskId = call.getString("taskId", "");
        a.title = call.getString("title", "Actividad pendiente");
        a.subject = call.getString("subject", "");
        AlarmScheduler.schedule(getContext(), a);

        JSObject ret = new JSObject();
        ret.put("id", id);
        ret.put("exact", AlarmScheduler.canScheduleExact(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Integer id = call.getInt("id");
        if (id != null) AlarmScheduler.cancel(getContext(), id);
        call.resolve();
    }

    @PluginMethod
    public void cancelByTask(PluginCall call) {
        String taskId = call.getString("taskId", "");
        for (AlarmStore.Alarm a : AlarmStore.all(getContext())) {
            if (taskId.equals(a.taskId)) AlarmScheduler.cancel(getContext(), a.id);
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        for (AlarmStore.Alarm a : AlarmStore.all(getContext())) {
            AlarmScheduler.cancel(getContext(), a.id);
        }
        call.resolve();
    }

    @PluginMethod
    public void getScheduled(PluginCall call) {
        JSArray arr = new JSArray();
        for (AlarmStore.Alarm a : AlarmStore.all(getContext())) {
            JSObject o = new JSObject();
            o.put("id", a.id);
            o.put("taskId", a.taskId);
            o.put("title", a.title);
            o.put("at", a.at);
            arr.put(o);
        }
        JSObject ret = new JSObject();
        ret.put("alarms", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (AlarmService.isRinging) {
            Intent i = new Intent(getContext(), AlarmService.class);
            i.setAction(AlarmService.ACTION_STOP);
            try {
                getContext().startService(i);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();
        ret.put("exactAlarm", AlarmScheduler.canScheduleExact(ctx));
        ret.put("notifications", NotificationManagerCompat.from(ctx).areNotificationsEnabled());

        boolean fullScreen = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreen = nm != null && nm.canUseFullScreenIntent();
        }
        ret.put("fullScreen", fullScreen);

        boolean battery = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            battery = pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }
        ret.put("batteryUnrestricted", battery);
        ret.put("manufacturer", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase());
        ret.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "app");
        String pkg = getContext().getPackageName();
        Intent intent;
        switch (target) {
            case "exact":
                intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg))
                    : appDetails(pkg);
                break;
            case "fullscreen":
                intent = Build.VERSION.SDK_INT >= 34
                    ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg))
                    : appDetails(pkg);
                break;
            case "battery":
                intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg))
                    : appDetails(pkg);
                break;
            case "notifications":
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                break;
            case "autostart":
                intent = new Intent();
                intent.setComponent(new ComponentName(
                    "com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
                break;
            case "miuiPermissions":
                intent = new Intent("miui.intent.action.APP_PERM_EDITOR");
                intent.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
                intent.putExtra("extra_pkgname", pkg);
                break;
            default:
                intent = appDetails(pkg);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (Exception e) {
            try {
                getContext().startActivity(appDetails(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    private Intent appDetails(String pkg) {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
    }

    /** Respaldo: crea una alarma en la app Reloj del sistema (solo hora y minuto). */
    @PluginMethod
    public void setSystemClockAlarm(PluginCall call) {
        Long at = call.getLong("at");
        if (at == null) {
            call.reject("Falta 'at'");
            return;
        }
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(at);
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM);
        i.putExtra(AlarmClock.EXTRA_HOUR, cal.get(Calendar.HOUR_OF_DAY));
        i.putExtra(AlarmClock.EXTRA_MINUTES, cal.get(Calendar.MINUTE));
        i.putExtra(AlarmClock.EXTRA_MESSAGE, "FocusTasks: " + call.getString("title", "Actividad"));
        i.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        i.putExtra(AlarmClock.EXTRA_VIBRATE, true);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        JSObject ret = new JSObject();
        try {
            getContext().startActivity(i);
            ret.put("created", true);
        } catch (Exception e) {
            ret.put("created", false);
        }
        call.resolve(ret);
    }
}

