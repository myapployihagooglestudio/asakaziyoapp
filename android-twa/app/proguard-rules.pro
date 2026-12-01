# ASAKA ZIYO Google Play TWA — Verified R8 / ProGuard Rules
-keepattributes *Annotation*
-keepattributes Signature,InnerClasses,EnclosingMethod

# Preserve Trusted Web Activity entry points & DelegationService
-keep class uz.asakaziyo.app.Application { *; }
-keep class uz.asakaziyo.app.LauncherActivity { *; }
-keep class uz.asakaziyo.app.DelegationService { *; }

# Android Browser Helper & AndroidX Browser / SplashScreen
-keep class com.google.androidbrowserhelper.** { *; }
-keep class androidx.browser.** { *; }
-keep class androidx.core.splashscreen.** { *; }
-dontwarn com.google.androidbrowserhelper.**
