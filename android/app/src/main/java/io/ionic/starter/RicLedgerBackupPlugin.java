package io.ionic.starter;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "RicLedgerBackup")
public class RicLedgerBackupPlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String contents = call.getString("contents");
        String filename = call.getString("filename");
        if (contents == null || contents.length() > 25 * 1024 * 1024 || filename == null) {
            call.reject("Invalid backup file.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "saveResult");
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        Uri uri = result.getData().getData();
        String contents = call.getString("contents");
        if (uri == null || contents == null) {
            call.reject("Could not open the backup destination.");
            return;
        }
        new Thread(() -> {
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("No output stream");
                output.write(contents.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException e) {
                call.reject("Could not write the backup file.");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }
}
