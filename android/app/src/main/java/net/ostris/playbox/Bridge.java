package net.ostris.playbox;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** What the page can ask of the phone, as window.PlayBoxAndroid. See src/core/native.ts. */
final class Bridge {
    private final MainActivity activity;

    Bridge(MainActivity activity) {
        this.activity = activity;
    }

    /** The web Wake Lock API is missing in WebView; this does the same job. */
    @JavascriptInterface
    public void keepAwake(boolean on) {
        activity.keepScreenOn(on);
    }

    /** Saves a file the page made (a MIDI recording) into the phone's Downloads. */
    @JavascriptInterface
    public boolean saveFile(String name, String mime, String base64) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        byte[] data = Base64.decode(base64, Base64.DEFAULT);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = activity.getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                // The phone's own type for the extension, or it may tack another extension on.
                String ext = safe.substring(safe.lastIndexOf('.') + 1);
                String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                v.put(MediaStore.Downloads.MIME_TYPE, known != null ? known : "application/octet-stream");
                Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new Exception("no uri");
                try (OutputStream out = cr.openOutputStream(uri)) {
                    if (out == null) throw new Exception("no stream");
                    out.write(data);
                }
            } else {
                File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                try (OutputStream out = new FileOutputStream(new File(dir, safe))) {
                    out.write(data);
                }
            }
            toast("Saved to Downloads: " + safe);
            return true;
        } catch (Exception e) {
            toast("Could not save " + safe);
            return false;
        }
    }

    private void toast(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity, text, Toast.LENGTH_LONG).show());
    }
}
