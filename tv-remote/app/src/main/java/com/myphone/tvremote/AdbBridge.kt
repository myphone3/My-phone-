package com.myphone.tvremote

import android.content.Context
import android.util.Log
import dadb.AdbKeyPair
import dadb.Dadb
import java.io.File
import java.net.URLEncoder
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * מתחבר ל-ADB של הטלוויזיה עצמה (127.0.0.1) ושולח דרכו פקודות "input keyevent".
 * זו הדרך היחידה שבה אפליקציה רגילה יכולה ללחוץ על כפתורים בתוך אפליקציות אחרות.
 */
object AdbBridge {
    private const val TAG = "AdbBridge"
    private val PORTS = listOf(5555, 5556, 5037)
    private val SAFE_ARG = Regex("^[A-Za-z0-9_.$/]+$")
    private const val RESTORE_KEYBOARD_AFTER_SEC = 60L

    private val worker = Executors.newSingleThreadExecutor()
    /** לחיצות לא מחכות מאחורי פקודות איטיות (בדיקת אחסון, התקנת עדכון) */
    private val keyWorker = Executors.newSingleThreadExecutor()
    private val timer = Executors.newSingleThreadScheduledExecutor()
    private val pendingKeys = ConcurrentLinkedQueue<Int>()
    private var keyPair: AdbKeyPair? = null
    private var dadb: Dadb? = null
    private var packageName = ""
    private var prefs: android.content.SharedPreferences? = null
    private var appContext: Context? = null
    private var previousKeyboard: String?
        get() = prefs?.getString("prev_ime", null)
        set(value) { prefs?.edit()?.putString("prev_ime", value)?.apply() }
    private var restoreTask: ScheduledFuture<*>? = null

    @Volatile var connected = false
        private set
    @Volatile private var everConnected = false
    @Volatile var status = "מתחבר…"
        private set

    private val ourKeyboard get() = "$packageName/.RemoteIme"

    fun init(context: Context) {
        if (keyPair != null) return
        packageName = context.packageName
        prefs = context.getSharedPreferences("adb", Context.MODE_PRIVATE)
        appContext = context.applicationContext
        val priv = File(context.filesDir, "adbkey")
        val pub = File(context.filesDir, "adbkey.pub")
        if (!priv.exists() || !pub.exists()) AdbKeyPair.generate(priv, pub)
        keyPair = AdbKeyPair.read(priv, pub)
        FastInput.init(context)
        reconnect()
        // בהדלקה ה-ADB של הטלוויזיה לפעמים עולה אחרינו: ממשיכים לנסות לבד, גם בלי טלפון ובלי אינטרנט
        for (sec in listOf(12L, 25L, 45L, 90L, 180L, 360L)) timer.schedule({ retryQuietly() }, sec, TimeUnit.SECONDS)
    }

    /** רק אם החיבור כבר אושר פעם - כדי לא להקפיץ שוב ושוב את שאלת האישור על המסך. */
    fun retryQuietly() { if (prefs?.getBoolean("approved", false) == true) ensureConnected() }

    @Volatile private var lastAttempt = 0L

    /** אם החיבור ל-ADB נפל (למשל אחרי שהטלוויזיה נכנסה להמתנה), מנסה שוב - לכל היותר פעם ב-10 שניות. */
    fun ensureConnected() {
        if (connected || keyPair == null) return
        val now = System.currentTimeMillis()
        if (now - lastAttempt < 10_000) return
        lastAttempt = now
        worker.execute {
            try { connection() } catch (e: Exception) { Log.w(TAG, "reconnect failed", e) }
        }
    }

    fun reconnect() = worker.execute {
        disconnect()
        try {
            connection()
        } catch (e: Exception) {
            Log.w(TAG, "connect failed", e)
        }
    }

    /** מוסיף לחיצות לתור. לחיצות מהירות מאוחדות לפקודה אחת כדי שהטלוויזיה לא "תפגר". */
    fun sendKeys(code: Int, times: Int) { pressKeys(code, times) }

    /**
     * לוחץ, ומחכה לדעת אם הלחיצה באמת הגיעה לטלוויזיה (עד 4 שניות).
     * קודם הלוחץ המהיר (מיידי); אם הוא לא עונה - הדרך הישנה דרך ADB; אם גם היא נפלה - מתחברים מחדש ומנסים שוב פעם אחת.
     */
    fun pressKeys(code: Int, times: Int): Boolean {
        repeat(times) { pendingKeys.add(code) }
        val done = keyWorker.submit(Callable {
            val batch = mutableListOf<Int>()
            while (true) batch.add(pendingKeys.poll() ?: break)
            if (batch.isEmpty()) return@Callable true // לחיצה שאוחדה עם הקודמת - כבר נשלחה איתה
            val keys = batch.joinToString(" ")
            if (FastInput.send("keys $keys")) return@Callable true
            val viaAdb = try { worker.submit(Callable { runAdb("input keyevent $keys") }).get(3, TimeUnit.SECONDS) != null } catch (e: Exception) { false }
            if (!viaAdb) { reconnect(); FastInput.launch(force = true) }
            viaAdb
        })
        return try { done.get(4, TimeUnit.SECONDS) } catch (e: Exception) { false }
    }

