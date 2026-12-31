package com.myphone.tvremote

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.content.Intent
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * שירות נגישות שהמערכת מפעילה בעצמה בכל הדלקה של הטלוויזיה ושומרת עליו חי.
 * ככה השלט עולה לבד בלי לפתוח את האפליקציה, ולא נסגר באמצע.
 * בנוסף הוא משמש את העכבר: יודע מה נמצא מתחת לסמן, ו"נוגע" במסך מהר.
 */
class RemoteAccessibility : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        // הטלוויזיה עכשיו עלתה: קודם כל המסך שלנו, ורק אחר כך שאר החלקים (שלט, שיקוף, אינטרנט)
        // גם אם השירות נסגר בזמן שהטלוויזיה הייתה כבויה ועלה רק אחרי שנדלקה - זו הדלקה לכל דבר
        val missedWake = PowerWatch.missedWake(this)
        val booted = android.os.SystemClock.elapsedRealtime() < 180_000 || missedWake
        if (booted) {
            markWake("service connected")
            if (homeTakeover(this)) openOurHome()
        }
        kick()
        android.os.Handler(mainLooper).postDelayed({ RemoteService.start(this) }, 300)
        if (!booted) return // השירות רק הופעל מחדש באמצע צפייה - לא קופצים למסך הבית
        // בהדלקה: אם הטלוויזיה פתחה את מסך הבית של היצרן - מחליפים מיד לשלנו
        // אחרי הדלקה מלאה (גם מהשקע) הטלוויזיה עולה לאט - בודקים כמה פעמים ב-45 השניות הראשונות
        val handler = android.os.Handler(mainLooper)
        for (delay in listOf(800L, 2500L, 5000L, 9000L, 14000L, 20000L, 30000L, 45000L)) {
            handler.postDelayed({
                if (isOriginalHome(foregroundPackage() ?: lastPkg, null, allowAnyClass = true) && !userChose()) {
                    lastHomeSwitch = 0
                    openOurHome()
                }
            }, delay)
        }
    }

    /**
     * בכל פעם שמסך חדש נפתח: אם זה מסך הבית של היצרן (Sensor) והפעלנו את מסך הבית שלנו -
     * פותחים את שלנו במקומו. ככה לא רואים את המסך של Sensor אף פעם, גם אחרי הדלקה.
     */
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString()
        // בדקה שאחרי הדלקה: כל מסך של היצרן נחשב מסך בית (יש טלוויזיות שמראות בהדלקה מסך "פתיחה" אחר),
        // חוץ ממה שבחרתם בעצמכם מתוך מסך הבית שלנו (למשל "טלוויזיה חיה")
        if (sinceWake() < CATCH_MS) note("$pkg/${event.className?.toString()?.substringAfterLast('.')}")
        if (isOriginalHome(pkg, event.className?.toString(), allowAnyClass = catching()) || startupScreen(pkg)) openOurHome()
        if (pkg != null && pkg != "com.android.systemui") lastPkg = pkg
    }
    private var lastPkg: String? = null

    /**
     * ב-25 השניות הראשונות אחרי הדלקה, כל עוד לא בחרתם כלום: גם מסך של היצרן שהוא לא "מסך בית" רשמי
     * (למשל מסך פתיחה, או "אין חיבור לרשת") מוחלף. לא נוגעים בטלוויזיה חיה / HDMI, בהודעות מערכת ובהתקנות.
     * לכל היותר 6 פעמים בכל הדלקה, כדי לא להיכנס ל"מלחמה" עם הטלוויזיה.
     */
    private fun startupScreen(pkg: String?): Boolean {
        if (pkg == null || pkg == packageName || sinceWake() > 25_000 || userChose() || !homeTakeover(this)) return false
        if (startupWake != wokeAt) { startupWake = wokeAt; startupSwitches = 0 }
        if (startupSwitches >= 6 || !vendorScreen(pkg) || DirectCast.isCastApp(pkg)) return false
        startupSwitches++
        return true
    }
    private var startupWake = -1L
    private var startupSwitches = 0
    private val vendorScreens = mutableMapOf<String, Boolean>()
    private fun vendorScreen(pkg: String): Boolean = vendorScreens.getOrPut(pkg) {
        try {
            val system = packageManager.getApplicationInfo(pkg, 0).flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM != 0
            val protectedPkg = pkg == "android" || listOf("systemui", "permission", "packageinstaller", "setup", "provision", "inputmethod", "keyboard", "bluetooth", "phone")
                .any { pkg.contains(it, true) }
            val liveTv = packageManager.queryIntentServices(Intent("android.media.tv.TvInputService").setPackage(pkg), 0).isNotEmpty() ||
                packageManager.queryIntentActivities(
                    Intent(Intent.ACTION_VIEW).setDataAndType(android.net.Uri.parse("content://android.media.tv/channel/1"), "vnd.android.cursor.item/channel").setPackage(pkg), 0,
                ).isNotEmpty()
            system && !protectedPkg && !liveTv
        } catch (e: Exception) { false }
    }

    /** אחרי הדלקה, כל עוד לא בחרתם כלום: כל מסך של היצרן מוחלף, גם אם הוא קפץ מעל המסך שלנו */
    private fun catching(): Boolean {
        val since = sinceWake()
        return since < CATCH_MS && !userChose() && (lastPkg != packageName || since < 20_000)
    }

    /**
     * בדיקה רציפה: מה פתוח על המסך. בדקה וחצי שאחרי הדלקה - כל 0.3 שניות; אחר כך כל שנייה וחצי.
     * אם זה מסך הבית של היצרן - פותחים את שלנו מיד. כשהמסך כבוי - לא בודקים (לא מבזבז כלום).
     */
    private val watchHandler by lazy { android.os.Handler(mainLooper) }
    private val watch = object : Runnable {
        override fun run() {
            watchHandler.removeCallbacks(this)
            val power = getSystemService(POWER_SERVICE) as android.os.PowerManager
            if (!power.isInteractive || !homeTakeover(this@RemoteAccessibility)) return
            val since = sinceWake()
            val pkg = foregroundPackage() ?: lastPkg // יש מסכי יצרן ש"לא מספרים" מי הם - הולכים לפי מה שנפתח אחרון
            if (pkg != null && pkg != packageName && pkg in originalHomes(this@RemoteAccessibility) &&
                (catching() || pureHome(pkg)) &&
                !AirPlayServer.isActive && !MirrorServer.isActive) openOurHome()
            watchHandler.postDelayed(this, if (since < 10_000) 150L else if (since < CATCH_MS) 300L else 1500L)
        }
    }
    fun kick() { watchHandler.post(watch) }

    /** חבילה שכל מה שיש בה זה מסך בית (אין בה אפליקציות לפתוח) - כל מסך שלה הוא "מסך הבית של היצרן" */
    private val pure = mutableMapOf<String, Boolean>()
    private fun pureHome(pkg: String) = pure.getOrPut(pkg) {
        try {
            val homeScreens = packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg), android.content.pm.PackageManager.MATCH_DISABLED_COMPONENTS)
                .map { it.activityInfo.name }.toSet()
            listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER).none { c ->
                packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(c).setPackage(pkg), 0).any { it.activityInfo.name !in homeScreens }
            } && packageManager.queryIntentServices(Intent("android.media.tv.TvInputService").setPackage(pkg), 0).isEmpty()
        } catch (e: Exception) { false }
    }

    private var lastHomeSwitch = 0L

    private fun isOriginalHome(pkg: String?, cls: String?, allowAnyClass: Boolean): Boolean {
        if (pkg == null || pkg == packageName || !homeTakeover(this)) return false
        if (pkg !in originalHomes(this)) return false
        if (allowAnyClass || cls == null) return true
        // כל המסכים של היצרן שמשמשים כמסך בית (יש יצרנים עם כמה - למשל אחד להדלקה ואחד רגיל)
        val classes = homeClasses[pkg] ?: try {
            packageManager.queryIntentActivities(
                Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg),
                android.content.pm.PackageManager.MATCH_DISABLED_COMPONENTS,
            ).map { it.activityInfo.name }
        } catch (e: Exception) { emptyList() }.toSet().also { homeClasses[pkg] = it }
        return classes.any { cls == it || cls.substringAfterLast('.') == it.substringAfterLast('.') }
    }

    private val homeClasses = mutableMapOf<String, Set<String>>()

    private fun openOurHome() {
        if (AirPlayServer.isActive || MirrorServer.isActive || DirectCast.isCastApp(foregroundPackage())) return // לא קופצים באמצע שיקוף
        val now = android.os.SystemClock.uptimeMillis()
        if (now - lastHomeSwitch < 400) return
        lastHomeSwitch = now
        if (sinceWake() < CATCH_MS) note("-> our home")
        try {
            startActivity(Intent(this, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION))
        } catch (e: Exception) {
            AdbBridge.shell("am start -n $packageName/$packageName.HomeActivity")
        }
    }

    /**
     * כשמסך הבית שלנו מופעל: כפתור "בית" בשלט המקורי פותח אותו,
     * גם אם היצרן קיבע את הכפתור למסך הבית שלו.
     */
    override fun onKeyEvent(event: KeyEvent): Boolean {
        // OK מתוך המסך שלנו, או כפתור מיוחד (מקור, ערוץ, נטפליקס): בחרתם לאן ללכת, ולא מחזירים אתכם הביתה
        if (event.action == KeyEvent.ACTION_DOWN && sinceWake() < CATCH_MS) when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> if (lastPkg == packageName) markChoice()
            in PASSIVE_KEYS -> {}
            else -> markChoice()
        }
        if (event.keyCode != KeyEvent.KEYCODE_HOME || !homeTakeover(this)) return false
        if (event.action == KeyEvent.ACTION_UP) {
            try {
                startActivity(Intent(this, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
            } catch (e: Exception) {
                return false
            }
        }
        return true
    }

    override fun onInterrupt() {}

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun tap(x: Float, y: Float, durationMs: Long): Boolean = swipe(x, y, x, y, durationMs)

    fun swipe(x1: Float, y1: Float, x2: Float, y2: Float, durationMs: Long): Boolean {
        val path = Path().apply {
            moveTo(x1, y1)
            lineTo(x2, y2)
        }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, durationMs.coerceAtLeast(1)))
            .build()
        return try {
            dispatchGesture(gesture, null, null)
        } catch (e: Exception) {
            false
        }
    }

    /** מה יש מתחת לסמן: פריט שאפשר לבחור, פריט שאפשר ללחוץ, והאם זו אפליקציה שעדיף בה מגע אמיתי. */
    class Target(val focusable: AccessibilityNodeInfo?, val clickable: AccessibilityNodeInfo?, val touchFirst: Boolean)

    fun targetAt(x: Float, y: Float): Target? {
        val node = nodeAt(x.toInt(), y.toInt()) ?: return null
        val touchFirst = node.packageName?.toString() in TOUCH_FIRST_APPS
        return Target(ancestor(node) { it.isFocusable }, ancestor(node) { it.isClickable }, touchFirst)
    }

    /** מסמן פריט (כמו להגיע אליו עם החצים). מחזיר true אם הסימון הצליח. */
    fun focus(node: AccessibilityNodeInfo): Boolean {
        if (node.isFocused) return true
        node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        node.refresh()
        return node.isFocused
    }

    /** האפליקציה שפתוחה עכשיו על המסך. */
    fun foregroundPackage(): String? = try {
        rootInActiveWindow?.packageName?.toString()
    } catch (e: Exception) {
        null
    }

    fun isTouchFirst(pkg: String?) = pkg in TOUCH_FIRST_APPS

    private fun ancestor(start: AccessibilityNodeInfo, test: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
        var node: AccessibilityNodeInfo? = start
        var depth = 0
        while (node != null && depth < 12) {
            if (test(node)) return node
            node = node.parent
            depth++
        }
        return null
    }

    /** הפריט הכי קטן (הכי "פנימי") שאפשר ללחוץ עליו או לבחור אותו, בנקודה הזו על המסך. */
    private fun nodeAt(x: Int, y: Int): AccessibilityNodeInfo? {
        val roots = try {
            windows.sortedByDescending { it.layer }.mapNotNull { it.root }
        } catch (e: Exception) {
            emptyList()
        }.ifEmpty { listOfNotNull(rootInActiveWindow) }
        for (root in roots) {
            // מדלגים רק על שכבת הסמן עצמה (לא על מסך הבית שלנו!)
            if (root.className?.toString()?.contains("CursorView") == true) continue
            val bounds = Rect()
            root.getBoundsInScreen(bounds)
            if (!bounds.contains(x, y)) continue
            val found = find(root, x, y, 0) ?: continue
            // חלון "ריק" שמכסה את המסך (בלי שום פריט בתוכו) - ממשיכים לחלון שמתחתיו
            if (found != root || found.isClickable || found.isFocusable) return found
        }
        // גיבוי: החלון הפעיל
        return rootInActiveWindow?.let { find(it, x, y, 0) }
    }

    private fun find(node: AccessibilityNodeInfo, x: Int, y: Int, depth: Int): AccessibilityNodeInfo? {
        if (depth > 40 || !node.isVisibleToUser) return null
        val bounds = Rect()
        node.getBoundsInScreen(bounds)
        if (!bounds.contains(x, y)) return null
        for (i in node.childCount - 1 downTo 0) {
            val child = node.getChild(i) ?: continue
            find(child, x, y, depth + 1)?.let { return it }
        }
        return node
    }

    companion object {
        /** מתי הטלוויזיה נדלקה לאחרונה (או שהשירות עלה) */
        // לפי הזמן מאז שהטלוויזיה עלתה ולא לפי השעון: בלי אינטרנט השעון שגוי, וקופץ כשמתחברים לנקודה החמה
        @Volatile private var wokeAt = 0L
        @Volatile private var choiceAt = 0L
        private const val CATCH_MS = 90_000L

        fun sinceWake() = android.os.SystemClock.elapsedRealtime() - wokeAt
        fun userChose() = choiceAt > wokeAt
        fun markChoice() { choiceAt = android.os.SystemClock.elapsedRealtime() }
        fun markWake(why: String) {
            wokeAt = android.os.SystemClock.elapsedRealtime()
            synchronized(wakeLog) { wakeLog.clear() }
            note(why)
        }

        /** מה הופיע על המסך מאז ההדלקה האחרונה (לדוח התקלות) */
        private val wakeLog = ArrayDeque<String>()
        private fun note(line: String) = synchronized(wakeLog) {
            if (wakeLog.size < 60) wakeLog.addLast("+${sinceWake()}ms $line")
        }
        fun wakeReport(): String = synchronized(wakeLog) { wakeLog.joinToString("\n") }

        private val PASSIVE_KEYS = setOf(
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT,
            KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_HOME, KeyEvent.KEYCODE_POWER, KeyEvent.KEYCODE_WAKEUP, KeyEvent.KEYCODE_SLEEP,
            KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_VOLUME_MUTE, KeyEvent.KEYCODE_UNKNOWN,
        )

        @Volatile private var homesCache: Set<String> = emptySet()
        @Volatile private var homesAt = 0L

        fun homeTakeover(context: android.content.Context) =
            context.getSharedPreferences("home", MODE_PRIVATE).getBoolean("takeover", false)

        /**
         * כל מסכי הבית שיש בטלוויזיה חוץ משלנו. יש יצרנים עם אחד להדלקה ואחר ליום-יום, ולכן לא מספיק להכיר רק אחד.
         */
        fun originalHomes(context: android.content.Context): Set<String> {
            // נבדק כמה פעמים בשנייה אחרי הדלקה, אז זוכרים את התשובה לדקה
            val at = android.os.SystemClock.elapsedRealtime()
            if (homesCache.isNotEmpty() && at - homesAt < 60_000) return homesCache
            return findHomes(context).also { homesCache = it; homesAt = at }
        }

        private fun findHomes(context: android.content.Context): Set<String> {
            val found = try {
                context.packageManager.queryIntentActivities(
                    Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME),
                    android.content.pm.PackageManager.MATCH_DISABLED_COMPONENTS,
                ).map { it.activityInfo.packageName }
            } catch (e: Exception) { emptyList() }
            return (found + listOfNotNull(originalHome(context)?.substringBefore('/')))
                .filter { it != context.packageName && it != "com.android.settings" && it != "com.android.tv.settings" }.toSet()
        }

        /** מסך הבית המקורי של היצרן ("חבילה/מסך"). אם עוד לא נשמר - מוצאים ושומרים. */
        fun originalHome(context: android.content.Context): String? {
            val prefs = context.getSharedPreferences("home", MODE_PRIVATE)
            prefs.getString("original", null)?.let { return it }
            val found = context.packageManager
                .queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)
                .map { it.activityInfo }
                .firstOrNull { it.packageName != context.packageName && it.packageName != "com.android.settings" && it.packageName != "com.android.tv.settings" }
                ?: return null
            return "${found.packageName}/${found.name}".also { prefs.edit().putString("original", it).apply() }
        }

        // באפליקציות האלה נגיעה אמיתית מדויקת יותר (אתרים, כפתורים קטנים)
        private val TOUCH_FIRST_APPS = setOf(
            "com.android.chrome", "org.chromium.webview_shell", "com.opera.browser",
            "org.mozilla.firefox", "com.amazon.cloud9", "com.brave.browser",
        )

        @Volatile var instance: RemoteAccessibility? = null
            private set
    }
}
