package com.myphone.haiy.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.Locale;

/** האי שלנו בטלוויזיה: מסך המשחק על כל המסך, והמסך לא נכבה באמצע */
public class MainActivity extends Activity {
    static final String HOST = "haishelanu.vercel.app", HOME = "https://" + HOST + "/tv";
    WebView web;
    TextToSpeech tts;
    volatile boolean hebrew;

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
        voice();
        web.addJavascriptInterface(new Coco(), "CocoTTS");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL("https://" + HOST + "/", "<html dir=rtl><body style='font:5vh sans-serif;text-align:center;padding-top:35vh;background:#0c4a66;color:#fff'>אין חיבור לאינטרנט<br><br><button autofocus style='font-size:4vh;padding:2vh 6vh;border-radius:9vh;border:0' onclick=\"location.replace('" + HOME + "')\">לנסות שוב</button>", "text/html", "utf-8", null);
            }
        });
        setContentView(web);
        full();
        web.loadUrl(HOME);
    }

    /** הקול של קוקו: ב-WebView אין דיבור, אז הדף מדבר דרך מנוע הדיבור של הטלוויזיה */
    class Coco {
        @JavascriptInterface public boolean ready() { return hebrew; }
        @JavascriptInterface public void say(String s) { if (hebrew && s != null) tts.speak(s.length() > 300 ? s.substring(0, 300) : s, TextToSpeech.QUEUE_FLUSH, null, "coco"); }
        @JavascriptInterface public void stop() { if (hebrew) tts.stop(); }
    }

    void voice() {
        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) return;
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { beak(true); }
                @Override public void onDone(String id) { beak(false); }
                @Override public void onError(String id) { beak(false); }
            });
            tts.setPitch(1.55f);
            tts.setSpeechRate(1.08f);
            hebrew = tts.setLanguage(new Locale("he", "IL")) >= TextToSpeech.LANG_AVAILABLE;
        });
    }

    void beak(boolean on) { runOnUiThread(() -> web.evaluateJavascript("window.__coco&&__coco(" + on + ")", null)); }

    void full() { web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY); }
    @Override protected void onResume() { super.onResume(); web.onResume(); full(); }
    @Override protected void onDestroy() { hebrew = false; if (tts != null) tts.shutdown(); super.onDestroy(); }
    @Override protected void onPause() { if (hebrew) tts.stop(); web.onPause(); super.onPause(); }
    @Override public void onBackPressed() {
        web.evaluateJavascript("window.__tvBack?window.__tvBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
}
