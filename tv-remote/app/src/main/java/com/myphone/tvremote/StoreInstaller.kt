package com.myphone.tvremote

import android.content.Context
import android.content.Intent
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.util.concurrent.TimeUnit

/** מוריד ומתקין את "האפליקציות שלנו" (חנות האפליקציות) על הטלוויזיה, בלי לחיצות נוספות. */
object StoreInstaller {
    const val PKG = "com.myphone.hanut"
    private const val URL = "https://github.com/myphone3/My-phone-/releases/download/apps-latest/store.apk"
    @Volatile var busy = false
        private set

    fun installed(context: Context) = try { context.packageManager.getPackageInfo(PKG, 0); true } catch (e: Exception) { false }

    fun open(context: Context): Boolean {
        val i = context.packageManager.getLeanbackLaunchIntentForPackage(PKG) ?: context.packageManager.getLaunchIntentForPackage(PKG) ?: return false
        context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true
    }

    /** מחזיר null אם הצליח, או תיאור התקלה. */
    fun install(context: Context): String? {
        if (busy) return "busy"
        busy = true
        try {
            if (!AdbBridge.connected) return "no_adb"
            val file = File(context.cacheDir, "store.apk")
            val http = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(90, TimeUnit.SECONDS).build()
            http.newCall(Request.Builder().url(URL).build()).execute().use { r ->
                if (!r.isSuccessful) return "download ${r.code}"
                file.outputStream().use { out -> r.body!!.byteStream().copyTo(out) }
            }
            val error = AdbBridge.installApk(file)
            file.delete()
            return error
        } catch (e: Exception) {
            return e.toString()
        } finally { busy = false }
    }
}
