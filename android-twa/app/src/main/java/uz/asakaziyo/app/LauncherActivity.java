package uz.asakaziyo.app;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;

/**
 * ASAKA ZIYO — Unified Web + Android Trusted Web Activity (TWA) Launcher (v9.0.0).
 *
 * Opens the real production ASAKA ZIYO Web App / PWA inside an immersive verified
 * Trusted Web Activity (zero browser bar when /.well-known/assetlinks.json matches
 * the active release / Play App Signing certificate).
 *
 * Guarantees 100% UI, design system, localization (5 languages), authentication,
 * Firestore/Supabase sync, Masjid TV, Quran audio, and admin-managed content parity
 * with the ASAKA ZIYO Web App.
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final int REQUEST_POST_NOTIFICATIONS = 1001;
    private static final String PREFS_NAME = "asaka_ziyo_twa_prefs";
    private static final String KEY_NOTIF_PROMPTED = "notif_permission_prompted_v9";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        requestNotificationPermissionOnce();
        super.onCreate(savedInstanceState);
    }

    @Override
    protected Uri getLaunchingUrl() {
        // Preserves deep links (e.g. /quran, /prayer-times, /media, /dhikr, /display) verbatim
        return super.getLaunchingUrl();
    }

    private void requestNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        if (prefs.getBoolean(KEY_NOTIF_PROMPTED, false)) {
            return;
        }
        prefs.edit().putBoolean(KEY_NOTIF_PROMPTED, true).apply();
        ActivityCompat.requestPermissions(
                this,
                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                REQUEST_POST_NOTIFICATIONS
        );
    }
}
