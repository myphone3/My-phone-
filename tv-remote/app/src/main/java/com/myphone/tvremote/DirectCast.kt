package com.myphone.tvremote

import java.net.NetworkInterface

/**
 * שיקוף מובנה של אנדרואיד (Smart View / Miracast) מתחבר ישר לטלוויזיה, בלי רשת WiFi.
 * בזמן כזה אסור לחפש רשתות, להפעיל מחדש את ה-WiFi או לקפוץ למסך הבית - זה מנתק את השיקוף.
 */
object DirectCast {
    private val NAMES = listOf("miracast", "wfd", "wifidisplay", "screencast", "screenshare", "screenmirror", "mirror", "cast", "p2p", "dlna")

    /** אפליקציית השיקוף של היצרן */
    fun isCastApp(pkg: String?) = pkg != null && NAMES.any { pkg.contains(it, true) } && !pkg.contains("broadcast", true) && !pkg.contains("podcast", true)

    /** יש טלפון שמחובר ישירות לטלוויזיה */
    private fun linked(): Boolean = try {
        NetworkInterface.getNetworkInterfaces().toList().any { it.name.startsWith("p2p") && it.isUp && it.inetAddresses.toList().any { a -> a is java.net.Inet4Address } }
    } catch (e: Exception) { false }

    /** יש טלוויזיות שהחיבור הישיר שלהן פתוח תמיד, גם בלי טלפון - לכן כשמסך הבית שלנו פתוח זה לא נחשב שיקוף */
    fun active(ourPackage: String): Boolean {
        val shown = RemoteAccessibility.instance?.foregroundPackage()
        return isCastApp(shown) || (shown != ourPackage && linked())
    }
}
