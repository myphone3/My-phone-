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
        wokeAt = System.currentTimeMillis()
        kick()
        RemoteService.start(this)
        // בהדלקה: אם הטלוויזיה פתחה את מסך הבית של היצרן - מחליפים מיד לשלנו
        // אחרי הדלקה מלאה (גם מהשקע) הטלוויזיה עולה לאט - בודקים כמה פעמים ב-45 השניות הראשונות
        val handler = android.os.Handler(mainLooper)
        for (delay in listOf(800L, 2500L, 5000L, 9000L, 14000L, 20000L, 30000L, 45000L)) {
            handler.postDelayed({
                if (isOriginalHome(foregroundPackage(), rootInActiveWindow?.className?.toString(), allowAnyClass = true)) {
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
        val afterWake = System.currentTimeMillis() - wokeAt < 60_000 && lastPkg != packageName
        if (isOriginalHome(pkg, event.className?.toString(), allowAnyClass = afterWake)) openOurHome()
        if (pkg != null && pkg != "com.android.systemui") lastPkg = pkg
    }
    private var lastPkg: String? = null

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
            val afterWake = System.currentTimeMillis() - wokeAt < 90_000
            val pkg = foregroundPackage()
            if (pkg != null && pkg != packageName && pkg in originalHomes(this@RemoteAccessibility) &&
                ((afterWake && lastPkg != packageName) || pureHome(pkg)) &&
                !AirPlayServer.isActive && !MirrorServer.isActive) openOurHome()
            watchHandler.postDelayed(this, if (afterWake) 300L else 1500L)
        }
    }
    fun kick() { watchHandler.post(watch) }

    /** חבילה שכל מה שיש בה זה מסך בית (אין בה אפליקציות לפתוח) - כל מסך שלה הוא "מסך הבית של היצרן" */
    private val pure = mutableMapOf<String, Boolean>()
    private fun pureHome(pkg: String) = pure.getOrPut(pkg) {
        try {
            listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER).none { c ->
                packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(c).setPackage(pkg), 0).isNotEmpty()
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
        val now = android.os.SystemClock.uptimeMillis()
        if (now - lastHomeSwitch < 700) return
        lastHomeSwitch = now
        try {
            startActivity(Intent(this, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
        } catch (e: Exception) {
            AdbBridge.shell("am start -n $packageName/$packageName.HomeActivity")
        }
    }

    /**
     * כשמסך הבית שלנו מופעל: כפתור "בית" בשלט המקורי פותח אותו,
     * גם אם היצרן קיבע את הכפתור למסך הבית שלו.
     */
    override fun onKeyEvent(event: KeyEvent): Boolean {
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
        @Volatile var wokeAt = 0L

        fun homeTakeover(context: android.content.Context) =
            context.getSharedPreferences("home", MODE_PRIVATE).getBoolean("takeover", false)

        /**
         * כל מסכי הבית שיש בטלוויזיה חוץ משלנו. יש יצרנים עם אחד להדלקה ואחר ליום-יום, ולכן לא מספיק להכיר רק אחד.
         */
        fun originalHomes(context: android.content.Context): Set<String> {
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
