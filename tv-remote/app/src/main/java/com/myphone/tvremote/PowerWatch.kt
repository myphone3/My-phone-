package com.myphone.tvremote

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import android.util.Log

/**
 * כשמדליקים את הטלוויזיה בשלט היא לרוב לא "עולה מחדש" אלא מתעוררת מהמתנה - ואז מראה את מה שהיה פתוח
 * (או את מסך הבית של היצרן). כאן: בכל פעם שהמסך נדלק, פותחים ישר את מסך הבית שלנו, בלי ללחוץ על כלום.
 * בודקים שוב אחרי כמה שניות, כי חלק מהטלוויזיות פותחות את האפליקציה הקודמת קצת אחרי שהמסך נדלק.
 */
object PowerWatch {
    private const val TAG = "PowerWatch"
    private val main = Handler(Looper.getMainLooper())
    private var registered = false
    /** מה היה פתוח כשהטלוויזיה כבתה - אם זה חוזר לבד אחרי ההדלקה, מחליפים למסך הבית שלנו */
    private var beforeOff: String? = null

    private fun prefs(c: Context) = c.getSharedPreferences("power", Context.MODE_PRIVATE)

    /** המסך כבה כשהיינו חיים, ונדלק בלי שראינו (האפליקציה נסגרה בהמתנה) */
    fun missedWake(c: Context): Boolean {
        val on = (c.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isInteractive
        if (!on || !prefs(c).getBoolean("off", false)) return false
        prefs(c).edit().putBoolean("off", false).apply()
        return true
    }

    fun start(context: Context) {
        if (registered) return
        registered = true
        val app = context.applicationContext
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_SCREEN_OFF)
        }
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                when (intent.action) {
                    Intent.ACTION_SCREEN_OFF -> {
                        prefs(app).edit().putBoolean("off", true).apply()
                        beforeOff = RemoteAccessibility.instance?.foregroundPackage()
                        main.removeCallbacksAndMessages(null)
                        // מכינים את מסך הבית שלנו כבר בכיבוי: בהדלקה הבאה הוא כבר על המסך, מיד ובלי אינטרנט
                        if (RemoteAccessibility.homeTakeover(app)) openHome(app)
                        // הזמן הכי טוב להתעדכן: כשמכבים את הטלוויזיה (אף אחד לא צופה)
                        Updater.checkNow(app, force = false, screenOff = true)
                    }
                    Intent.ACTION_SCREEN_ON -> onScreenOn(app)
                }
            }
        }
        try {
            if (android.os.Build.VERSION.SDK_INT >= 33) app.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
            else app.registerReceiver(receiver, filter)
        } catch (e: Exception) {
            Log.w(TAG, "register", e)
            registered = false
        }
    }

    private fun onScreenOn(app: Context) {
        prefs(app).edit().putBoolean("off", false).apply()
        WifiKeeper.wake()
        // אחרי המתנה הטלוויזיה לפעמים "נעלמת" לאייפון (השידור ברשת נרדם) - מעירים את השיקוף מחדש
        main.postDelayed({ if (!AirPlayServer.isActive) AirPlayServer.restart() }, 4000)
        if (!RemoteAccessibility.homeTakeover(app)) return
        RemoteAccessibility.markWake("screen on")
        RemoteAccessibility.instance?.kick()
        openHome(app)
        // אחרי הדלקה - מוודאים שוב שמסך הבית שלנו נבחר ושל היצרן כבוי (יש טלוויזיות ש"שוכחות" בהמתנה).
        // רק אחרי שהמסך כבר מוצג, כדי לא להאט אותו
        main.postDelayed({ Thread { try { HomeGuard.apply() } catch (_: Exception) {} }.start() }, 3000)
        val previous = beforeOff
        val homes = RemoteAccessibility.originalHomes(app)
        for (delay in listOf(1500L, 4000L, 8000L, 15000L, 25000L, 40000L)) {
            main.postDelayed({
                val now = RemoteAccessibility.instance?.foregroundPackage()
                // מחליפים רק אם המסך חזר לבד למה שהיה לפני הכיבוי או למסך של היצרן - לא אם בחרתם כבר אפליקציה
                val unwanted = now != null && now != app.packageName && ((now == previous && delay <= 4000L) || now in homes)
                if (unwanted && !RemoteAccessibility.userChose() && !AirPlayServer.isActive && !MirrorServer.isActive) openHome(app)
            }, delay)
        }
    }

    private fun openHome(app: Context) {
        if (AirPlayServer.isActive || MirrorServer.isActive || DirectCast.isCastApp(RemoteAccessibility.instance?.foregroundPackage())) return
        try {
            (RemoteAccessibility.instance ?: app).startActivity(
                Intent(app, HomeActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_ANIMATION),
            )
        } catch (e: Exception) {
            AdbBridge.shell("am start -n ${app.packageName}/${app.packageName}.HomeActivity")
        }
    }
}
