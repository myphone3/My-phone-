package com.myphone.tvremote

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * מסך הבית של "שלט מהפון": תמונות רקע מתחלפות, שעון ומזג אוויר גדולים,
 * שורת מועדפים למטה, ו"חץ למטה" פותח את כל האפליקציות.
 */
class HomeActivity : Activity() {

    private val main = Handler(Looper.getMainLooper())
    private val loader = Executors.newFixedThreadPool(2)

    // ===== מהירות =====
    // אייקונים ותמונות נשמרים בזיכרון: חזרה למסך הבית מציגה אותם מיד, בלי לטעון שוב
    private val icons = object : android.util.LruCache<String, Drawable>(160) {}
    private fun cachedIcon(key: String, load: () -> Drawable?): Drawable? = icons.get(key) ?: load()?.also { icons.put(key, it) }
    // טלוויזיה חלשה (זיכרון קטן): בלי זום מתמשך על תמונת הרקע - הוא תופס את המעבד בכל פריים ומאט את התזוזה בין האפליקציות
    private val weakTv by lazy {
        val am = getSystemService(ACTIVITY_SERVICE) as android.app.ActivityManager
        val mem = android.app.ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        am.isLowRamDevice || mem.totalMem < 3L * 1024 * 1024 * 1024
    }

    private lateinit var bgFront: ImageView
    private lateinit var bgBack: ImageView
    /** השכבות שמכסות את כל המסך. מציירים רק את מה שבאמת רואים: בטלוויזיה חלשה כל שכבה כזו מאטה את התזוזה */
    private lateinit var plainBg: View
    private lateinit var shade: View
    private lateinit var clock: TextView
    private lateinit var clockBox: View
    private lateinit var date: TextView
    private lateinit var greeting: TextView
    private lateinit var weatherTemp: TextView
    private lateinit var weatherText: TextView
    private lateinit var weatherBox: View
    private lateinit var favRow: LinearLayout
    private lateinit var drawer: FrameLayout
    private lateinit var grid: GridLayout
    private lateinit var recentRow: LinearLayout
    private lateinit var recentTitle: TextView
    private lateinit var drawerScroll: ScrollView
    /** מה שמאחורי רשימת האפליקציות - כשהיא פתוחה, אסור שהבחירה "תברח" אליו */
    private val behindDrawer = mutableListOf<ViewGroup>()

    private var apps: List<App> = emptyList()
    private var drawerOpen = false
    private var showHidden = false
    private var photoIndex = 0
    private var frontBitmap: Bitmap? = null
    private var favWidth = 200
    private val wifiIcons = mutableListOf<ImageView>()
    private var statusWifiIcon: ImageView? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    /**
     * ההגדרות של מסך הבית עצמו (מועדפים, מוסתרים, מזג אוויר) בקובץ משלו: מסך הבית רץ בתהליך נפרד,
     * ושני תהליכים שכותבים לאותו קובץ מוחקים זה לזה שינויים. בפעם הראשונה מעתיקים מהקובץ הישן.
     */
    private val prefs by lazy {
        val ui = getSharedPreferences("home_ui", Context.MODE_PRIVATE)
        if (!ui.getBoolean("migrated", false)) {
            val old = getSharedPreferences("home", Context.MODE_PRIVATE)
            ui.edit().apply {
                old.getString("favs2", null)?.let { putString("favs2", it) }
                old.getString("hidden", null)?.let { putString("hidden", it) }
                putBoolean("migrated", true)
            }.commit()
        }
        ui
    }

    private class App(val pkg: String, val label: String, val info: ResolveInfo)

    private val tick = object : Runnable {
        override fun run() {
            updateClock()
            main.postDelayed(this, 10_000)
        }
    }

    private val slideshow = object : Runnable {
        override fun run() {
            nextPhoto()
            main.postDelayed(this, PhotoStore.intervalSec(this@HomeActivity) * 1000L)
        }
    }

