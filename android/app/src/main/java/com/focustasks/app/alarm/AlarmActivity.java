package com.focustasks.app.alarm;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.content.ContextCompat;

import com.focustasks.app.MainActivity;

import java.text.DateFormat;
import java.util.Date;

/** Pantalla completa de alarma que aparece encima de la pantalla de bloqueo. */
public class AlarmActivity extends Activity {

    private final BroadcastReceiver closeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finishAndRemoveTask();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showOverLockScreen();
        setContentView(buildUi(getIntent()));
        ContextCompat.registerReceiver(
            this, closeReceiver, new IntentFilter(AlarmService.ACTION_CLOSE_UI), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        setContentView(buildUi(intent));
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(closeReceiver);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // No cerrar con "atrás": hay que elegir Detener o Posponer
    }

    @SuppressWarnings("deprecation")
    private void showOverLockScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(10);
        t.setLayoutParams(lp);
        return t;
    }

    private Button button(String label, int bg, int fg) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(18));
        b.setBackground(d);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(62));
        lp.topMargin = dp(14);
        b.setLayoutParams(lp);
        return b;
    }

    private LinearLayout buildUi(Intent intent) {
        String title = intent.getStringExtra(AlarmService.EXTRA_TITLE);
        String subject = intent.getStringExtra(AlarmService.EXTRA_SUBJECT);
        if (title == null || title.isEmpty()) title = "Actividad pendiente";

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(40), dp(28), dp(40));
        GradientDrawable bg = new GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {Color.parseColor("#0B192C"), Color.parseColor("#3B0A1A")});
        root.setBackground(bg);

        root.addView(text("⏰", 72, Color.WHITE, false));
        root.addView(text("ALARMA FOCUSTASKS", 14, Color.parseColor("#FDA4AF"), true));
        root.addView(text(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()), 46, Color.WHITE, true));
        root.addView(text(title, 26, Color.WHITE, true));
        if (subject != null && !subject.isEmpty()) {
            root.addView(text(subject.toUpperCase(), 14, Color.parseColor("#5EEAD4"), true));
        }
        root.addView(text("Sonará hasta que la detengas", 13, Color.parseColor("#CBD5E1"), false));

        Button stop = button("DETENER ALARMA", Color.parseColor("#E11D48"), Color.WHITE);
        stop.setOnClickListener(v -> {
            sendToService(AlarmService.ACTION_STOP);
            finishAndRemoveTask();
        });
        root.addView(stop);

        Button snooze = button("Posponer 5 min", Color.parseColor("#1E293B"), Color.WHITE);
        snooze.setOnClickListener(v -> {
            sendToService(AlarmService.ACTION_SNOOZE);
            finishAndRemoveTask();
        });
        root.addView(snooze);

        Button open = button("Detener y abrir FocusTasks", Color.parseColor("#0F766E"), Color.WHITE);
        open.setOnClickListener(v -> {
            sendToService(AlarmService.ACTION_STOP);
            openApp();
        });
        root.addView(open);
        return root;
    }

    private void sendToService(String action) {
        int id = getIntent() != null ? getIntent().getIntExtra(AlarmService.EXTRA_ID, 0) : 0;
        if (id != 0 && AlarmService.ACTION_STOP.equals(action)) {
            AlarmScheduler.cancel(this, id);
        }
        Intent i = new Intent(this, AlarmService.class);
        i.setAction(action);
        i.putExtra(AlarmService.EXTRA_ID, id);
        try {
            startService(i);
        } catch (Exception ignored) {
        }
    }

    private void openApp() {
        Intent main = new Intent(this, MainActivity.class);
        main.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && km.isKeyguardLocked()) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override
                public void onDismissSucceeded() {
                    startActivity(main);
                    finishAndRemoveTask();
                }

                @Override
                public void onDismissCancelled() {
                    finishAndRemoveTask();
                }
            });
        } else {
            startActivity(main);
            finishAndRemoveTask();
        }
    }
}

