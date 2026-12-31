package com.myphone.tvremote

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.util.Log

/**
 * שומר שמסך הבית שלנו יהיה תמיד מסך הבית - גם בהדלקה מהשקע, וגם כשאנדרואיד "שוכח" את הבחירה.
 *
 * מעבר לבחירת מסך הבית (set-home-activity), מכבים (pm disable-user) את מסך הבית של היצרן,
 * כך שאין לטלוויזיה בכלל מסך בית אחר להראות. זה גם משחרר את הזיכרון שהוא תפס - יותר מקום ל-SmartTube.
 * מכבים רק מסך בית "נקי": לא הגדרות, לא ממשק המערכת, ולא חבילה שמחזיקה גם ערוצי טלוויזיה / HDMI או אפליקציות.
 * כפתור "מסך הבית המקורי" באפליקציה מדליק אותו בחזרה.
 */
object HomeGuard {
    private const val TAG = "HomeGuard"
    private lateinit var app: Context

    fun init(context: Context) {
        app = context.applicationContext
    }

    private val prefs get() = app.getSharedPreferences("home", Context.MODE_PRIVATE)

    /** נקרא בכל חיבור ל-ADB (בהדלקה ואחרי כל ניתוק). */
    fun apply() {
        if (!::app.isInitialized || !RemoteAccessibility.homeTakeover(app)) return
        val pkg = app.packageName
        // כל מסכי הבית של היצרן, לא רק הראשון: יש טלוויזיות עם אחד להדלקה ואחד רגיל
        val homes = RemoteAccessibility.originalHomes(app)
        AdbBridge.script { sh ->
            val log = StringBuilder()
            log.append("set-home: ${sh("cmd package set-home-activity $pkg/$pkg.HomeActivity")?.trim()}\n")
            for (home in homes) {
                if (!enabled(home)) { log.append("$home: already off\n"); continue }
                if (!safeToHide(home)) { log.append("$home: kept (has other uses)\n"); continue }
                // שומרים קודם, כדי שתמיד אפשר יהיה להחזיר
                prefs.edit().putStringSet("hidden_set", hidden() + home).commit()
                log.append("$home: ${sh("pm disable-user --user 0 $home")?.trim()?.take(160)}\n")
            }
            fun current() = sh("cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME")?.trim()?.lines()?.lastOrNull()
            var now = current()
            if (now?.startsWith("$pkg/") != true) {
                // הבחירה לא "נתפסה": דרך נוספת, תפקיד מסך הבית של אנדרואיד
                log.append("home is $now -> role: ${sh("cmd role add-role-holder --user 0 android.app.role.HOME $pkg")?.trim()?.take(160)}\n")
                now = current()
            }
            log.append("home=$now")
            Log.i(TAG, log.toString())
            prefs.edit().putString("guard_log", log.toString()).apply()
        }
    }

    fun report(): String = if (::app.isInitialized) prefs.getString("guard_log", null).orEmpty() else ""

    private fun hidden(): Set<String> =
        prefs.getStringSet("hidden_set", emptySet()).orEmpty() + listOfNotNull(prefs.getString("hidden_original", null))

    private fun enabled(pkg: String): Boolean = try {
        app.packageManager.getApplicationInfo(pkg, PackageManager.MATCH_DISABLED_COMPONENTS).enabled
    } catch (e: Exception) { false }

    /** מחזירים את מסך הבית של היצרן (כפתור "מסך הבית המקורי"). */
    fun restore(original: String?) {
        for (pkg in hidden()) if (SAFE.matches(pkg)) AdbBridge.shell("pm enable $pkg")
        prefs.edit().remove("hidden_original").remove("hidden_set").apply()
        if (original != null && SAFE.matches(original)) AdbBridge.shell("cmd package set-home-activity $original")
    }

    private fun safeToHide(pkg: String): Boolean {
        if (!SAFE.matches(pkg) || pkg == app.packageName) return false
        if (pkg in NEVER_HIDE || pkg.startsWith("com.android.systemui")) return false
        if (pkg.contains("setup", true) || pkg.contains("provision", true)) return false // אשף ההתקנה של הטלוויזיה
        val pm = app.packageManager
        return try {
            // חבילה שמספקת ערוצי טלוויזיה / כניסות HDMI - משאירים
            if (pm.queryIntentServices(Intent("android.media.tv.TvInputService").setPackage(pkg), 0).isNotEmpty()) return false
            // חבילה שיש בה גם אפליקציה שמופיעה ברשימה (למשל "טלוויזיה חיה") - משאירים
            // (אייקון שפותח את מסך הבית עצמו לא נחשב אפליקציה)
            val homeScreens = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg), PackageManager.MATCH_DISABLED_COMPONENTS).map { it.activityInfo.name }.toSet()
            for (category in listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)) {
                val launchers = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category).setPackage(pkg), PackageManager.MATCH_DISABLED_COMPONENTS)
                if (launchers.any { it.activityInfo.name !in homeScreens }) return false
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    private val NEVER_HIDE = setOf(
        "com.android.settings", "com.android.tv.settings", "android", "com.android.phone",
        "com.android.providers.tv", "com.android.tv", "com.google.android.tv",
    )
    private val SAFE = Regex("^[A-Za-z0-9_.$/]+$")
}