    fun shell(command: String) = worker.execute { run(command) }

    /** כמה פקודות ברצף ברקע, עם התשובות שלהן. מותר לקרוא גם מתוך ה-thread של ה-ADB עצמו. */
    fun script(block: ((String) -> String?) -> Unit) = worker.execute {
        try { block { command -> run(command) } } catch (e: Exception) { Log.w(TAG, "script", e) }
    }

    /** מריץ פקודה ומחכה לתשובה (עד 20 שניות). */
    fun shellSync(command: String): String? = try {
        worker.submit(Callable { run(command) }).get(20, TimeUnit.SECONDS)
    } catch (e: Exception) {
        null
    }

    /**
     * כותב טקסט (כולל עברית) לשדה שנבחר בטלוויזיה, דרך המקלדת של האפליקציה.
     * מחזיר null אם הצליח, או קוד שגיאה.
     */
    fun typeText(text: String): String? = onWorker {
        if (!useOurKeyboard()) return@onWorker "no_field"
        val ime = RemoteIme.instance ?: return@onWorker "no_field"
        if (!ime.replaceText(text)) "no_field" else null
    }

    /** כמו ללחוץ "חיפוש" במקלדת אחרי שהקלדנו. */
    fun submitText() = worker.execute {
        val done = RemoteIme.instance?.submit() == true
        if (!done) run("input keyevent 66")
        scheduleKeyboardRestore()
    }

    /** פותח חיפוש ביוטיוב (SmartTube אם מותקן) ישירות עם הטקסט, בכל שפה. */
    fun youtubeSearch(query: String, pkg: String?) = worker.execute {
        val url = "https://www.youtube.com/results?search_query=" + URLEncoder.encode(query, "UTF-8")
        val target = if (pkg != null && SAFE_ARG.matches(pkg)) " -p $pkg" else ""
        run("am start -a android.intent.action.VIEW -d '$url'$target")
    }

    /** חיפוש כללי בגוגל, בכרום בטלוויזיה (או בדפדפן שיש). */
    fun webSearch(query: String) = worker.execute {
        val url = "https://www.google.com/search?q=" + URLEncoder.encode(query, "UTF-8")
        val chrome = run("pm path com.android.chrome")?.contains("package:") == true
        run("am start -a android.intent.action.VIEW -d '$url'" + if (chrome) " -p com.android.chrome" else "")
    }

    private fun useOurKeyboard(): Boolean {
        restoreTask?.cancel(false)
        if (RemoteIme.instance == null) {
            val current = run("settings get secure default_input_method")?.trim()
            if (current != null && current != ourKeyboard && SAFE_ARG.matches(current)) previousKeyboard = current
            run("ime enable $ourKeyboard")
            run("ime set $ourKeyboard")
        }
        // מחכים שהמקלדת תתחבר לשדה שנבחר בטלוויזיה
        for (i in 0 until 25) {
            if (RemoteIme.instance != null && RemoteIme.hasTextField) break
            Thread.sleep(100)
        }
        scheduleKeyboardRestore()
        return RemoteIme.instance != null && RemoteIme.hasTextField
    }

    /** אחרי דקה בלי הקלדה מחזירים את המקלדת הרגילה של הטלוויזיה, כדי שהשלט הפיזי ימשיך לעבוד כרגיל. */
    private fun scheduleKeyboardRestore() {
        restoreTask?.cancel(false)
        restoreTask = timer.schedule({
            worker.execute { restoreKeyboard() }
        }, RESTORE_KEYBOARD_AFTER_SEC, TimeUnit.SECONDS)
    }

    /** מריץ כמה פעולות ברצף על אותו ערוץ ADB (למשל: לצאת ממצב מגע, לסמן פריט, ללחוץ OK). */
    fun <T> sequence(block: ((String) -> String?) -> T): T = onWorker { block { command -> run(command) } }

    private fun <T> onWorker(block: () -> T): T = worker.submit(Callable { block() }).get(8, TimeUnit.SECONDS)

    private fun run(command: String): String? {
        if (command.startsWith("input ") && FastInput.tryShell(command)) return ""
        return runAdb(command)
    }

