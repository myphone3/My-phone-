package com.myphone.tvremote

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.PixelCopy
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView

/**
 * מסך מלא שמציג את השיקוף מהטלפון. "חזור" או "בית" בשלט סוגרים אותו.
 *
 * הגדלה אוטומטית: מסך של אייפון צר וארוך יותר ממסך טלוויזיה, ולכן סרטון (למשל מטלגרם) מופיע קטן
 * עם פסים שחורים מסביב. פעמיים בשנייה בודקים תמונה קטנה מהשיקוף: אם יש פסים שחורים מסביב לסרטון -
 * מגדילים בדיוק את הסרטון למסך מלא. כשהפסים נעלמים - חוזרים לתמונה המלאה.
 * OK בשלט מחליף בין "הגדלה אוטומטית" ל"תמיד כל המסך של הטלפון".
 */
class MirrorActivity : Activity(), MirrorServer.Screen {

    private lateinit var surfaceView: SurfaceView
    private lateinit var root: FrameLayout
    private lateinit var hint: TextView
    private lateinit var badge: TextView
    private val main = Handler(Looper.getMainLooper())
    private var videoW = 0
    private var videoH = 0
    private var hasSurface = false

    /** החלק של התמונה שמוצג כרגע על כל המסך (ביחידות של 0..1 מהתמונה). null = כל התמונה */
    private var crop: FloatArray? = null
    private val finder = ZoomFinder()
    /** תמיד מתחיל דלוק. OK בשלט מכבה רק לשיקוף הנוכחי - כדי שלחיצה בטעות לא תשאיר את כל השיקופים הבאים קטנים */
    private var autoZoom = true

