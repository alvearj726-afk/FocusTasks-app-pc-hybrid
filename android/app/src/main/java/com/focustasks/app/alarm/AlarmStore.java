package com.focustasks.app.alarm;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Persistencia simple de las alarmas nativas de FocusTasks.
 * Se guardan en SharedPreferences para poder reprogramarlas tras reiniciar el celular.
 */
public final class AlarmStore {

    private static final String PREFS = "focus_native_alarms";

    private AlarmStore() {}

    public static final class Alarm {
        public int id;
        public String taskId = "";
        public String title = "Actividad pendiente";
        public String subject = "";
        public long at;

        JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id);
                o.put("taskId", taskId);
                o.put("title", title);
                o.put("subject", subject);
                o.put("at", at);
            } catch (Exception ignored) {
            }
            return o;
        }

        static Alarm fromJson(String raw) {
            try {
                JSONObject o = new JSONObject(raw);
                Alarm a = new Alarm();
                a.id = o.getInt("id");
                a.taskId = o.optString("taskId", "");
                a.title = o.optString("title", "Actividad pendiente");
                a.subject = o.optString("subject", "");
                a.at = o.getLong("at");
                return a;
            } catch (Exception e) {
                return null;
            }
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void save(Context c, Alarm a) {
        prefs(c).edit().putString(String.valueOf(a.id), a.toJson().toString()).commit();
    }

    public static Alarm get(Context c, int id) {
        String raw = prefs(c).getString(String.valueOf(id), null);
        return raw == null ? null : Alarm.fromJson(raw);
    }

    public static void remove(Context c, int id) {
        prefs(c).edit().remove(String.valueOf(id)).commit();
    }

    public static List<Alarm> all(Context c) {
        List<Alarm> list = new ArrayList<>();
        for (Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) {
            if (e.getValue() instanceof String) {
                Alarm a = Alarm.fromJson((String) e.getValue());
                if (a != null) list.add(a);
            }
        }
        return list;
    }
}