    private fun runAdb(command: String): String? {
        for (attempt in 1..2) {
            try {
                return connection().shell(command).output
            } catch (e: Exception) {
                Log.w(TAG, "command failed ($attempt): $command", e)
                disconnect()
            }
        }
        return null
    }

    private fun connection(): Dadb {
        dadb?.let { return it }
        val keys = keyPair ?: throw IllegalStateException("not initialised")
        var lastError: Exception? = null
        for (port in PORTS) {
            val candidate = Dadb.create("127.0.0.1", port, keys, connectTimeout = 2000)
            try {
                // ההודעה הזו רלוונטית רק בחיבור הראשון; בחיבור מחדש שקט לא משנים את מה שכתוב על המסך
                if (!everConnected) status = "ממתין לאישור על מסך הטלוויזיה… (סמנו \"אפשר תמיד\")"
                candidate.shell("echo ok")
                dadb = candidate
                connected = true
                everConnected = true
                prefs?.edit()?.putBoolean("approved", true)?.apply()
                status = "מחובר ✓ אפשר לשלוט מהטלפון"
                keepAlive(candidate)
                return candidate
            } catch (e: Exception) {
                lastError = e
                try { candidate.close() } catch (_: Exception) {}
            }
        }
        connected = false
        if (!everConnected) status = "אין חיבור ל-ADB. צריך להדליק ניפוי באגים באפשרויות למפתחים, ואז ללחוץ \"התחבר מחדש\"."
        throw lastError ?: IllegalStateException("no adb port")
    }

    /** מבקש מהטלוויזיה לא לסגור את האפליקציה ברקע, ומאפשר לה לחזור לבד אם בכל זאת נסגרה. */
    private fun keepAlive(dadb: Dadb) {
        for (command in listOf(
            "cmd deviceidle whitelist +$packageName",
            "dumpsys deviceidle whitelist +$packageName",
            "appops set $packageName RUN_ANY_IN_BACKGROUND allow",
            "appops set $packageName RUN_IN_BACKGROUND allow",
            "appops set $packageName SYSTEM_ALERT_WINDOW allow",
            "appops set $packageName GET_USAGE_STATS allow",
            "am set-standby-bucket $packageName active",
            "am set-inactive $packageName false",
            "ime enable $ourKeyboard",
        )) {
            try { dadb.shell(command) } catch (e: Exception) { Log.w(TAG, "keepAlive: $command", e) }
        }
        enableAccessibility(dadb)
        fixKeyboard()
        appContext?.let { RemoteCore.keepAlivePixel(it) }
        HomeGuard.apply()
        FastInput.launch(force = false)
    }

    /** מחזיר מקלדת רגילה, כדי שהשלט הפיזי של הטלוויזיה תמיד יראה מקלדת על המסך. Gboard קודם, אם מותקן. */
    private fun restoreKeyboard() {
        if (RemoteIme.instance == null) return
        // מחזירים בדיוק את המקלדת שהייתה לפני שהקלדנו מהטלפון
        val target = previousKeyboard?.takeIf { it != ourKeyboard } ?: savedKeyboard() ?: bestKeyboard()
        if (target != null) run("ime set $target")
    }

    private fun installedKeyboards(): List<String> =
        run("ime list -a -s")?.lines()?.map { it.trim() }?.filter { SAFE_ARG.matches(it) && it != ourKeyboard }.orEmpty()

    /** המקלדת של גוגל (Gboard), אם הותקנה - בכל גרסה שלה. */
    private fun gboard(): String? = installedKeyboards().firstOrNull { it.startsWith("com.google.android.inputmethod.latin/") }
        ?: installedKeyboards().firstOrNull { it.contains("gboard", ignoreCase = true) || it.startsWith("com.google.android.tvkeyboard") }

    /**
     * בדיקה בכל חיבור: לא מחליפים את המקלדת שבחרתם בטלוויזיה.
     * רק אם נשארה דלוקה המקלדת השקופה שלנו (למשל כי הטלוויזיה כבתה באמצע הקלדה) - מחזירים את המקלדת שלכם.
     */
    private fun fixKeyboard() {
        try {
            val current = run("settings get secure default_input_method")?.trim()
            if (current != null && current != "null" && current.isNotBlank() && current != ourKeyboard) {
                // זו המקלדת שבחרתם - זוכרים אותה
                previousKeyboard = current
                saveKeyboard(current)
                return
            }
            val target = previousKeyboard?.takeIf { it != ourKeyboard } ?: savedKeyboard() ?: bestKeyboard()
            if (target != null) {
                run("ime enable $target")
                run("ime set $target")
            }
        } catch (e: Exception) {
            Log.w(TAG, "keyboard", e)
        }
    }