    private val photosChanged = object : android.content.BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            main.removeCallbacks(slideshow)
            if (!drawerOpen) main.post(slideshow)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // בשניות הראשונות של ההדלקה האחסון של האפליקציות עוד נעול, ואנדרואיד מציג רק מסך בית שיודע לעלות ככה.
        // אם לא היינו כזה - היה מופיע מסך היצרן. לכן מציגים רקע שלנו, ונטענים במלואנו ברגע שהאחסון נפתח.
        if (getSystemService(android.os.UserManager::class.java)?.isUserUnlocked == false) {
            locked = true
            setContentView(View(this).apply {
                background = GradientDrawable(
                    GradientDrawable.Orientation.TL_BR,
                    intArrayOf(Color.parseColor("#F79AC0"), Color.parseColor("#B794F6"), Color.parseColor("#6D5BD0")),
                )
            })
            main.post(waitUnlock)
            return
        }
        // מסך הבית רץ בתהליך נפרד (קל לסגור כשצריך זיכרון) - רק מעירים את השלט, שרץ בתהליך הראשי
        setContentView(buildScreen())
        // אחרי שהמסך כבר מוצג, כדי שלא יתחרו על המעבד בהדלקה
        main.postDelayed({ RemoteService.wake(this) }, 1500)
    }

    private var locked = false
    private val waitUnlock = object : Runnable {
        override fun run() {
            if (isFinishing || isDestroyed) return
            if (getSystemService(android.os.UserManager::class.java)?.isUserUnlocked != false) recreate()
            else main.postDelayed(this, 200)
        }
    }

    override fun onResume() {
        super.onResume()
        if (locked) return
        Speed.auto(this)
        watchWifi()
        main.post(tick)
        val filter = android.content.IntentFilter(PhotoStore.ACTION_CHANGED)
        if (android.os.Build.VERSION.SDK_INT >= 33) registerReceiver(photosChanged, filter, Context.RECEIVER_NOT_EXPORTED)
        else registerReceiver(photosChanged, filter)
        if (!drawerOpen) restartSlideshow()
        loadApps()
        loadWeather()
    }

    override fun onPause() {
        if (locked) { super.onPause(); return }
        networkCallback?.let { cb -> try { getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(cb) } catch (e: Exception) { } }
        networkCallback = null
        main.removeCallbacks(wifiCheck)
        main.removeCallbacks(tick)
        main.removeCallbacks(slideshow)
        try { unregisterReceiver(photosChanged) } catch (e: Exception) { }
        super.onPause()
    }

    /**
     * כשאפליקציה אחרת (למשל SmartTube) צריכה זיכרון - משחררים את התמונות והאייקונים של מסך הבית.
     * בטלוויזיה עם 1GB זה מה שמונע מאנדרואיד לסגור את השלט באמצע סרטון. הכל נטען מחדש כשחוזרים למסך הבית.
     */
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (locked) return
        // הטלוויזיה כבתה כשהמסך שלנו פתוח: משאירים אותו מוכן, כדי שבהדלקה יופיע מיד
        if (level == TRIM_MEMORY_UI_HIDDEN && !(getSystemService(POWER_SERVICE) as android.os.PowerManager).isInteractive) return
        if (level >= TRIM_MEMORY_UI_HIDDEN && !hasWindowFocus()) releaseMemory()
    }

    private fun releaseMemory() {
        main.removeCallbacks(slideshow)
        bgFront.animate().cancel(); bgBack.animate().cancel()
        bgFront.setImageDrawable(null); bgBack.setImageDrawable(null)
        bgFront.alpha = 0f; bgBack.alpha = 0f
        plainBg.visibility = View.VISIBLE
        frontBitmap?.let { if (!it.isRecycled) it.recycle() }
        frontBitmap = null
        grid.removeAllViews()
        favRow.removeAllViews()
        apps = emptyList()
        System.gc()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        // לחיצה על "בית" כשכבר נמצאים במסך הבית: סוגרים את רשימת האפליקציות
        if (drawerOpen) closeDrawer()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (drawerOpen) closeDrawer()
    }

    // ===== בניית המסך =====

    private fun buildScreen(): View {
        val root = FrameLayout(this).apply {
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(Color.parseColor("#1E1432"))
        }
        val match = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)

        // תמונות הרקע (שתי שכבות שמתחלפות ברכות). בלי תמונות: רקע צבעוני רך.
        plainBg = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(Color.parseColor("#F79AC0"), Color.parseColor("#B794F6"), Color.parseColor("#6D5BD0")),
            )
        }
        root.addView(plainBg, match)
        bgBack = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; alpha = 0f }
        bgFront = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; alpha = 0f }
        root.addView(bgBack, FrameLayout.LayoutParams(match))
        root.addView(bgFront, FrameLayout.LayoutParams(match))

        // הצללה עדינה למעלה ולמטה, כדי שהשעון והמועדפים ייקראו טוב על כל תמונה
        shade = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(Color.argb(110, 15, 8, 30), Color.argb(20, 15, 8, 30), Color.argb(30, 15, 8, 30), Color.argb(190, 15, 8, 30)),
            )
        }
        root.addView(shade, FrameLayout.LayoutParams(match))

        // שעון בסגנון אפל: תאריך קטן למעלה, שעה ענקית ודקה מתחתיו, מזג אוויר בשורה עדינה - הכול במרכז
        val clockBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
        }
        this.clockBox = clockBox
        date = text("", 24f, "#FFFFFF", weight = 500).apply { alpha = 0.92f; gravity = Gravity.CENTER }
        clock = text("", 150f, "#FFFFFF", weight = 250).apply {
            gravity = Gravity.CENTER
            includeFontPadding = false
            maxLines = 1
            isSingleLine = true
            setPadding(0, dp(-6), 0, dp(-4))
        }
        greeting = text("", 1f, "#FFFFFF").apply { visibility = View.GONE }
        listOf(date, clock).forEach { shadow(it); clockBox.addView(it, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)) }

        val wBox = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = rounded(Color.argb(55, 255, 255, 255), 999f, Color.argb(80, 255, 255, 255))
            setPadding(dp(18), dp(7), dp(18), dp(7))
            visibility = View.GONE
        }
        weatherTemp = text("", 22f, "#FFFFFF", weight = 600)
        weatherText = text("", 18f, "#FFFFFF", weight = 400).apply { alpha = 0.92f; setPaddingRelative(dp(16), 0, 0, 0) }
        wBox.addView(weatherTemp)
        wBox.addView(weatherText)
        weatherBox = wBox
        clockBox.addView(wBox, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(10)
        })
        root.addView(clockBox, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply {
            topMargin = dp(46)
        })

        // סמל WiFi קטן בפינה העליונה, כמו בשורת המצב של אפל
        // הוא גם כפתור: לחיצה פותחת את הגדרות ה-WiFi
        val statusWifi = ImageView(this).apply { setImageResource(R.drawable.ic_wifi_line); alpha = 0.95f }
        statusWifiIcon = statusWifi
        wifiIcons += statusWifi
        val wifiButton = FrameLayout(this).apply {
            isFocusable = true
            setOnClickListener { openWifi() }
            onFocusChangeListener = View.OnFocusChangeListener { v, focused ->
                v.animate().scaleX(if (focused) 1.2f else 1f).scaleY(if (focused) 1.2f else 1f).setDuration(160).start()
                v.background = if (focused) rounded(Color.argb(70, 255, 255, 255), 999f, Color.argb(160, 255, 255, 255)) else null
            }
            addView(statusWifi, FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER))
        }
        behindDrawer += wifiButton
        root.addView(wifiButton, FrameLayout.LayoutParams(dp(46), dp(46), Gravity.TOP or Gravity.LEFT).apply {
            leftMargin = dp(SAFE_SIDE - 10); topMargin = dp(22)
        })

        // שורת המועדפים - למטה
        val bottom = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
        }
        val favScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            isFillViewport = true
            clipChildren = false
            clipToPadding = false
            setPadding(dp(SAFE_SIDE), dp(18), dp(SAFE_SIDE), dp(12))
        }
        favRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_HORIZONTAL
            clipChildren = false
        }
        favScroll.addView(favRow)
        bottom.addView(favScroll)
        bottom.addView(text("כל האפליקציות\n⌄", 16f, "#FFFFFF", weight = 500).apply { setLineSpacing(0f, 0.85f) }.apply {
            alpha = 0.8f
            gravity = Gravity.CENTER
            shadow(this)
            // מרווח מהשוליים: הרבה טלוויזיות "חותכות" קצת מקצוות המסך
            setPadding(0, dp(2), 0, dp(SAFE_BOTTOM))
        }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        behindDrawer += bottom
        root.addView(bottom, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))

        // רשימת כל האפליקציות - נפתחת מלמטה, על כל רוחב המסך
        drawer = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(24, 15, 41))
            visibility = View.GONE
        }
        drawerScroll = ScrollView(this).apply { isVerticalScrollBarEnabled = false; clipToPadding = false }
        val drawerPage = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(DRAWER_PAD), dp(30), dp(DRAWER_PAD), dp(40))
        }
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titles = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titles.addView(text("כל האפליקציות", 28f, "#FFFFFF", weight = 700))
        titles.addView(text("לחיצה ארוכה על OK: מועדפים או הסתרה  ·  חזור: סגירה", 15f, "#C9B8F0"))
        header.addView(titles, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        // קיצורים: WiFi, הגדרות, ושלט מהפון
        header.addView(iconButton(R.drawable.ic_wifi_line) { openWifi() }.also { wifiIcons += (it as ViewGroup).getChildAt(0) as ImageView })
        header.addView(iconButton(R.drawable.ic_settings_line) { openSettings() })
        drawerPage.addView(header)
        // "המשך מאיפה שעצרתם": האפליקציות שנפתחו לאחרונה
        recentTitle = text("נפתחו לאחרונה", 18f, "#C9B8F0", weight = 600).apply { setPadding(0, dp(18), 0, dp(4)); visibility = View.GONE }
        drawerPage.addView(recentTitle)
        recentRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; clipChildren = false }
        drawerPage.addView(recentRow)
        drawerPage.addView(text("כל האפליקציות", 18f, "#C9B8F0", weight = 600).apply { setPadding(0, dp(14), 0, 0) })
        grid = GridLayout(this).apply {
            columnCount = GRID_COLUMNS
            clipChildren = false
            setPadding(0, dp(18), 0, 0)
        }
        drawerPage.addView(grid)
        drawerScroll.addView(drawerPage)
        drawer.addView(drawerScroll, FrameLayout.LayoutParams(match))
        root.addView(drawer, FrameLayout.LayoutParams(match))
        return root
    }

    /** כפתור עגול עם סמל בלבד (בסגנון אפל), בראש רשימת האפליקציות. "למעלה" ממנו סוגר את הרשימה. */
    private fun iconButton(icon: Int, onClick: () -> Unit): View {
        val button = FrameLayout(this).apply {
            isFocusable = true
            background = rounded(Color.argb(45, 255, 255, 255), 999f, Color.argb(80, 255, 255, 255))
            setOnClickListener { onClick() }
            onFocusChangeListener = focusAnimator(1.12f, light = true, round = true)
            setOnKeyListener { _, keyCode, event ->
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP && event.action == KeyEvent.ACTION_DOWN) { closeDrawer(); true } else false
            }
            layoutParams = LinearLayout.LayoutParams(dp(52), dp(52)).apply { marginStart = dp(14) }
        }
        button.addView(ImageView(this).apply { setImageResource(icon) }, FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER))
        return button
    }

    /**
     * WiFi מחובר עם אינטרנט שעובד: סמל לבן. אחרת: סמל אפור עם איקס קטן.
     * מתעדכן מיד כשהחיבור משתנה, ובנוסף נבדק כל 10 שניות.
     */
    private fun watchWifi() {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return
        fun online(caps: NetworkCapabilities?) = caps != null &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) &&
            (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))
        fun show(connected: Boolean) = main.post {
            wifiIcons.forEach { it.setImageResource(wifiDrawable(it, connected)) }
        }
        show(online(cm.getNetworkCapabilities(cm.activeNetwork)))
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                show(online(caps))
                // התחברתם לנקודה החמה: עכשיו אפשר להביא מזג אוויר
                if (online(caps)) main.post { loadWeather() }
            }
            override fun onLost(network: Network) { show(false) }
            override fun onUnavailable() { show(false) }
        }
        try {
            cm.registerDefaultNetworkCallback(callback)
            networkCallback = callback
        } catch (e: Exception) {
            Log.w("HomeActivity", "network callback", e)
        }
        main.removeCallbacks(wifiCheck)
        main.postDelayed(wifiCheck, 10_000)
    }

    /** בפינה של מסך הבית: אפור בהיר עם איקס (שיראו גם על תמונה). בכפתור שברשימה: אפור רגיל. */
    private fun wifiDrawable(view: ImageView, connected: Boolean) = when {
        connected -> R.drawable.ic_wifi_line
        view === statusWifiIcon -> R.drawable.ic_wifi_off_status
        else -> R.drawable.ic_wifi_off_line
    }

    private val wifiCheck = object : Runnable {
        override fun run() {
            val cm = getSystemService(ConnectivityManager::class.java) ?: return
            val caps = cm.getNetworkCapabilities(cm.activeNetwork)
            val connected = caps != null &&
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) &&
                (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))
            wifiIcons.forEach { it.setImageResource(wifiDrawable(it, connected)) }
            main.postDelayed(this, 10_000)
        }
    }

    private fun openWifi() {
        for (intent in listOf(
            Intent().setClassName("com.android.tv.settings", "com.android.tv.settings.connectivity.NetworkActivity"),
            Intent("android.settings.WIFI_SETTINGS").setPackage("com.android.tv.settings"),
            Intent(Settings.ACTION_WIFI_SETTINGS),
            Intent(Settings.ACTION_WIRELESS_SETTINGS),
        )) if (tryStart(intent)) return
        openSettings()
    }

    private fun updateClock() {
        val now = Date()
        clock.text = SimpleDateFormat("H:mm", Locale.getDefault()).format(now)
        date.text = SimpleDateFormat("EEEE, d בMMMM", Locale("iw")).format(now)
    }

    // ===== תמונות רקע =====

    private fun restartSlideshow() {
        main.removeCallbacks(slideshow)
        // אם כבר יש תמונה על המסך - לא מחליפים מיד בחזרה למסך הבית (חוסך עבודה ומהיר יותר)
        if (frontBitmap != null) main.postDelayed(slideshow, PhotoStore.intervalSec(this) * 1000L)
        else main.post(slideshow)
    }

    private fun nextPhoto() {
        val photos = PhotoStore.list(this)
        if (photos.isEmpty()) {
            plainBg.visibility = View.VISIBLE
            bgFront.animate().alpha(0f).setDuration(800).start()
            bgBack.alpha = 0f
            return
        }
        if (photos.size == 1 && frontBitmap != null) return
        photoIndex = (photoIndex + 1) % photos.size
        val file = photos[photoIndex]
        val w = resources.displayMetrics.widthPixels
        val h = resources.displayMetrics.heightPixels
        loader.execute {
            val bitmap = PhotoStore.decode(file, w, h) ?: return@execute
            main.post { if (drawerOpen) bitmap.recycle() else crossfadeTo(bitmap) }
        }
    }

    /**
     * מעבר רך לתמונה הבאה, עם זום איטי מאוד ("אפקט קן ברנס").
     * שתי שכבות קבועות: התמונה החדשה נכנסת לשכבה שלא מוצגת, ואז מחליפים ביניהן בהדרגה.
     */
    private fun crossfadeTo(bitmap: Bitmap) {
        val top = bgFront
        val bottom = bgBack
        val old = frontBitmap
        frontBitmap = bitmap
        val zoomMs = PhotoStore.intervalSec(this) * 1000L + 1600
        fun zoom(v: ImageView) {
            v.scaleX = 1f
            v.scaleY = 1f
            if (weakTv) return
            v.animate().scaleX(1.08f).scaleY(1.08f).setDuration(zoomMs).setInterpolator(LinearInterpolator()).start()
        }
        if (top.alpha > 0.5f) {
            bottom.setImageBitmap(bitmap)
            bottom.alpha = 1f
            zoom(bottom)
            plainBg.visibility = View.INVISIBLE
            top.animate().alpha(0f).setDuration(1400).setInterpolator(DecelerateInterpolator()).withEndAction {
                top.setImageDrawable(null)
                if (old != null && old !== bitmap) old.recycle()
            }.start()
        } else {
            top.setImageBitmap(bitmap)
            top.alpha = 0f
            zoom(top)
            // התמונה הראשונה נכנסת מהר, ורק ההחלפות שאחריה רכות ואיטיות
            top.animate().alpha(1f).setDuration(if (old == null) 350 else 1400).setInterpolator(DecelerateInterpolator()).withEndAction {
                bottom.setImageDrawable(null)
                bottom.alpha = 0f
                plainBg.visibility = View.INVISIBLE
                if (old != null && old !== bitmap) old.recycle()
            }.start()
        }
    }

    // ===== אפליקציות =====

    private fun loadApps() {
        loader.execute {
            val list = queryApps()
            main.post {
                // חוזרים למסך הבית בלי שהשתנה משהו - לא בונים הכל מחדש (זה מה שהאט את החזרה למסך)
                val same = list.map { it.pkg } == apps.map { it.pkg } && renderedFavs == favorites()
                apps = list
                if (!same || favRow.childCount == 0) render()
            }
        }
    }

    private fun queryApps(): List<App> {
        val result = LinkedHashMap<String, App>()
        for (category in listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)) {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(category)
            for (info in packageManager.queryIntentActivities(intent, 0)) {
                val pkg = info.activityInfo.packageName
                if (pkg in result) continue
                result[pkg] = App(pkg, labelOf(info), info)
            }
        }
        return result.values.sortedBy { it.label.lowercase(Locale.ROOT) }
    }

    /** קריאת השם מתוך כל אפליקציה איטית. שומרים אותו עד שהאפליקציה מתעדכנת. */
    private val labels = java.util.concurrent.ConcurrentHashMap<String, String>()
    private val labelStore by lazy { getSharedPreferences("home_labels", Context.MODE_PRIVATE) }
    private fun labelOf(info: ResolveInfo): String {
        val stamp = try { java.io.File(info.activityInfo.applicationInfo.sourceDir).lastModified() } catch (e: Exception) { 0L }
        val key = "${info.activityInfo.packageName}/${info.activityInfo.name}:$stamp:${Locale.getDefault()}"
        // נשמר גם לדיסק: אחרי הדלקה מהשקע הכרטיסים מופיעים בלי לפתוח כל אפליקציה מחדש
        return labels.getOrPut(key) {
            labelStore.getString(key, null) ?: info.loadLabel(packageManager).toString().also { labelStore.edit().putString(key, it).apply() }
        }
    }

    // רק מה שבחרתם מופיע במועדפים - אין ברירות מחדל
    private fun favorites(): MutableList<String> {
        val list = prefs.getString("favs2", "")!!.split('|').filter { it.isNotBlank() }.toMutableList()
        // פעם אחת: "מתכונים בגדול" נכנס לקיצורים במקום רשת 13 (אחר כך אפשר לשנות כרגיל)
        if (!prefs.getBoolean("swap_matkonim_v1", false)) {
            val recipes = "app.matkonim.tv"
            if (recipes !in list) {
                val i = list.indexOf("com.applicaster.iReshet")
                if (i >= 0) list[i] = recipes else list.add(recipes)
            }
            prefs.edit().putString("favs2", list.joinToString("|")).putBoolean("swap_matkonim_v1", true).apply()
        }
        return list
    }

    /**
     * ברשימת כל האפליקציות כל חץ ממשיך הלאה: בסוף שורה לשורה הבאה, מהשורה האחרונה חזרה להתחלה,
     * ובעמודה שחסרה בה אפליקציה - לקרובה ביותר. "נפתחו לאחרונה" היא השורה הראשונה.
     * המסך מימין לשמאל, אז "שמאלה" זה קדימה.
     */
    private fun wrapGridKey(v: View, keyCode: Int, event: KeyEvent): Boolean {
        if (event.action != KeyEvent.ACTION_DOWN) return false
        val recent = (0 until recentRow.childCount).map { recentRow.getChildAt(it) }
        val all = (0 until grid.childCount).map { grid.getChildAt(it) }
        val flat = recent + all
        val at = flat.indexOf(v)
        if (at < 0 || all.isEmpty()) return false
        val cols = grid.columnCount
        val inRecent = at < recent.size
        val i = at - recent.size // המקום ברשימה הגדולה (כשלא ב"נפתחו לאחרונה")
        val rtl = grid.layoutDirection == View.LAYOUT_DIRECTION_RTL
        val forward = if (rtl) KeyEvent.KEYCODE_DPAD_LEFT else KeyEvent.KEYCODE_DPAD_RIGHT
        val back = if (rtl) KeyEvent.KEYCODE_DPAD_RIGHT else KeyEvent.KEYCODE_DPAD_LEFT
        val target: View? = when (keyCode) {
            forward -> flat[(at + 1) % flat.size]
            back -> flat[(at - 1 + flat.size) % flat.size]
            KeyEvent.KEYCODE_DPAD_DOWN -> when {
                inRecent -> all[minOf(at, all.size - 1)]
                i + cols < all.size -> all[i + cols]
                i / cols < (all.size - 1) / cols -> all.last()
                else -> (recent.ifEmpty { all }).let { it[minOf(i % cols, it.size - 1)] }
            }
            KeyEvent.KEYCODE_DPAD_UP -> when {
                inRecent -> null // לכפתורים שלמעלה
                i >= cols -> all[i - cols]
                recent.isNotEmpty() -> recent[minOf(i, recent.size - 1)]
                else -> null
            }
            else -> null
        }
        return target?.requestFocus() ?: false
    }

    /** במועדפים: מהאחרון ממשיכים לראשון, ולהפך. */
    private fun wrapFavKey(v: View, keyCode: Int): Boolean {
        val n = favRow.childCount
        val i = favRow.indexOfChild(v.parent as? View ?: return false)
        if (n < 2 || i < 0) return false
        val step = when (keyCode) {
            KeyEvent.KEYCODE_DPAD_LEFT -> 1
            KeyEvent.KEYCODE_DPAD_RIGHT -> -1
            else -> return false
        }
        (favRow.getChildAt((i + step + n) % n) as? ViewGroup)?.getChildAt(0)?.requestFocus()
        return true
    }

    private fun hidden(): MutableSet<String> {
        val saved = prefs.getString("hidden", null)
        if (saved != null) return saved.split('|').filter { it.isNotBlank() }.toMutableSet()
        return apps.filter { JUNK.containsMatchIn(it.label) || JUNK.containsMatchIn(it.pkg.substringAfterLast('.')) }
            .map { it.pkg }.toMutableSet()
    }

    private var renderedFavs: List<String> = emptyList()

    private fun render() {
        val favs = favorites()
        renderedFavs = favs.toList()
        val hidden = hidden()
        val byPkg = apps.associateBy { it.pkg }
        val hadFocusInRow = favRow.hasFocus()

        favRow.removeAllViews()
        val favApps = favs.mapNotNull { byPkg[it] }
        val across = favApps.size.coerceIn(1, 5)
        favWidth = ((designWidth - SAFE_SIDE * 2 - 40 - across * FAV_GAP) / across).coerceAtMost(210)
        for (app in favApps) favRow.addView(favoriteCard(app))
        // חנות האפליקציות עוד לא מותקנת: כרטיס בולט בשורה הראשונה - לוחצים, והיא מותקנת
        if (apps.none { it.pkg == StoreInstaller.PKG }) favRow.addView(storeCard())
        if (favApps.isEmpty()) favRow.addView(addFavoriteCard())

        grid.removeAllViews()
        val visible = apps.filter { showHidden || it.pkg !in hidden }
        for (app in visible) grid.addView(appTile(app, dimmed = app.pkg in hidden))
        grid.addView(actionTile(if (showHidden) "🙈\nהסתר מוסתרות" else "👀\nהצג מוסתרות") {
            showHidden = !showHidden
            render()
        })

        if (!drawerOpen && (hadFocusInRow || currentFocus == null)) focusFirstFavorite()
    }

    private fun favoriteCard(app: App): View {
        val card = FrameLayout(this).apply {
            background = rounded(Color.WHITE, 22f)
            elevation = dp(6).toFloat()
            isFocusable = true
            clipToOutline = true
            outlineProvider = android.view.ViewOutlineProvider.BACKGROUND
        }
        val image = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
        card.addView(image, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        loader.execute {
            val w = sharpPx(favWidth); val h = w * 9 / 16
            val info = app.info.activityInfo
            val picture = cachedIcon("b:${app.pkg}:$w") {
                // התמונה של המתכונים בלי הכיתוב
                val own = if (app.pkg == "app.matkonim.tv") getDrawable(R.drawable.card_matkonim) else null
                IconMaker.banner(this, info, own, w, h) ?: IconMaker.card(this, info, w, h)
            }
            main.post { image.setImageDrawable(picture) }
        }
        card.setOnClickListener { launch(app) }
        card.setOnLongClickListener { showAppMenu(app); true }
        card.onFocusChangeListener = focusAnimator(1.12f)
        card.setOnKeyListener { v, keyCode, event ->
            when {
                event.action == KeyEvent.ACTION_DOWN && wrapFavKey(v, keyCode) -> true
                keyCode == KeyEvent.KEYCODE_DPAD_DOWN && event.action == KeyEvent.ACTION_DOWN -> { openDrawer(); true }
                keyCode == KeyEvent.KEYCODE_MENU && event.action == KeyEvent.ACTION_UP -> { showAppMenu(app); true }
                else -> false
            }
        }
        // רק התמונה, בלי שם מתחת (השם נשאר לקורא המסך)
        card.contentDescription = app.label
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            clipChildren = false
            addView(card, LinearLayout.LayoutParams(dp(favWidth), dp(favWidth * 9 / 16)))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                marginStart = dp(FAV_GAP / 2)
                marginEnd = dp(FAV_GAP / 2)
            }
        }
    }

    private fun storeCard(): View {
        val card = text("🛍️\nלהתקין את\nחנות האפליקציות", 16f, "#FFFFFF", bold = true).apply {
            gravity = Gravity.CENTER
            isFocusable = true
            background = rounded(Color.parseColor("#6D4BD8"), 22f, Color.argb(160, 255, 255, 255))
            setOnClickListener { installStore() }
            onFocusChangeListener = focusAnimator(1.12f)
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            addView(card, LinearLayout.LayoutParams(dp(favWidth), dp(favWidth * 9 / 16)))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { marginEnd = dp(FAV_GAP) }
        }
    }

    private fun addFavoriteCard(): View {
        val card = text("＋  הוספת מועדפים", 18f, "#FFFFFF", bold = true).apply {
            gravity = Gravity.CENTER
            isFocusable = true
            background = rounded(Color.argb(60, 255, 255, 255), 22f, Color.argb(140, 255, 255, 255))
            setOnClickListener {
                openDrawer()
                Toast.makeText(this@HomeActivity, "בחרו אפליקציה ולחצו לחיצה ארוכה על OK ← \"הוסף למועדפים\"", Toast.LENGTH_LONG).show()
            }
            onFocusChangeListener = focusAnimator(1.08f)
            setOnKeyListener { _, keyCode, event ->
                if (keyCode == KeyEvent.KEYCODE_DPAD_DOWN && event.action == KeyEvent.ACTION_DOWN) { openDrawer(); true } else false
            }
        }
        card.layoutParams = LinearLayout.LayoutParams(dp(260), dp(110))
        return card
    }

    private fun appTile(app: App, dimmed: Boolean): View {
        val tile = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            isFocusable = true
            // בלי בועה: רק האייקון. הבועה והמסגרת מופיעות רק על האפליקציה שעומדים עליה
            setPadding(dp(8), dp(8), dp(8), dp(8))
            alpha = if (dimmed) 0.45f else 1f
            contentDescription = app.label
        }
        val icon = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
        tile.addView(icon, LinearLayout.LayoutParams(dp(ICON), dp(ICON)))
        val ready = icons.get("i:" + app.pkg)
        if (ready != null) icon.setImageDrawable(ready)
        else loader.execute {
            val drawable = cachedIcon("i:" + app.pkg) { IconMaker.icon(this, app.info.activityInfo, sharpPx(ICON)) }
            main.post { icon.setImageDrawable(drawable) }
        }
        tile.setOnClickListener { launch(app) }
        tile.setOnLongClickListener { showAppMenu(app); true }
        tile.onFocusChangeListener = focusAnimator(1.12f, light = true)
        tile.setOnKeyListener { v, keyCode, event ->
            when {
                keyCode == KeyEvent.KEYCODE_MENU && event.action == KeyEvent.ACTION_UP -> { showAppMenu(app); true }
                else -> wrapGridKey(v, keyCode, event)
            }
        }
        tile.layoutParams = tileParams()
        return tile
    }

    private fun installStore() {
        if (StoreInstaller.busy) return
        Toast.makeText(this, "מוריד ומתקין את חנות האפליקציות…", Toast.LENGTH_LONG).show()
        Thread {
            val error = StoreInstaller.install(this)
            runOnUiThread {
                if (error == null) {
                    Toast.makeText(this, "✓ חנות האפליקציות הותקנה", Toast.LENGTH_LONG).show()
                    StoreInstaller.open(this)
                } else Toast.makeText(this, if (error == "no_adb") "צריך קודם לאשר את החיבור של השלט (ניפוי באגים)" else "ההתקנה לא הצליחה. נסו שוב בעוד דקה", Toast.LENGTH_LONG).show()
            }
        }.start()
    }

    private fun actionTile(label: String, onClick: () -> Unit): View = text(label, 14f, "#C9B8F0").apply {
        gravity = Gravity.CENTER
        isFocusable = true
        background = rounded(Color.argb(18, 255, 255, 255), 22f, Color.argb(60, 255, 255, 255))
        setOnClickListener { onClick() }
        setOnKeyListener { v, keyCode, event -> wrapGridKey(v, keyCode, event) }
        onFocusChangeListener = focusAnimator(1.1f, light = true)
        layoutParams = tileParams()
    }

    /** גודל משבצת שממלא את כל רוחב המסך בשורות שלמות. */
    private fun tileParams() = GridLayout.LayoutParams().apply {
        val usable = designWidth - DRAWER_PAD * 2
        val size = usable / GRID_COLUMNS - TILE_GAP * 2
        width = dp(size)
        height = dp(size)
        setMargins(dp(TILE_GAP), dp(TILE_GAP), dp(TILE_GAP), dp(TILE_GAP))
    }

    private fun loadRecent() {
        loader.execute {
            val recent = Apps.recent(this, GRID_COLUMNS)
            main.post {
                val byPkg = apps.associateBy { it.pkg }
                recentRow.removeAllViews()
                val list = recent.mapNotNull { byPkg[it.first] }
                recentTitle.visibility = if (list.isEmpty()) View.GONE else View.VISIBLE
                for (app in list) {
                    val tile = appTile(app, dimmed = false)
                    val p = tileParams()
                    tile.layoutParams = LinearLayout.LayoutParams(p.width, p.height).apply { setMargins(p.leftMargin, p.topMargin, p.rightMargin, p.bottomMargin) }
                    recentRow.addView(tile)
                }
            }
        }
    }

    private fun openDrawer() {
        if (drawerOpen) return
        drawerOpen = true
        setBehindFocusable(false)
        drawer.visibility = View.VISIBLE
        drawer.alpha = 0f
        drawer.translationY = dp(60).toFloat()
        drawer.animate().alpha(1f).translationY(0f).setDuration(180).setInterpolator(DecelerateInterpolator())
            .withEndAction { if (drawerOpen) showBackdrop(false) }.start()
        drawerScroll.scrollTo(0, 0)
        grid.getChildAt(0)?.requestFocus()
    }

    private fun focusFirstFavorite() {
        val first = favRow.getChildAt(0) ?: return
        if (first.isFocusable) first.requestFocus() else (first as? ViewGroup)?.getChildAt(0)?.requestFocus()
    }

    private fun closeDrawer() {
        if (!drawerOpen) return
        drawerOpen = false
        setBehindFocusable(true)
        showBackdrop(true)
        drawer.animate().alpha(0f).translationY(dp(60).toFloat()).setDuration(140)
            .withEndAction { if (!drawerOpen) drawer.visibility = View.GONE }.start()
        focusFirstFavorite()
    }

    private fun setBehindFocusable(on: Boolean) {
        for (v in behindDrawer) {
            v.descendantFocusability = if (on) ViewGroup.FOCUS_AFTER_DESCENDANTS else ViewGroup.FOCUS_BLOCK_DESCENDANTS
            if (v.childCount > 0 && v !is LinearLayout) v.isFocusable = on // כפתור ה-WiFi
            v.visibility = if (on) View.VISIBLE else View.INVISIBLE
        }
    }

    /** רשימת האפליקציות אטומה, אז כשהיא פתוחה אין טעם לצייר את התמונות והשעון שמאחוריה. */
    private fun showBackdrop(on: Boolean) {
        val state = if (on) View.VISIBLE else View.INVISIBLE
        for (v in listOf(bgBack, bgFront, shade, clockBox)) v.visibility = state
        plainBg.visibility = if (on && frontBitmap == null) View.VISIBLE else View.INVISIBLE
        main.removeCallbacks(slideshow)
        if (on) restartSlideshow()
    }

    private val ringLight by lazy { ring("#E9DDFF", 22, fill = true) }
    private val ringRound by lazy { ring("#E9DDFF", 999, fill = true) }
    private val ringCard by lazy { ring("#FFFFFF", 22, fill = false) }
    private fun ring(color: String, radius: Int, fill: Boolean) = GradientDrawable().apply {
        cornerRadius = dp(radius).toFloat()
        setStroke(dp(3), Color.parseColor(color))
        if (fill) setColor(Color.argb(46, 255, 255, 255))
    }

    /** בחירה מגדילה את הפריט ומוסיפה מסגרת צבעונית. */
    private fun focusAnimator(scale: Float, light: Boolean = false, round: Boolean = false) = View.OnFocusChangeListener { v, focused ->
        v.animate().scaleX(if (focused) scale else 1f).scaleY(if (focused) scale else 1f)
            .translationZ(if (focused) dp(12).toFloat() else 0f).setDuration(110).start()
        v.foreground = when {
            !focused -> null
            round -> ringRound
            light -> ringLight
            else -> ringCard
        }
    }

    private fun showAppMenu(app: App) {
        val favs = favorites()
        val hidden = hidden()
        val isFav = app.pkg in favs
        val isHidden = app.pkg in hidden
        val options = mutableListOf<Pair<String, () -> Unit>>()
        options += "▶  פתח" to { launch(app) }
        if (isFav) {
            options += "★  הסר מהמועדפים" to { favs.remove(app.pkg); saveFavs(favs) }
            options += "→  הזז שמאלה במועדפים" to {
                val i = favs.indexOf(app.pkg)
                if (i in 0 until favs.size - 1) { favs.removeAt(i); favs.add(i + 1, app.pkg); saveFavs(favs) }
            }
            options += "←  הזז ימינה במועדפים" to {
                val i = favs.indexOf(app.pkg)
                if (i > 0) { favs.removeAt(i); favs.add(i - 1, app.pkg); saveFavs(favs) }
            }
        } else {
            options += "☆  הוסף למועדפים" to { favs.add(app.pkg); saveFavs(favs) }
        }
        options += (if (isHidden) "👀  החזר לרשימה" else "🙈  הסתר") to {
            if (isHidden) hidden.remove(app.pkg) else hidden.add(app.pkg)
            saveHidden(hidden)
        }
        options += "ℹ  פרטי אפליקציה" to {
            tryStart(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${app.pkg}")))
            Unit
        }
        AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle(app.label)
            .setItems(options.map { it.first }.toTypedArray()) { _, which ->
                options[which].second()
                render()
            }
            .show()
    }

    private fun saveFavs(list: List<String>) = prefs.edit().putString("favs2", list.joinToString("|")).apply()
    private fun saveHidden(set: Set<String>) = prefs.edit().putString("hidden", set.joinToString("|")).apply()

    private fun launch(app: App) {
        val intent = packageManager.getLeanbackLaunchIntentForPackage(app.pkg)
            ?: packageManager.getLaunchIntentForPackage(app.pkg)
        if (intent != null) tryStart(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun openSettings() {
        for (intent in listOf(
            Intent().setClassName("com.android.tv.settings", "com.android.tv.settings.MainSettings"),
            Intent().setClassName("com.android.settings", "com.android.settings.Settings"),
            Intent(Settings.ACTION_SETTINGS),
        )) if (tryStart(intent)) return
    }

    private fun tryStart(intent: Intent): Boolean = try {
        startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (e: Exception) {
        false
    }

    // ===== מזג אוויר (לפי המיקום המשוער של החיבור לאינטרנט) =====

    @Volatile private var weatherBusy = false

    private fun loadWeather() {
        prefs.getString("weather2", null)?.let { showWeather(JSONObject(it)) }
        if (System.currentTimeMillis() - prefs.getLong("weather2_at", 0) in 0 until 30 * 60_000L) return
        val cm = getSystemService(ConnectivityManager::class.java)
        if (cm?.activeNetwork == null || weatherBusy) return // בלי אינטרנט: נשאר מזג האוויר האחרון
        weatherBusy = true
        // בנפרד מטעינת האייקונים, כדי שרשת איטית לא תעכב אותם
        Thread {
            try {
                val client = OkHttpClient.Builder().callTimeout(12, TimeUnit.SECONDS).build()
                fun get(url: String) = client.newCall(Request.Builder().url(url).build()).execute().use { it.body!!.string() }
                val place = try { JSONObject(get("https://ipwho.is/")) } catch (e: Exception) { JSONObject() }
                val lat = place.optDouble("latitude", 32.08)
                val lon = place.optDouble("longitude", 34.78)
                val forecast = JSONObject(get(
                    "https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon" +
                        "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1"
                ))
                val current = forecast.getJSONObject("current")
                val daily = forecast.getJSONObject("daily")
                val data = JSONObject()
                    .put("temp", Math.round(current.getDouble("temperature_2m")))
                    .put("code", current.getInt("weather_code"))
                    .put("max", Math.round(daily.getJSONArray("temperature_2m_max").getDouble(0)))
                    .put("min", Math.round(daily.getJSONArray("temperature_2m_min").getDouble(0)))
                    .put("city", place.optString("city", ""))
                prefs.edit().putString("weather2", data.toString()).putLong("weather2_at", System.currentTimeMillis()).apply()
                main.post { showWeather(data) }
            } catch (e: Exception) {
                Log.w("HomeActivity", "weather", e)
            } finally {
                weatherBusy = false
            }
        }.start()
    }

    private fun showWeather(data: JSONObject) {
        val code = data.optInt("code")
        weatherTemp.text = "${weatherIcon(code)}  ${data.optInt("temp")}°"
        weatherText.text = "${weatherName(code)}  ·  ${data.optInt("max")}° / ${data.optInt("min")}°"
        weatherBox.visibility = View.VISIBLE
    }

    private fun weatherIcon(code: Int) = when (code) {
        0 -> "☀️"
        1, 2 -> "🌤"
        3 -> "☁️"
        45, 48 -> "🌫"
        in 51..67, in 80..82 -> "🌧"
        in 71..77, 85, 86 -> "❄️"
        in 95..99 -> "⛈"
        else -> "🌡"
    }

    private fun weatherName(code: Int) = when (code) {
        0 -> "בהיר"
        1 -> "בהיר ברובו"
        2 -> "מעונן חלקית"
        3 -> "מעונן"
        45, 48 -> "ערפל"
        in 51..57 -> "טפטוף"
        in 61..67 -> "גשם"
        in 71..77, 85, 86 -> "שלג"
        in 80..82 -> "ממטרים"
        in 95..99 -> "סופת רעמים"
        else -> ""
    }

    // ===== עזרים לעיצוב =====

    /**
     * כל המידות מתוכננות למסך בגובה 540 יחידות, ומוגדלות לפי הטלוויזיה -
     * ככה המסך נראה אותו דבר בכל טלוויזיה ובכל רזולוציה.
     */
    private val unit by lazy { resources.displayMetrics.heightPixels / 540f }
    private val designWidth by lazy { (resources.displayMetrics.widthPixels / unit).toInt() }

    private fun dp(value: Int) = (value * unit).toInt()
    /** גודל בפיקסלים לתמונה שמוגדלת כשעומדים עליה (פי 1.12), כדי שגם אז תישאר חדה. */
    private fun sharpPx(value: Int) = Math.ceil(value * unit * 1.12).toInt()

    private fun text(value: String, size: Float, color: String, bold: Boolean = false, weight: Int = 0) = TextView(this).apply {
        text = value
        setTextSize(TypedValue.COMPLEX_UNIT_PX, size * unit)
        setTextColor(Color.parseColor(color))
        typeface = when {
            weight > 0 && android.os.Build.VERSION.SDK_INT >= 28 -> Typeface.create(Typeface.SANS_SERIF, weight, false)
            weight >= 600 -> Typeface.DEFAULT_BOLD
            bold -> Typeface.DEFAULT_BOLD
            else -> Typeface.DEFAULT
        }
    }

    private fun shadow(view: TextView) = view.setShadowLayer(dp(10).toFloat(), 0f, dp(2).toFloat(), Color.argb(130, 20, 10, 40))

    private fun rounded(color: Int, radiusDp: Float, stroke: Int? = null) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = if (radiusDp >= 999f) 9999f else radiusDp * unit
        if (stroke != null) setStroke(dp(1), stroke)
    }

    companion object {
        private const val GRID_COLUMNS = 8
        private const val SAFE_SIDE = 56
        private const val SAFE_BOTTOM = 30
        private const val FAV_GAP = 22
        private const val DRAWER_PAD = 48
        private const val TILE_GAP = 6
        private const val ICON = 76
        private val JUNK = Regex("launcher|webview|assist|remote ?service|tester|stub|provider|bridge|setup|wizard|^com\\.|^android", RegexOption.IGNORE_CASE)
    }
}
