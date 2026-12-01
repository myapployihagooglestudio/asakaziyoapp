package uz.asakaziyo.app;

import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

public class Application extends android.app.Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // Pre-warm TWA browser provider discovery for fast cold launch
        TwaProviderPicker.pickProvider(getPackageManager());
    }
}
