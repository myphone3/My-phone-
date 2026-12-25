package com.myphone.ayalon.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** לילה באיילון בטלוויזיה: מסך המשחק על כל המסך, והמסך לא נכבה באמצע */
public class MainActivity extends Activity {
    static final String HOST = "leil-mischak.vercel.app", HOME = "https://" + HOST + "/ayalon/tv";
    WebView web;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false); // הקלטות וסרטונים מתנגנים לבד
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL("https://" + HOST + "/", "<html dir=rtl><body style='font:5vh sans-serif;text-align:center;padding-top:35vh;background:#0D0E10;color:#fff'>אין חיבור לאינטרנט<br><br><button autofocus style='font-size:4vh;padding:2vh 6vh;border-radius:9vh;border:0' onclick=\"location.replace('" + HOME + "')\">לנסות שוב</button>", "text/html", "utf-8", null);
            }
        });
        setContentView(web);
        full();
        web.loadUrl(HOME);
    }

    void full() { web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY); }
    @Override protected void onResume() { super.onResume(); web.onResume(); full(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.__tvBack?window.__tvBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
}
