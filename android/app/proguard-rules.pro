# ============================================================
# Claw (YueSheng Writing Coach) ProGuard Rules
# ============================================================

# Hermes JS Engine (critical - runtime crash without this)
-keep class com.facebook.hermes.** { *; }
-dontwarn com.facebook.hermes.**

# React Native core
-keep class com.facebook.react.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-dontwarn com.facebook.react.**

# Expo Modules
-keep class expo.modules.** { *; }
-dontwarn expo.modules.**

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.swmansion.common.** { *; }

# Project application code
-keep class com.yuesheng.writingcoach.** { *; }

# SQLite (expo-sqlite)
-keep class org.sqlite.** { *; }
-dontwarn org.sqlite.**

# Keep native methods (JNI bridge)
-keepclasseswithmembernames class * {
    native <methods>;
}

# Keep View constructors (used by React Native view manager)
-keepclassmembers class * extends com.facebook.react.uimanager.ViewManager {
    <init>(...);
}

# Keep enumerations
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