    private fun saveKeyboard(id: String) {
        try { appContext?.getSharedPreferences("tv", Context.MODE_PRIVATE)?.edit()?.putString("keyboard", id)?.apply() } catch (e: Exception) { }
    }

    private fun savedKeyboard(): String? = try {
        appContext?.getSharedPreferences("tv", Context.MODE_PRIVATE)?.getString("keyboard", null)
            ?.takeIf { it != ourKeyboard && SAFE_ARG.matches(it) && it in installedKeyboards() }
    } catch (e: Exception) { null }

    /** המקלדת הכי מתאימה שמותקנת (חוץ משלנו): גוגל, מקלדת הטלוויזיה, ואז כל מקלדת אחרת. */
    private fun bestKeyboard(): String? {
        val list = installedKeyboards()
        return list.firstOrNull { it.startsWith("com.google.android.inputmethod.latin") }
            ?: list.firstOrNull { it.contains("leanback", ignoreCase = true) }
            ?: list.firstOrNull { it.startsWith("com.android.inputmethod") }
            ?: list.firstOrNull()
    }

    /** מפעיל את Gboard עכשיו (נקרא גם מהטלפון). */
    fun useGboard() = worker.execute { fixKeyboard() }

    /** מתקין עדכון של האפליקציה עצמה דרך ADB - בשקט, בלי שאלות על המסך. */
    fun installApk(file: java.io.File): String? = try {
        worker.submit(Callable {
            try { connection().install(file, "-r"); null } catch (e: Exception) { e.toString() }
        }).get(240, TimeUnit.SECONDS)
    } catch (e: Exception) {
        e.toString()
    }

    /** המקלדות שמותקנות בטלוויזיה, והמקלדת הנוכחית - לבחירה מהשלט בטלפון */
    fun keyboards(): Pair<String?, List<String>> = onWorker {
        val current = run("settings get secure default_input_method")?.trim()?.takeIf { it != ourKeyboard }
            ?: previousKeyboard ?: savedKeyboard()
        current to installedKeyboards()
    }

    fun setKeyboard(id: String): Boolean = onWorker {
        if (!SAFE_ARG.matches(id) || id == ourKeyboard || id !in installedKeyboards()) return@onWorker false
        run("ime enable $id")
        run("ime set $id")
        previousKeyboard = id
        saveKeyboard(id)
        true
    }

    @Volatile private var lastA11yFix = 0L

    /** אם שירות הנגישות נכבה (ובלעדיו העכבר לא יכול ללחוץ) - מדליקים אותו מחדש. לכל היותר פעם ב-20 שניות. */
    fun ensureAccessibility() {
        if (RemoteAccessibility.instance != null || !connected) return
        val now = System.currentTimeMillis()
        if (now - lastA11yFix < 20_000) return
        lastA11yFix = now
        worker.execute {
            val d = dadb ?: return@execute
            try {
                // מכבים ומדליקים, כדי שהמערכת תחבר את השירות מחדש
                val ours = "$packageName/$packageName.RemoteAccessibility"
                val current = d.shell("settings get secure enabled_accessibility_services").output.trim()
                val others = current.split(':').filter { it.isNotBlank() && it != "null" && it != ours && it != "$packageName/.RemoteAccessibility" }
                d.shell("settings put secure enabled_accessibility_services '${others.joinToString(":").ifEmpty { "null" }}'")
                Thread.sleep(500)
                d.shell("settings put secure enabled_accessibility_services '${(others + ours).joinToString(":")}'")
                d.shell("settings put secure accessibility_enabled 1")
            } catch (e: Exception) {
                Log.w(TAG, "a11y fix", e)
            }
        }
    }

    /**
     * מדליק את שירות הנגישות של השלט (בלי לגעת באחרים שכבר דולקים).
     * המערכת מפעילה אותו בעצמה בכל הדלקה של הטלוויזיה - ככה לא צריך לפתוח את האפליקציה.
     */
    private fun enableAccessibility(dadb: Dadb) {
        try {
            val ours = "$packageName/$packageName.RemoteAccessibility"
            val current = dadb.shell("settings get secure enabled_accessibility_services").output.trim()
            val list = current.split(':').filter { it.isNotBlank() && it != "null" }
            if (list.none { it == ours || it == "$packageName/.RemoteAccessibility" }) {
                val updated = (list + ours).joinToString(":")
                dadb.shell("settings put secure enabled_accessibility_services '$updated'")
            }
            dadb.shell("settings put secure accessibility_enabled 1")
        } catch (e: Exception) {
            Log.w(TAG, "accessibility", e)
        }
    }

    private fun disconnect() {
        try { dadb?.close() } catch (_: Exception) {}
        dadb = null
        connected = false
    }
}
