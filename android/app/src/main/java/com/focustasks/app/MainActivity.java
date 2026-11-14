package com.focustasks.app;

import android.os.Bundle;

import com.focustasks.app.alarm.FocusAlarmPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusAlarmPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
