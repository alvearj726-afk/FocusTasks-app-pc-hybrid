package com.focustasks.app.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receptor pasivo (V.2.0.9: las notificaciones ahora son simples vía LocalNotifications). */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(AlarmScheduler.EXTRA_ALARM_ID, Integer.MIN_VALUE);
        if (id != Integer.MIN_VALUE) {
            AlarmStore.remove(context, id);
        }
    }
}
