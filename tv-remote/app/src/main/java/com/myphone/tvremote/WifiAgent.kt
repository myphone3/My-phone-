package com.myphone.tvremote

/**
 * מתחבר לרשת שכבר שמורה בטלוויזיה - בדיוק כמו ללחוץ עליה בהגדרות ה-WiFi. לא צריך סיסמה (היא שמורה אצל אנדרואיד).
 *
 * למה צריך את זה: אם פעם אחת התחברו לרשת ולא היה בה אינטרנט (קורה הרבה בנקודה חמה), אנדרואיד מסמן אותה
 * "לא להתחבר לבד" לתמיד - ורק חיבור ידני משחרר אותה.
 *
 * רץ דרך ADB: CLASSPATH=<האפליקציה> app_process /system/bin com.myphone.tvremote.WifiAgent <מספר הרשת>
 */
object WifiAgent {
    @JvmStatic
    fun main(args: Array<String>) {
        try {
            val id = args[0].toInt()
            val binder = Class.forName("android.os.ServiceManager").getMethod("getService", String::class.java).invoke(null, "wifi") as android.os.IBinder
            val wifi = Class.forName("android.net.wifi.IWifiManager\$Stub").getMethod("asInterface", android.os.IBinder::class.java).invoke(null, binder)!!
            val ok = wifi.javaClass.getMethod("enableNetwork", Int::class.javaPrimitiveType, Boolean::class.javaPrimitiveType, String::class.java)
                .invoke(wifi, id, true, "com.android.shell")
            println("join=$ok")
        } catch (t: Throwable) {
            println("join failed: ${t.cause ?: t}")
        }
        System.exit(0)
    }
}