    private val copyThread = HandlerThread("mirror-zoom").apply { start() }
    private val copyHandler = Handler(copyThread.looper)
    private var sample: Bitmap? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        surfaceView = SurfaceView(this)
        root.addView(surfaceView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT, Gravity.CENTER))
        hint = TextView(this).apply {
            text = "מתחבר לטלפון…"
            setTextColor(Color.WHITE)
            textSize = 22f
            gravity = Gravity.CENTER
        }
        root.addView(hint, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        badge = TextView(this).apply {
            setTextColor(Color.WHITE)
            textSize = 18f
            setPadding(36, 18, 36, 18)
            background = android.graphics.drawable.GradientDrawable().apply {
                cornerRadius = 60f
                setColor(Color.argb(170, 20, 10, 40))
            }
            visibility = View.GONE
        }
        root.addView(badge, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = 48 })
        setContentView(root)
        surfaceView.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(holder: SurfaceHolder) {
                hasSurface = true
                MirrorServer.attach(holder.surface)
                AirPlayServer.attach(holder.surface)
            }
            override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
            override fun surfaceDestroyed(holder: SurfaceHolder) {
                hasSurface = false
                MirrorServer.attach(null)
                AirPlayServer.attach(null)
            }
        })
    }

    override fun onResume() {
        super.onResume()
        MirrorServer.screen = this
        AirPlayServer.screen = this
        if (!MirrorServer.isActive && !AirPlayServer.isActive) finish()
        AirPlayServer.shownSize?.let { (w, h) -> onVideoSize(w, h) }
        if (MirrorServer.isActive) MirrorServer.lastSize?.let { (w, h) -> onVideoSize(w, h) }
        main.removeCallbacks(checkBars)
        main.postDelayed(checkBars, 700)
    }

    override fun onPause() {
        main.removeCallbacks(checkBars)
        if (MirrorServer.screen === this) MirrorServer.screen = null
        if (AirPlayServer.screen === this) AirPlayServer.screen = null
        super.onPause()
    }

    override fun onVideoSize(width: Int, height: Int) {
        if (width != videoW || height != videoH) {
            // סיבוב / אפליקציה אחרת - מתחילים בלי הגדלה, והבדיקה הבאה תחליט מחדש
            crop = null
            finder.reset()
        }
        videoW = width
        videoH = height
        hint.visibility = View.GONE
        // המשטח בגודל הווידאו עצמו; המסך מגדיל אותו (חוסך זיכרון ועבודה)
        if (width > 0 && height > 0) surfaceView.holder.setFixedSize(width, height)
        root.post { layoutVideo() }
    }

    /** ממקם את התמונה: כולה בתוך המסך, או - כשיש הגדלה - רק החלק של הסרטון, על כל המסך. */
    private fun layoutVideo() {
        val sw = root.width.toFloat()
        val sh = root.height.toFloat()
        val w = videoW.toFloat()
        val h = videoH.toFloat()
        if (sw <= 0 || sh <= 0 || w <= 0 || h <= 0) return
        val c = crop ?: floatArrayOf(0f, 0f, 1f, 1f)
        val cw = (c[2] - c[0]) * w
        val ch = (c[3] - c[1]) * h
        val fit = minOf(sw / cw, sh / ch)
        val fill = maxOf(sw / cw, sh / ch)
        // סרטון שכמעט מתאים למסך: ממלאים עד הקצה (חותכים לכל היותר 10%) במקום להשאיר מסגרת שחורה דקה
        val scale = if (crop != null && fit / fill >= 0.9f) fill else fit
        val vw = w * scale
        val vh = h * scale
        val cx = (c[0] + c[2]) / 2 * vw
        val cy = (c[1] + c[3]) / 2 * vh
        val params = FrameLayout.LayoutParams(vw.toInt(), vh.toInt(), Gravity.TOP or Gravity.LEFT).apply {
            leftMargin = (sw / 2 - cx).toInt()
            topMargin = (sh / 2 - cy).toInt()
        }
        surfaceView.layoutParams = params
    }

    // ===== זיהוי פסים שחורים =====

    private val checkBars = object : Runnable {
        override fun run() {
            main.postDelayed(this, 500)
            if (!autoZoom || !hasSurface || videoW <= 0 || videoH <= 0) return
            val bw = if (videoW >= videoH) 96 else 54
            val bh = (bw * videoH.toFloat() / videoW).toInt().coerceAtLeast(16)
            val bmp = sample?.takeIf { it.width == bw && it.height == bh && !it.isRecycled }
                ?: Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888).also { sample?.recycle(); sample = it }
            val forW = videoW
            val forH = videoH
            try {
                PixelCopy.request(surfaceView, bmp, { result ->
                    if (result == PixelCopy.SUCCESS) {
                        val lit = litMask(bmp)
                        main.post { onSample(lit, bw, bh, forW, forH) }
                    }
                }, copyHandler)
            } catch (e: Exception) {
            }
        }
    }

    private fun litMask(b: Bitmap): BooleanArray {
        val px = IntArray(b.width * b.height)
        b.getPixels(px, 0, b.width, 0, 0, b.width, b.height)
        return BooleanArray(px.size) { val p = px[it]; maxOf((p shr 16) and 0xff, (p shr 8) and 0xff, p and 0xff) > 20 }
    }

    private fun onSample(lit: BooleanArray, w: Int, h: Int, forW: Int, forH: Int) {
        // תמונה שצולמה לפני שהטלפון הסתובב - לא רלוונטית
        if (isFinishing || !autoZoom || forW != videoW || forH != videoH) return
        if (finder.feed(lit, w, h)) {
            crop = finder.crop?.let { c ->
                val m = 0.003f // קצת פנימה, כדי שלא יישאר קו שחור דק בקצה
                floatArrayOf(c[0] + m, c[1] + m, c[2] - m, c[3] - m)
            }
            layoutVideo()
        }
    }

    // ===== שלט =====

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER) {
            if (event.repeatCount == 0) toggleZoom()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    fun toggleZoom() {
        autoZoom = !autoZoom
        if (!autoZoom) {
            crop = null
            layoutVideo()
        }
        finder.reset()
        badge.text = if (autoZoom) "הגדלה אוטומטית של סרטונים: פועל" else "הגדלה אוטומטית: כבוי · כל המסך של הטלפון"
        badge.visibility = View.VISIBLE
        main.removeCallbacks(hideBadge)
        main.postDelayed(hideBadge, 2500)
    }

    private val hideBadge = Runnable { badge.visibility = View.GONE }

    override fun onEnded() {
        finish()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        MirrorServer.stop()
        AirPlayServer.stop()
        finish()
    }

    override fun onDestroy() {
        if (isFinishing && MirrorServer.isActive) MirrorServer.stop()
        if (isFinishing && AirPlayServer.isActive) AirPlayServer.stop()
        main.removeCallbacksAndMessages(null)
        copyThread.quitSafely()
        if (current === this) current = null
        super.onDestroy()
    }

    override fun onStart() {
        super.onStart()
        current = this
    }

    companion object {
        /** המסך הפתוח כרגע - כדי שכפתור "זום" בטלפון יוכל להחליף מצב */
        @Volatile var current: MirrorActivity? = null
            private set
    }
}
