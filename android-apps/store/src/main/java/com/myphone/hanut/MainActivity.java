package com.myphone.hanut;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PendingIntent;
import android.app.UiModeManager;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * חנות האפליקציות: מציגה את אתר החנות, ונותנת לו להתקין, לעדכן ולפתוח — רק את האפליקציות שלנו.
 * מורידים רק מהכתובות שב-ALLOWED, ורק הדף של החנות מקבל את הגשר.
 */
public class MainActivity extends Activity {
    static final String HOST = "apps-store-silk.vercel.app";
    static final String[] ALLOWED = {
        "https://github.com/myphone3/My-phone-/releases/download/",
        "https://matkonim-myphone3.vercel.app/matkonim-tv.apk",
    };
    static MainActivity current;
    static volatile CountDownLatch waiting;
    WebView web;
    final ExecutorService queue = Executors.newSingleThreadExecutor(); // התקנה אחת בכל פעם

    boolean tv() {
        UiModeManager m = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        return (m != null && m.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) || getPackageManager().hasSystemFeature(PackageManager.FEATURE_LEANBACK);
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = this;
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost()) && "https".equals(r.getUrl().getScheme())) return false;
                browse(r.getUrl().toString());
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                v.loadDataWithBaseURL("https://" + HOST + "/", "<html dir=rtl><meta name=viewport content='width=device-width'><body style='font:20px sans-serif;text-align:center;padding:30vh 24px 0;background:#1c1430;color:#fff'>אין חיבור לאינטרנט<br><br><button autofocus style='font-size:20px;padding:12px 28px;border-radius:30px;border:0' onclick=\"location.replace('" + home() + "')\">לנסות שוב</button>", "text/html", "utf-8", null);
            }
        });
        web.addJavascriptInterface(new Bridge(), "HanutApp");
        setContentView(web);
        web.loadUrl(home());
    }

    String home() { return "https://" + HOST + (tv() ? "/tv" : "/"); }

    class Bridge {
        /** {"pkg": {"v": versionCode, "t": מתי הותקן/עודכן}} */
        @JavascriptInterface public String installed(String pkgs) {
            JSONObject out = new JSONObject();
            try {
                JSONArray a = new JSONArray(pkgs);
                for (int i = 0; i < a.length(); i++) {
                    try {
                        PackageInfo p = getPackageManager().getPackageInfo(a.getString(i), 0);
                        out.put(a.getString(i), new JSONObject().put("v", p.versionCode).put("t", p.lastUpdateTime));
                    } catch (PackageManager.NameNotFoundException ignored) { }
                }
            } catch (Exception ignored) { }
            return out.toString();
        }
        @JavascriptInterface public void install(String url, String pkg, String key) {
            boolean ok = false;
            for (String s : ALLOWED) ok |= url.startsWith(s) && !url.contains("..");
            if (!ok) { tell("fail", key, 0); return; }
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                tell("permission", key, 0);
                runOnUiThread(() -> {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
                    catch (Exception e) { try { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); } catch (Exception ignored) { } }
                });
                return;
            }
            queue.execute(() -> run(url, pkg, key));
        }
        @JavascriptInterface public void open(String pkg) {
            Intent i = tv() ? getPackageManager().getLeanbackLaunchIntentForPackage(pkg) : null;
            if (i == null) i = getPackageManager().getLaunchIntentForPackage(pkg);
            if (i != null) startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        @JavascriptInterface public void web(String url) { if (url.startsWith("https://")) browse(url); }
        @JavascriptInterface public void share(String text) {
            startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null));
        }
    }

    void browse(String url) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { } }

    void run(String url, String pkg, String key) {
        PackageInstaller pi = getPackageManager().getPackageInstaller();
        int id = -1;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            if (c.getResponseCode() != 200) throw new Exception("http " + c.getResponseCode());
            long size = c.getContentLength();
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(pkg); // המערכת מסרבת לקובץ של אפליקציה אחרת
            if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            id = pi.createSession(sp);
            try (PackageInstaller.Session s = pi.openSession(id)) {
                try (InputStream in = c.getInputStream(); OutputStream o = s.openWrite("app.apk", 0, size > 0 ? size : -1)) {
                    byte[] buf = new byte[65536];
                    long got = 0; int n, last = -1;
                    while ((n = in.read(buf)) > 0) {
                        o.write(buf, 0, n); got += n;
                        int pc = size > 0 ? (int) (got * 100 / size) : 0;
                        if (pc / 4 != last / 4) { last = pc; tell("progress", key, pc); }
                    }
                    s.fsync(o);
                }
                tell("installing", key, 0);
                CountDownLatch l = new CountDownLatch(1);
                waiting = l;
                Intent i = new Intent(this, InstallReceiver.class).putExtra("key", key);
                int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getBroadcast(this, id, i, f).getIntentSender());
                // מחכים לתשובה לפני ההתקנה הבאה, כדי שלא יקפצו כמה מסכי אישור יחד
                if (!l.await(3, TimeUnit.MINUTES)) tell("fail", key, 0);
            }
        } catch (Exception e) {
            if (id >= 0) try { pi.abandonSession(id); } catch (Exception ignored) { }
            tell("fail", key, 0);
        }
    }

    static void finished(String key, boolean ok) {
        CountDownLatch l = waiting;
        if (l != null) l.countDown();
        if (current != null) current.tell(ok ? "done" : "fail", key, 0);
    }

    void tell(String ev, String key, int x) {
        runOnUiThread(() -> web.evaluateJavascript("window.onStore&&onStore(" + JSONObject.quote(ev) + "," + JSONObject.quote(key) + "," + x + ")", null));
    }

    @Override protected void onResume() { super.onResume(); web.evaluateJavascript("window.onStoreResume&&onStoreResume()", null); }
    @Override protected void onDestroy() { if (current == this) current = null; queue.shutdown(); super.onDestroy(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.__back?__back():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
}
