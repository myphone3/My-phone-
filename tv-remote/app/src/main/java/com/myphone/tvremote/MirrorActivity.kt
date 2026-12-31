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
 * OK בשלט מחליף: הגדלה אוטומטית / מילוי כל המסך / כל המסך של הטלפון. חץ למעלה ולמטה: בהירות.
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
    /** החישוב רץ ברקע (copyHandler), כדי שהמסך והשלט יגיבו מיד גם בטלוויזיה חלשה */
    private val finder = ZoomFinder()
    @Volatile private var zoomRound = 0
    @Volatile private var sampling = false
    /** תמיד מתחיל באוטומטי. OK בשלט משנה רק לשיקוף הנוכחי - כדי שלחיצה בטעות לא תשאיר את כל השיקופים הבאים קטנים */
    private var mode = AUTO
    private val autoZoom get() = mode != WHOLE
    /** null = הטלוויזיה לא תומכת, ומציגים ישירות כמו קודם */
    private var renderer: MirrorRenderer? = null
    private var brightness = 1

    private val copyThread = HandlerThread("mirror-zoom").apply { start() }
    private val copyHandler = Handler(copyThread.looper)
    private var sample: Bitmap? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        brightness = getSharedPreferences("mirror", MODE_PRIVATE).getInt("brightness", 1).coerceIn(0, GAMMA.size - 1)
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        surfaceView = SurfaceView(this)
        val (outW, outH) = outputSize()
        surfaceView.holder.setFixedSize(outW, outH)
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
                renderer = MirrorRenderer.create(holder.surface, outW, outH)
                AirPlayServer.onLog("mirror screen ${root.width}x${root.height} out=${outW}x$outH gl=${renderer != null}")
                renderer?.setGamma(GAMMA[brightness])
                val target = renderer?.input ?: holder.surface
                MirrorServer.attach(target)
                AirPlayServer.attach(target)
                layoutVideo()
            }
            override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
            override fun surfaceDestroyed(holder: SurfaceHolder) {
                hasSurface = false
                MirrorServer.attach(null)
                AirPlayServer.attach(null)
                renderer?.release()
                renderer = null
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
            resetZoom()
        }
        videoW = width
        videoH = height
        hint.visibility = View.GONE
        // בלי הציור שלנו: המשטח בגודל הווידאו עצמו, והמסך מגדיל אותו
        if (hasSurface && renderer == null && width > 0 && height > 0) surfaceView.holder.setFixedSize(width, height)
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
        // סרטון שכמעט מתאים למסך: ממלאים עד הקצה (חותכים לכל היותר 12%) במקום להשאיר מסגרת שחורה דקה.
        // במצב "מילוי" ממלאים גם כשצריך לחתוך יותר - אבל לא מסך עומד של טלפון, שהיה נשאר ממנו רק פס
        val keep = fit / fill
        val scale = if ((crop != null && keep >= 0.88f) || (mode == FILL && keep >= 0.6f)) fill else fit
        val vw = w * scale
        val vh = h * scale
        val cx = (c[0] + c[2]) / 2 * vw
        val cy = (c[1] + c[3]) / 2 * vh
        renderer?.let { r ->
            val l = (sw / 2 - cx) / sw
            val t = (sh / 2 - cy) / sh
            r.setPlace(l, t, l + vw / sw, t + vh / sh)
            return
        }
        if (!hasSurface) return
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
            if (!autoZoom || !hasSurface || videoW <= 0 || videoH <= 0 || sampling) return
            val round = zoomRound
            // מספיק עדין כדי למצוא את הקצה של הסרטון בדיוק, בלי להשאיר פס שחור דק
            val bw = if (videoW >= videoH) 192 else 120
            val bh = (bw * videoH.toFloat() / videoW).toInt().coerceAtLeast(16)
            renderer?.let { r ->
                r.sample(bw, bh) { lit -> sampling = true; copyHandler.post { onSample(lit, bw, bh, round) } }
                return
            }
            val bmp = sample?.takeIf { it.width == bw && it.height == bh && !it.isRecycled }
                ?: Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888).also { sample?.recycle(); sample = it }
            try {
                PixelCopy.request(surfaceView, bmp, { result ->
                    if (result == PixelCopy.SUCCESS) {
                        onSample(litMask(bmp), bw, bh, round)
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

    /** רץ ברקע */
    private fun onSample(lit: BooleanArray, w: Int, h: Int, round: Int) {
        try {
            if (round != zoomRound) return // הטלפון הסתובב או שהמצב השתנה בינתיים
            if (!finder.feed(lit, w, h)) return
            val m = 0.003f // קצת פנימה, כדי שלא יישאר קו שחור דק בקצה
            val next = finder.crop?.let { c -> floatArrayOf(c[0] + m, c[1] + m, c[2] - m, c[3] - m) }
            main.post {
                if (round == zoomRound && !isFinishing) { crop = next; layoutVideo() }
            }
        } finally {
            sampling = false
        }
    }

    private fun resetZoom() {
        zoomRound++
        crop = null
        copyHandler.post { finder.reset() }
    }

    // ===== שלט =====

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER) {
            if (event.repeatCount == 0) toggleZoom()
            return true
        }
        if (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
            changeBrightness(if (keyCode == KeyEvent.KEYCODE_DPAD_UP) 1 else -1)
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    fun toggleZoom() {
        mode = (mode + 1) % 3
        resetZoom()
        layoutVideo()
        showBadge(when (mode) {
            AUTO -> "הגדלה אוטומטית של סרטונים"
            FILL -> "מילוי כל המסך (הקצוות נחתכים קצת)"
            else -> "כל המסך של הטלפון, בלי הגדלה"
        })
    }

    private fun changeBrightness(step: Int) {
        if (renderer == null) return showBadge("אי אפשר לשנות בהירות בטלוויזיה הזו")
        brightness = (brightness + step).coerceIn(0, GAMMA.size - 1)
        getSharedPreferences("mirror", MODE_PRIVATE).edit().putInt("brightness", brightness).apply()
        renderer?.setGamma(GAMMA[brightness])
        showBadge("בהירות השיקוף: ${brightness + 1} מתוך ${GAMMA.size}")
    }

    private fun showBadge(message: String) {
        badge.text = message
        badge.visibility = View.VISIBLE
        main.removeCallbacks(hideBadge)
        main.postDelayed(hideBadge, 2500)
    }

    /** גודל הציור: כמו המסך האמיתי, עד Full HD (יותר מזה רק מכביד) */
    private fun outputSize(): Pair<Int, Int> {
        @Suppress("DEPRECATION")
        val m = windowManager.defaultDisplay.mode
        return if (maxOf(m.physicalWidth, m.physicalHeight) >= 1600) 1920 to 1080 else 1280 to 720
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
        private const val AUTO = 0
        private const val FILL = 1
        private const val WHOLE = 2
        private val GAMMA = floatArrayOf(1f, 0.85f, 0.73f, 0.63f, 0.54f)

        /** המסך הפתוח כרגע - כדי שכפתור "זום" בטלפון יוכל להחליף מצב */
        @Volatile var current: MirrorActivity? = null
            private set
    }
}
