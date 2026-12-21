package com.myphone.tvremote

import android.app.ActivityManager
import android.content.Context

/**
 * מזרז את הטלוויזיה: סוגר אפליקציות שנשארו ברקע ותופסות זיכרון (רק כאלה שמותר לסגור - מה שפתוח על המסך לא נסגר),
 * ומקצר את האנימציות של המערכת בחצי, כך שהמעברים בין מסכים מרגישים מהירים יותר.
 * רץ לבד כשחוזרים למסך הבית (לכל היותר פעם ב-10 דקות), ואפשר גם מהטלפון.
 */
object Speed {
    @Volatile private var last = 0L

    fun auto(context: Context) {
        val now = System.currentTimeMillis()
        if (now - last < 10 * 60_000L || !AdbBridge.connected) return
        last = now
        Thread({ try { boost(context) } catch (_: Exception) {} }, "speed").start()
    }

    /** מחזיר כמה מגה-בייט זיכרון התפנו. */
    fun boost(context: Context): Long {
        last = System.currentTimeMillis()
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val before = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }.availMem
        AdbBridge.shellSync("am kill-all")
        val prefs = context.getSharedPreferences("speed", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("anim", false)) {
            AdbBridge.shellSync("settings put global window_animation_scale 0.5; settings put global transition_animation_scale 0.5; settings put global animator_duration_scale 0.5")
            prefs.edit().putBoolean("anim", true).apply()
        }
        Thread.sleep(800)
        val after = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }.availMem
        return ((after - before) / (1024 * 1024)).coerceAtLeast(0)
    }
}
