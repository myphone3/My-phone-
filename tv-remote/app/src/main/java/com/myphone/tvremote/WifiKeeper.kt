package com.myphone.tvremote

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Handler
import android.os.HandlerThread
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log

/**
 * כל עוד הטלוויזיה דלוקה ולא מחוברת לרשת: מחפשים WiFi כל 10 שניות, כדי שהיא תתחבר לבד לרשת ששמורה בה
 * (למשל נקודה חמה מהטלפון שנדלקה אחרי הטלוויזיה). אנדרואיד לבדו מחפש פחות ופחות ככל שעובר הזמן.
 * החיפוש דרך ה-ADB של הטלוויזיה עצמה, ולכן עובד גם בלי אינטרנט. הסיסמאות נשארות אצל אנדרואיד - לא קוראים אותן.
 */
object WifiKeeper {
    private const val TAG = "WifiKeeper"
    private var handler: Handler? = null
    private lateinit var app: Context

    private var offlineSince = 0L
    private var seen = 0
    private var joins = 0
    private var toggles = 0
    private var enabledOnce = false
    private var weTurnedOff = false

    private val logLines = ArrayDeque<String>()
    fun log(): String = synchronized(logLines) { logLines.joinToString("\n") }
    private fun note(s: String) {
        Log.i(TAG, s)
        synchronized(logLines) {
            if (logLines.lastOrNull()?.substringAfter(' ') == s) return
            logLines.addLast("${SystemClock.elapsedRealtime() / 1000}s $s")
            while (logLines.size > 40) logLines.removeFirst()
        }
    }

    @Synchronized
    fun start(context: Context) {
        if (handler != null) return
        app = context.applicationContext
        val h = Handler(HandlerThread("wifi-keeper").apply { start() }.looper)
        handler = h
        h.postDelayed(loop, 5000)
    }

    /** הטלוויזיה נדלקה: מחפשים מיד */
    fun wake() {
        val h = handler ?: return
        h.post { enabledOnce = false; toggles = 0; joins = 0; offlineSince = 0 }
        h.removeCallbacks(loop)
        h.postDelayed(loop, 1500)
    }

    private val loop = object : Runnable {
        override fun run() {
            val h = handler ?: return
            h.removeCallbacks(this)
            val next = try { step() } catch (t: Throwable) { Log.w(TAG, "step", t); 20_000L }
            h.postDelayed(this, next)
        }
    }

    private fun step(): Long {
        // כבויה - לא מחפשים; wake() מעיר אותנו בהדלקה
        if (!(app.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive) return 60_000
        if (connected()) {
            if (offlineSince != 0L) note("connected")
            offlineSince = 0; seen = 0; toggles = 0; joins = 0; weTurnedOff = false
            return 10_000
        }
        if (DirectCast.active(app.packageName)) { note("direct cast (Smart View) - not touching wifi"); seen = 0; return 10_000 }
        val now = SystemClock.elapsedRealtime()
        if (offlineSince == 0L) { offlineSince = now; note("offline - searching") }
        if (!AdbBridge.connected) { note("waiting for adb"); AdbBridge.retryQuietly(); return 5000 }

        val wifi = app.getSystemService(WifiManager::class.java)
        if (wifi?.isWifiEnabled == false) {
            // ה-WiFi כבוי לגמרי: מדליקים פעם אחת בכל הדלקה. אם כיביתם אותו שוב בעצמכם - מכבדים את זה
            if (!enabledOnce || weTurnedOff) {
                enabledOnce = true
                note("wifi is off - turning on")
                AdbBridge.shellSync("cmd wifi set-wifi-enabled enabled || svc wifi enable")
            }
            return 8000
        }

        AdbBridge.shellSync("cmd wifi start-scan")
        Thread.sleep(4000)
        if (connected()) return 1000
        val saved = parseSaved(AdbBridge.shellSync("cmd wifi list-networks"))
        val scan = AdbBridge.shellSync("cmd wifi list-scan-results").orEmpty()
        val visible = saved.filter { scan.contains(it.second) }
        note("saved=${saved.size} visible=${visible.size}")
        if (visible.isEmpty()) { seen = 0; return 6000 }

        // רשת שמורה נמצאת לידנו, ובכל זאת אנדרואיד לא מתחבר אליה לבד (למשל כי פעם לא היה בה אינטרנט, ואז הוא חוסם
        // אותה לתמיד). מתחברים אליה בעצמנו, כמו לחיצה עליה בהגדרות. לא כשמסך ההגדרות פתוח - אולי בוחרים שם רשת.
        seen++
        if (RemoteAccessibility.instance?.foregroundPackage()?.contains("settings") == true) return 6000
        if (seen < 2) return 4000
        val (id, name) = visible[joins++ % visible.size]
        val result = AdbBridge.shellSync("CLASSPATH=${app.applicationInfo.sourceDir} app_process /system/bin com.myphone.tvremote.WifiAgent $id")
        note("joining $name: ${result?.trim()?.take(120)}")
        for (i in 0 until 12) { Thread.sleep(1000); if (connected()) return 500 }

        // גם זה לא עזר כמה פעמים: מפעילים מחדש את ה-WiFi. רק ממסך הבית שלנו - מסך אחר יכול להיות שיקוף שמחכה לטלפון
        val atHome = RemoteAccessibility.instance?.foregroundPackage() == app.packageName
        if (joins % 4 == 0 && toggles < 3 && atHome && !DirectCast.active(app.packageName)) {
            toggles++
            weTurnedOff = true
            note("restarting wifi ($toggles)")
            AdbBridge.shellSync("cmd wifi set-wifi-enabled disabled; sleep 2; cmd wifi set-wifi-enabled enabled")
        }
        return if (joins < 10) 8000 else 60_000 // סיסמה שהשתנתה וכד': לא מציקים לטלוויזיה בלי סוף
    }

    private fun connected(): Boolean {
        val cm = app.getSystemService(ConnectivityManager::class.java) ?: return true
        @Suppress("DEPRECATION")
        return cm.allNetworks.any { n ->
            val c = cm.getNetworkCapabilities(n)
            c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))
        }
    }

    /** שורות כמו: "0            My Home WiFi                     wpa2-psk^" */
    internal fun parseSaved(out: String?): List<Pair<Int, String>> = out.orEmpty().lines().mapNotNull { line ->
        val m = ROW.find(line.trimEnd()) ?: return@mapNotNull null
        m.groupValues[2].trim().removeSurrounding("\"").takeIf { it.isNotEmpty() }?.let { m.groupValues[1].toInt() to it }
    }.distinct()

    private val ROW = Regex("^(\\d+)\\s+(.+)\\s+\\S+$")
}
