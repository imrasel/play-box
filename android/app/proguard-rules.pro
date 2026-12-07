# Methods the web page calls through window.PlayBoxAndroid.
-keepclassmembers class net.ostris.playbox.Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
