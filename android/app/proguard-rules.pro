# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ---- Simple Bible Memory (R8 is on for release builds) ----

# Our own code is small (the widgets and the bridge plugin), and Android and Capacitor find parts of it by name: the widget classes from the
# manifest, the plugin and its @PluginMethod methods through reflection. Keep all of it as it is.
-keep class app.simplebiblememory.** { *; }

# Capacitor plugins (ours and the libraries') are looked up by their annotations at runtime, and their methods are called from JavaScript.
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
}

# Keep file names and line numbers in crash reports (Play Console turns them back into readable names with the mapping file).
-keepattributes SourceFile,LineNumberTable,*Annotation*
-renamesourcefileattribute SourceFile

# The Firebase auth plugin has optional Facebook sign-in code. The app doesn't use Facebook, so its library isn't included; ignore the missing classes.
-dontwarn com.facebook.**
