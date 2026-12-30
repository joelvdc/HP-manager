package com.hpmanager.game;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** Hosts the game page that is bundled in the app's assets. */
public class MainActivity extends Activity {
    private static final int WRITE = 1, READ = 2;
    private static final long LARGEST = 32L << 20; // a career is about 1 MB
    /** How the last backup went. It waits here until the page has asked, also when the page is loading. */
    private static String outcome = "";
    private WebView web;
    private Store store;
    private int slot; // the career being backed up

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) slot = state.getInt("slot");
        store = new Store(getFilesDir());
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(Math.min(s.getTextZoom(), 115)); // respect larger text up to what the tables can hold
        web.addJavascriptInterface(store, "AndroidStore");
        web.addJavascriptInterface(new Screen(), "AndroidScreen");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true; // the game never leaves its own page
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                web = null;
                recreate(); // the career reloads from its last save
                return true;
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        root.addView(web);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl("file:///android_asset/index.html");
    }

    private void back() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.onAndroidBack ? window.onAndroidBack() : false", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { // Android 12 and older
        back();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.evaluateJavascript("window.onAndroidPause && window.onAndroidPause()", null);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) { // Android may close the app while the file chooser is open
        super.onSaveInstanceState(state);
        state.putInt("slot", slot);
    }

    /** Opens the phone's own file chooser. It gives access to the chosen file only, so no permission is needed. */
    @SuppressWarnings("deprecation")
    private void choose(Intent i, int code) {
        try {
            startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code);
        } catch (ActivityNotFoundException e) {
            tell("failed");
        }
    }

    /** Lets the page know that there is news about a backup. */
    private void tell(String what) {
        synchronized (MainActivity.class) {
            outcome = what;
        }
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.onBackup && window.onBackup()", null); });
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (result != RESULT_OK) return;
        Uri uri = data == null ? null : data.getData();
        int n = slot;
        new Thread(() -> tell(uri == null ? "failed" : code == WRITE ? writeBackup(n, uri) : readBackup(uri))).start();
    }

    private String writeBackup(int n, Uri uri) {
        try (InputStream in = new FileInputStream(store.file(n)); OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("no file");
            copy(in, out);
            return "saved";
        } catch (IOException | RuntimeException e) { // a file app may refuse in its own way
            try {
                DocumentsContract.deleteDocument(getContentResolver(), uri); // half a backup is worse than none
            } catch (IOException | RuntimeException ignored) {
                return "failed";
            }
            return "failed";
        }
    }

    private String readBackup(Uri uri) {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("no file");
            store.receive(in);
            return "";
        } catch (TooLarge e) {
            return "large";
        } catch (IOException | RuntimeException e) {
            return "failed";
        }
    }

    private static final class TooLarge extends IOException { }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[1 << 16];
        long all = 0;
        for (int n; (n = in.read(b)) > 0; out.write(b, 0, n)) if ((all += n) > LARGEST) throw new TooLarge();
    }

    /** Lets the page keep the screen lit while a match is being watched. */
    final class Screen {
        @JavascriptInterface
        public void awake(boolean on) {
            runOnUiThread(() -> { if (web != null) web.setKeepScreenOn(on); });
        }
    }

    /** The careers, one file for each slot in the app's private storage. The previous save survives a failed write. */
    final class Store {
        private final File dir, chosen;

        Store(File dir) {
            this.dir = dir;
            chosen = new File(dir, "backup.json");
        }

        /** The first slot has the name that the only career of older versions had. */
        File file(int n) {
            if (n < 1 || n > 3) throw new IllegalArgumentException("slot " + n);
            return new File(dir, n == 1 ? "career.json" : "career" + n + ".json");
        }

        private void write(File to, InputStream in) throws IOException {
            File temp = new File(dir, to.getName().replace(".json", ".tmp"));
            try (FileOutputStream out = new FileOutputStream(temp)) {
                copy(in, out);
                out.getFD().sync();
            } catch (IOException e) {
                temp.delete();
                throw e;
            }
            if (!temp.renameTo(to)) throw new IOException("not renamed");
        }

        private String text(File f) {
            try {
                return f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : "";
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public synchronized boolean save(int n, String json) {
            try {
                write(file(n), new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
                return true;
            } catch (IOException e) {
                return false;
            }
        }

        @JavascriptInterface
        public synchronized String load(int n) {
            return text(file(n));
        }

        /** The start of a career's file, with what the title screen shows of it. Empty only if there is no file. */
        @JavascriptInterface
        public synchronized String head(int n) {
            File f = file(n);
            if (!f.exists()) return "";
            byte[] b = new byte[2048];
            try (InputStream in = new FileInputStream(f)) {
                return new String(b, 0, Math.max(0, in.read(b)), StandardCharsets.UTF_8) + " ";
            } catch (IOException e) {
                return " ";
            }
        }

        @JavascriptInterface
        public synchronized boolean remove(int n) {
            return file(n).delete();
        }

        /** Opens the phone's file chooser to save a copy of a career. */
        @JavascriptInterface
        public void backup(int n, String name) {
            runOnUiThread(() -> {
                slot = n;
                choose(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), WRITE);
            });
        }

        /** Opens the phone's file chooser to open a backup. Some file apps change the type of a file, so every file can be chosen. */
        @JavascriptInterface
        public void pick() {
            runOnUiThread(() -> choose(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), READ));
        }

        @JavascriptInterface
        public String outcome() {
            synchronized (MainActivity.class) {
                String s = outcome;
                outcome = "";
                return s;
            }
        }

        /** Keeps the chosen backup until the page takes it. */
        synchronized void receive(InputStream in) throws IOException {
            write(chosen, in);
        }

        @JavascriptInterface
        public synchronized boolean waiting() {
            return chosen.exists();
        }

        @JavascriptInterface
        public synchronized String picked() {
            String s = text(chosen);
            chosen.delete();
            return s;
        }
    }
}
