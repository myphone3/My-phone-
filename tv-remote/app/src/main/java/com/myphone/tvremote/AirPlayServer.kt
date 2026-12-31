package com.myphone.tvremote

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.net.ConnectivityManager
import android.net.Network
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Surface
import java.io.File
import java.nio.ByteBuffer
import java.security.SecureRandom
import kotlin.math.pow

/**
 * מקלט AirPlay: הטלוויזיה מופיעה באייפון ב"שיקוף מסך" (מרכז הבקרה), כמו Apple TV.
 * הפרוטוקול עצמו (הצפנה, צימוד, mDNS) רץ בקוד C של UxPlay (libairplay.so);
 * כאן מציגים את הווידאו (H.264) ומשמיעים את הקול (AAC) דרך המפענחים של הטלוויזיה.
 * הכל עובר ב-WiFi הרגיל - שום דבר לא מנתק את הרשת, והשלט ממשיך לעבוד.
 */
object AirPlayServer {
    private const val TAG = "AirPlay"
    private val main = Handler(Looper.getMainLooper())
    private lateinit var appContext: Context
    private var loaded = false
    private var started = false
    private var multicastLock: WifiManager.MulticastLock? = null
    @Volatile var port = 0
        private set
    @Volatile var lastError = ""
        private set

    @JvmStatic private external fun nativeStart(name: String, mac: String, keyFile: String, width: Int, height: Int, fps: Int): Int
    @JvmStatic private external fun nativeStop()
    @JvmStatic private external fun nativeDisconnect()

    // ===== הפעלה =====

    @Volatile private var scheduled = false

    /** מתחילים רק כמה שניות אחרי שהטלוויזיה עלתה, ולא על ה-thread הראשי - כדי שמסך הבית יעלה מהר. */
    fun start(context: Context) {
        if (scheduled) return
        scheduled = true
        val app = context.applicationContext
        Thread({
            try { Thread.sleep(8000) } catch (e: InterruptedException) { }
            try { startNow(app) } catch (t: Throwable) { lastError = "start: $t"; Log.e(TAG, "start", t) }
        }, "airplay-delayed").start()
    }

    @Synchronized
    private fun startNow(context: Context) {
        if (started) return
        appContext = context.applicationContext
        if (!loaded) {
            try {
                System.loadLibrary("airplay")
                loaded = true
            } catch (t: Throwable) {
                lastError = "load: $t"
                Log.e(TAG, "loadLibrary", t)
                return
            }
        }
        // הגנה: אם בפעמיים הקודמות האפליקציה קרסה באמצע הפעלת AirPlay - לא מפעילים, כדי שהטלוויזיה תמשיך לעבוד
        val prefs = appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE)
        val version = try { appContext.packageManager.getPackageInfo(appContext.packageName, 0).longVersionCode } catch (e: Exception) { 0L }
        if (prefs.getLong("version", -1) != version) prefs.edit().clear().putLong("version", version).commit()
        if (prefs.getBoolean("inflight", false)) {
            prefs.edit().putInt("crashes", prefs.getInt("crashes", 0) + 1).putBoolean("inflight", false).commit()
        }
        if (prefs.getInt("crashes", 0) >= 2) {
            lastError = "disabled after crash"
            return
        }
        started = true
        try {
            multicastLock = appContext.getSystemService(WifiManager::class.java)
                ?.createMulticastLock("airplay")?.apply { setReferenceCounted(false); acquire() }
        } catch (e: Exception) {
            Log.w(TAG, "multicast lock", e)
        }
        launch()
        watchNetwork()
    }

    /** הפעלה מחדש: כשהטלוויזיה עוברת רשת, או כשמשנים לה את השם. */
    fun restart() {
        if (!started) return
        Thread({ launch() }, "airplay-restart").start()
    }

    @Synchronized
    private fun launch() {
        endSession()
        // מבקשים מהאייפון תמונה בגודל המסך האמיתי. displayMetrics הוא גודל התפריטים (לרוב 1280x720 גם במסך
        // Full HD או 4K) - ולכן קודם השיקוף היה מטושטש. לוקחים את הגודל הפיזי של המסך, עד 1920x1080.
        val (w, h) = screenSize()
        val fps = chooseFps(w, h)
        requestedH = h
        val key = File(appContext.filesDir, "airplay_key.pem").absolutePath
        val guard = appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE)
        guard.edit().putBoolean("inflight", true).commit()
        val result = try {
            nativeStart(TvIdentity.name(appContext), mac(), key, w, h, fps)
        } catch (t: Throwable) {
            lastError = "start: $t"
            -100
        }
        guard.edit().putBoolean("inflight", false).putInt("crashes", 0).commit()
        onLog("start result=$result size=${w}x$h fps=$fps")
        if (result > 0) {
            port = result
            lastError = ""
            Log.i(TAG, "ready on $result")
        } else {
            port = 0
            if (lastError.isEmpty() || result != -100) lastError = "start failed $result"
            // ננסה שוב עוד מעט (למשל ה-WiFi עוד לא עלה)
            main.postDelayed({ restart() }, 15_000)
        }
    }

    private fun screenSize(): Pair<Int, Int> {
        var pw = 0
        var ph = 0
        try {
            val display = appContext.getSystemService(android.hardware.display.DisplayManager::class.java)
                ?.getDisplay(android.view.Display.DEFAULT_DISPLAY)
            val modes = display?.supportedModes.orEmpty().toList() + listOfNotNull(display?.mode)
            for (m in modes) {
                val a = maxOf(m.physicalWidth, m.physicalHeight)
                val b = minOf(m.physicalWidth, m.physicalHeight)
                if (a > pw) { pw = a; ph = b }
            }
        } catch (e: Exception) { }
        if (pw <= 0) {
            val dm = appContext.resources.displayMetrics
            pw = maxOf(dm.widthPixels, dm.heightPixels)
            ph = minOf(dm.widthPixels, dm.heightPixels)
        }
        onLog("display ${pw}x$ph")
        // מסך HD (1366x768 וכד') מקבל 1280x720; כל מסך גדול יותר מקבל 1920x1080
        if (pw < 1600) return 1280 to 720
        return if (sharpSupported()) 2560 to 1440 else 1920 to 1080
    }

    private var requestedH = 1080

    /**
     * סרטון בטלפון עומד תופס רק רצועה קטנה מהתמונה, וההגדלה שלו למסך מלא יוצאת מטושטשת. לכן מבקשים מהאייפון
     * תמונה גדולה יותר (1440) - אם מפענח החומרה של הטלוויזיה תומך. אם היא לא עומדת בזה בפועל, חוזרים לבד ל-1080.
     */
    private fun sharpSupported(): Boolean {
        if (appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE).getBoolean("sharp_off", false)) return false
        // תמונה גדולה צריכה גם יותר זיכרון: בטלוויזיה עם מעט זיכרון זה מה שיתקע אותה
        val mem = android.app.ActivityManager.MemoryInfo()
        (appContext.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(mem)
        if (mem.totalMem < 1700L * 1024 * 1024) return false
        return try {
            android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
                !info.isEncoder && info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) } &&
                    Build.VERSION.SDK_INT >= 29 && info.isHardwareAccelerated &&
                    try {
                        val v = info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities
                        v.areSizeAndRateSupported(2560, 1440, 30.0) && v.isSizeSupported(664, 1440)
                    } catch (e: Exception) { false }
            }
        } catch (e: Exception) { false }
    }

    /** התמונה הגדולה לא עבדה טוב בטלוויזיה הזו: מהשיקוף הבא 1080. מחזיר true אם באמת היה מה להוריד. */
    private fun sharpFailed(why: String): Boolean {
        if (requestedH <= 1080) return false
        val prefs = appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("sharp_off", false)) {
            onLog("back to 1080 ($why)")
            prefs.edit().putBoolean("sharp_off", true).apply()
            relaunchAfter = true
        }
        return true
    }

    /** 60 פריימים בשנייה (תנועה חלקה כמו ב-Apple TV) אם המפענח של הטלוויזיה עומד בזה, אחרת 30. */
    private fun chooseFps(w: Int, h: Int): Int {
        if (appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE).getInt("fps", 60) == 30) return 30
        // טלוויזיה עם מעט זיכרון: 30 פריימים יציבים (סרטים הם 24-30 בכל מקרה)
        val mem = android.app.ActivityManager.MemoryInfo()
        (appContext.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(mem)
        if (mem.totalMem < 2560L * 1024 * 1024) return 30
        return try {
            val list = android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS)
            val ok = list.codecInfos.any { info ->
                !info.isEncoder && info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) } &&
                    (Build.VERSION.SDK_INT < 29 || info.isHardwareAccelerated) &&
                    try {
                        info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities
                            .areSizeAndRateSupported(w, h, 60.0)
                    } catch (e: Exception) { false }
            }
            if (ok) 60 else 30
        } catch (e: Exception) {
            30
        }
    }

    /** כתובת "חומרה" קבועה לטלוויזיה - האייפון זוכר לפיה את המכשיר. */
    private fun mac(): String {
        val prefs = appContext.getSharedPreferences("tv", Context.MODE_PRIVATE)
        prefs.getString("airplay_mac", null)?.let { return it }
        val b = ByteArray(6).also { SecureRandom().nextBytes(it) }
        b[0] = ((b[0].toInt() and 0xFC) or 0x02).toByte() // כתובת מקומית, לא של יצרן אמיתי
        val mac = b.joinToString(":") { "%02x".format(it.toInt() and 0xff) }
        prefs.edit().putString("airplay_mac", mac).apply()
        return mac
    }

    private var networkWatched = false
    private var lastNetwork: Network? = null

    private fun watchNetwork() {
        if (networkWatched) return
        networkWatched = true
        try {
            val cm = appContext.getSystemService(ConnectivityManager::class.java) ?: return
            cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    val changed = lastNetwork != null && lastNetwork != network
                    lastNetwork = network
                    if (changed || port == 0) {
                        main.removeCallbacksAndMessages(RESTART_TOKEN)
                        main.postAtTime({ restart() }, RESTART_TOKEN, android.os.SystemClock.uptimeMillis() + 3000)
                    }
                }
            })
        } catch (e: Exception) {
            Log.w(TAG, "network callback", e)
        }
    }

    private val RESTART_TOKEN = Any()

    // ===== מסך =====

    @Volatile var screen: MirrorServer.Screen? = null
    @Volatile var isActive = false
        private set
    private val lock = Object()
    private var surface: Surface? = null

    fun attach(s: Surface?) {
        synchronized(lock) {
            onLog("surface ${if (s != null) "ready" else "gone"} gop=${gop.size} sps=${sps != null}")
            surface = s
            val codec = decoder
            // המסך נסגר לרגע: המפענח ממשיך לעבוד בלי להציג. האייפון כמעט לא שולח פריים מלא חדש, ואם מאבדים
            // את הרצף התמונה מתמלאת בריבועים צבעוניים
            if (s == null) return
            if (codec != null) {
                try { codec.setOutputSurface(s); return } catch (e: Exception) { onLog("setOutputSurface: $e"); releaseVideo() }
            }
            // ההרצה מחדש של הפריימים נעשית ב-thread של הווידאו, לא כאן (כאן זה ה-thread של המסך)
            replayPending = true
        }
        if (isActive) ensureDecodeThread()
    }

    @Volatile private var replayPending = false

    /** המשתמש סגר את השיקוף בטלוויזיה (חזור) או בשלט. */
    fun stop() {
        if (!isActive) return
        suppressUntil = android.os.SystemClock.uptimeMillis() + 2500
        try { if (loaded) nativeDisconnect() } catch (t: Throwable) { }
        endSession()
    }

    /** אחרי שעצרו בטלוויזיה - לא פותחים שוב בגלל פריים אחרון שעוד היה בדרך */
    @Volatile private var suppressUntil = 0L

    private fun openScreen() {
        if (isActive) return
        if (android.os.SystemClock.uptimeMillis() < suppressUntil) return
        isActive = true
        try {
            appContext.startActivity(
                Intent(appContext, MirrorActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            )
        } catch (e: Exception) {
            Log.w(TAG, "open screen", e)
        }
    }

    private fun endSession() {
        frames = 0
        val wasActive = isActive
        isActive = false
        queue.clear()
        synchronized(lock) {
            releaseVideo()
            gop.clear()
            gopBytes = 0
            gopFull = false
            replayPending = false
            sps = null
            shownSize = null
        }
        synchronized(audioLock) { releaseAudio() }
        if (wasActive) main.post { screen?.onEnded() }
        // ירדנו ל-30 פריימים: מפרסמים את זה לאייפון, כדי שיחול כבר בשיקוף הבא
        if (relaunchAfter) {
            relaunchAfter = false
            main.postDelayed({ if (!isActive) restart() }, 1500)
        }
    }

    @Volatile private var relaunchAfter = false
    /** רצף הפריימים מאז הפריים המלא ארוך מדי לשמירה - אי אפשר יותר להתחיל ממנו מפענח חדש */
    private var gopFull = false
    private var recoveries = 0
    private var badFrames = 0

    /** המפענח נפל באמצע: מתחילים אותו מחדש מהפריים המלא. לא ממשיכים מאמצע הרצף - זה מה שנראה כמו קשקוש. */
    private fun recover(why: String) {
        onLog("decoder recover ($why) gop=${gop.size} full=$gopFull")
        releaseVideo()
        if (gopFull || ++recoveries > 3) giveUp(why) else replayPending = true
    }

    /** אין דרך להציג תמונה תקינה: מסיימים את השיקוף עם הודעה, במקום להראות קשקוש. */
    private fun giveUp(why: String) {
        if (why != "cannot decrypt" && why != "screen opened too late") sharpFailed(why)
        onLog("mirroring ended: $why")
        relaunchAfter = true
        Thread({ stop() }, "airplay-giveup").start()
        main.post { android.widget.Toast.makeText(appContext, "השיקוף נעצר. הפעילו אותו שוב מהאייפון", android.widget.Toast.LENGTH_LONG).show() }
    }

    // ===== וידאו =====
    //
    // הווידאו מגיע מהאייפון על ה-thread של הרשת. אסור לעכב אותו: אם מחכים שם למפענח, האייפון מרגיש
    // שהרשת "איטית", מוריד איכות ומדלג על פריימים - וזה מה שנראה כמו תמונה תקועה ומטושטשת.
    // לכן הרשת רק מכניסה פריימים לתור, ו-thread נפרד מפענח ומציג כל הזמן (גם כשלא מגיע פריים חדש).

    private var decoder: MediaCodec? = null
    private var sps: ByteArray? = null
    private var pps: ByteArray? = null
    private var videoW = 1920
    private var videoH = 1080
    /** הפריימים מאז הפריים המלא האחרון - כדי שהתמונה תופיע מיד כשהמסך נפתח. */
    private val gop = ArrayList<Pair<ByteArray, Long>>()
    private var gopBytes = 0
    private val info = MediaCodec.BufferInfo()
    private var frames = 0L
    private var rendered = 0L
    private val queue = java.util.concurrent.LinkedBlockingQueue<Pair<ByteArray, Long>>()
    @Volatile private var decodeThread: Thread? = null
    /** כמה פעמים בשיחה הזו המפענח לא עמד בקצב (ואז בפעם הבאה מבקשים מהאייפון 30 פריימים במקום 60) */
    private var lagEvents = 0

    @JvmStatic
    fun onVideoSize(width: Int, height: Int, h265: Boolean) {
        onLog("video size $width x $height h265=$h265")
        if (width > 0 && height > 0) {
            videoW = width
            videoH = height
        }
        openScreen()
    }

    @JvmStatic
    fun onVideo(data: ByteArray, ptsUs: Long) {
        if (!isActive) openScreen()
        if (!isActive) return
        // פריים שהפענוח של ההצפנה שלו נכשל - לא מציגים אותו
        if (data.isEmpty() || data[0].toInt() != 0) {
            badFrames++
            if (badFrames == 1 || badFrames % 50 == 0) onLog("bad frame #$badFrames ${data.size}B")
            if (badFrames == 30) giveUp("cannot decrypt")
            return
        }
        badFrames = 0
        if (frames == 0L) { rendered = 0; lagEvents = 0; recoveries = 0 }
        frames++
        if (frames <= 3 || frames % 600 == 0L) onLog("video frame #$frames ${data.size}B decoder=${decoder != null} surface=${surface != null} queue=${queue.size}")
        queue.offer(data to ptsUs)
        ensureDecodeThread()
    }

    private fun ensureDecodeThread() {
        if (decodeThread?.isAlive == true) return
        synchronized(this) {
            if (decodeThread?.isAlive == true) return
            decodeThread = Thread({ decodeLoop() }, "airplay-video").apply {
                priority = Thread.MAX_PRIORITY
                start()
            }
        }
    }

    private fun decodeLoop() {
        try { android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_DISPLAY) } catch (e: Exception) { }
        var idle = 0
        // רק ה-thread הזה נוגע ב-backlog. פריימים אף פעם לא חוזרים לתור של הרשת: אם פריים חדש נכנס בינתיים
        // הסדר מתערבב, והתמונה נהרסת עד הפריים המלא הבא (שאולי לא יגיע)
        val backlog = ArrayDeque<Pair<ByteArray, Long>>()
        var behind = false
        while (true) {
            if (!isActive) backlog.clear()
            if (backlog.isEmpty()) queue.poll(8, java.util.concurrent.TimeUnit.MILLISECONDS)?.let { backlog.addLast(it) }
            while (true) backlog.addLast(queue.poll() ?: break)
            val item = backlog.removeFirstOrNull()
            if (replayPending) synchronized(lock) {
                replayPending = false
                if (surface != null && decoder == null) { if (gopFull) giveUp("screen opened too late") else replay() }
            }
            if (item == null) {
                synchronized(lock) { drain() }
                // אין שיקוף כבר כמה שניות - ה-thread נסגר (ייפתח מחדש עם הפריים הבא)
                if (!isActive && ++idle > 500) break
                continue
            }
            idle = 0
            // המפענח לא עומד בקצב (יותר מחצי שנייה בתור): קופצים לפריים המלא האחרון שבתור, כדי לחזור ל"עכשיו"
            var next = item
            if (backlog.size > 30) {
                if (!behind) {
                    behind = true
                    lagEvents++
                    onLog("decoder behind by ${backlog.size} frames")
                    if (lagEvents == 3) lowerFpsNextTime()
                    val lastIdr = backlog.indexOfLast { isIdr(it.first) }
                    if (lastIdr >= 0) {
                        repeat(lastIdr) { backlog.removeFirst() }
                        next = backlog.removeFirst()
                    }
                }
                if (backlog.size > 600) {
                    lowerFpsNextTime()
                    backlog.clear()
                    giveUp("too slow")
                    continue
                }
            } else if (backlog.size < 5) behind = false
            // מאחרים: מפענחים את כל הפריימים לפי הסדר, אבל מציגים רק חלק - ככה משיגים את הזמן האמיתי בלי לקלקל
            catchingUp = backlog.size > 12
            synchronized(lock) {
                val (data, pts) = next
                val idr = scanNals(data)
                if (idr) {
                    gop.clear()
                    gopBytes = 0
                    gopFull = false
                }
                if (!gopFull && gopBytes < 16 shl 20 && gop.size < 900) {
                    gop += data to pts
                    gopBytes += data.size
                } else if (!gopFull) {
                    // רצף חלקי לא שווה כלום - משחררים את הזיכרון
                    gopFull = true
                    gop.clear()
                    gopBytes = 0
                }
                if (decoder == null) {
                    if (surface != null && idr && !replayPending) startDecoder()
                }
                if (decoder != null) feed(data, pts)
            }
        }
    }

    private fun isIdr(data: ByteArray): Boolean {
        var i = 0
        val n = data.size
        while (i + 4 < n) {
            if (data[i].toInt() == 0 && data[i + 1].toInt() == 0 && data[i + 2].toInt() == 0 && data[i + 3].toInt() == 1) {
                val type = data[i + 4].toInt() and 0x1f
                if (type == 5 || type == 7) return true
                i += 4
            } else i++
        }
        return false
    }

    /** מחפש בתוך הפריים את ה-SPS/PPS (הגדרות הווידאו). מחזיר true אם זה פריים מלא (מתחילים ממנו). */
    private fun scanNals(data: ByteArray): Boolean {
        var idr = false
        var i = 0
        val n = data.size
        val starts = ArrayList<Int>()
        while (i + 3 < n) {
            if (data[i].toInt() == 0 && data[i + 1].toInt() == 0 && data[i + 2].toInt() == 0 && data[i + 3].toInt() == 1) {
                starts += i
                i += 4
            } else i++
        }
        for (k in starts.indices) {
            val s = starts[k] + 4
            if (s >= n) continue
            val end = if (k + 1 < starts.size) starts[k + 1] else n
            when (data[s].toInt() and 0x1f) {
                5 -> idr = true
                7 -> {
                    val newSps = data.copyOfRange(starts[k], end)
                    if (sps != null && !sps.contentEquals(newSps)) {
                        // ההגדרות השתנו (סיבוב מסך / אפליקציה אחרת) - מפענח חדש
                        releaseVideo()
                    }
                    sps = newSps
                    idr = true
                }
                8 -> pps = data.copyOfRange(starts[k], end)
            }
        }
        return idr
    }

    private fun startDecoder() {
        val s = surface ?: return onLog("startDecoder: no surface")
        val spsData = sps ?: return onLog("startDecoder: no sps")
        val ppsData = pps ?: return onLog("startDecoder: no pps")
        // קודם עם "השהיה נמוכה"; אם המפענח של הטלוויזיה לא מכיר את זה - בלי
        var started = false
        for (lowLatency in listOf(true, false)) {
            var codec: MediaCodec? = null
            try {
                val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, videoW, videoH)
                format.setByteBuffer("csd-0", ByteBuffer.wrap(spsData))
                format.setByteBuffer("csd-1", ByteBuffer.wrap(ppsData))
                format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 2 shl 20)
                if (Build.VERSION.SDK_INT >= 31) format.setInteger(MediaFormat.KEY_ALLOW_FRAME_DROP, 0)
                if (lowLatency) {
                    if (Build.VERSION.SDK_INT >= 30) format.setInteger(MediaFormat.KEY_LOW_LATENCY, 1)
                    format.setInteger(MediaFormat.KEY_PRIORITY, 0)
                }
                codec = MediaCodec.createDecoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
                codec.configure(format, s, null, 0)
                codec.setVideoScalingMode(MediaCodec.VIDEO_SCALING_MODE_SCALE_TO_FIT)
                codec.start()
                decoder = codec
                started = true
                onLog("decoder started ${videoW}x$videoH lowLatency=$lowLatency ${codec.name}")
                return
            } catch (e: Exception) {
                onLog("video decoder failed lowLatency=$lowLatency: $e")
                try { codec?.release() } catch (x: Exception) { }
                decoder = null
            }
        }
        if (!started && requestedH > 1080) giveUp("no decoder for ${videoW}x$videoH")
    }

    /** המסך נפתח באמצע: מתחילים מהפריים המלא האחרון ומריצים קדימה עד עכשיו. */
    private fun replay() {
        if (gop.isEmpty()) return
        startDecoder()
        val delay = paceDelayNs
        for ((d, p) in gop.toList()) { if (decoder == null) break; feed(d, p) }
        paceDelayNs = delay; paceReset()
    }

    /** מכניס פריים למפענח. מחכה לו (עד חצי שנייה) במקום לזרוק את הפריים - פריים שנזרק מלכלך את התמונה עד הפריים המלא הבא. */
    private fun feed(data: ByteArray, pts: Long) {
        val codec = decoder ?: return
        try {
            var index = -1
            val deadline = android.os.SystemClock.uptimeMillis() + 1000
            while (index < 0 && android.os.SystemClock.uptimeMillis() < deadline) {
                index = codec.dequeueInputBuffer(5_000)
                if (index < 0) drain()
            }
            if (index >= 0) {
                val buffer = codec.getInputBuffer(index)
                if (buffer != null && data.size <= buffer.capacity()) {
                    buffer.clear()
                    buffer.put(data)
                    codec.queueInputBuffer(index, 0, data.size, pts, 0)
                } else {
                    codec.queueInputBuffer(index, 0, 0, pts, 0)
                }
            } else {
                recover("stuck")
                return
            }
            drain()
        } catch (e: Exception) {
            recover("feed $e")
        }
    }

    // ---- תזמון הפריימים (לשיקוף חלק) ----
    // ברשת אלחוטית הפריימים מגיעים בגושים: כמה ביחד ואז הפסקה. הצגה מיידית = קפיצות.
    // לכן כל פריים מוצג בזמן שלו לפי השעון של האייפון, עם השהיה קטנה (60-250 מ"ש) שבולעת את הגושים.
    // אם הטלוויזיה מאחרת - ההשהיה גדלה קצת; כשהכול יציב - היא קטנה בחזרה.
    private var paceOffsetNs = Long.MIN_VALUE
    private var paceDelayNs = 60_000_000L
    private var paceLate = 0
    private var paceCalm = 0L
    private var paceOk = true          // אם השעון של הפריימים לא נראה הגיוני - מציגים מיד, כמו קודם
    private var paceFirstPts = -1L
    private var paceFirstWall = 0L
    private var paceChecked = 0

    private fun paceReset() { paceOffsetNs = Long.MIN_VALUE; paceFirstPts = -1L; paceChecked = 0 }

    /** מתי להציג את הפריים (שעון System.nanoTime), או 0 = עכשיו. */
    private fun renderAt(ptsUs: Long): Long {
        if (!paceOk || ptsUs <= 0) return 0
        val now = System.nanoTime()
        if (paceFirstPts < 0) { paceFirstPts = ptsUs; paceFirstWall = now }
        else if (paceChecked < 2) {
            val wall = now - paceFirstWall
            if (wall > 3_000_000_000L) {
                val ratio = (ptsUs - paceFirstPts) * 1000.0 / wall
                paceChecked++
                if (ratio < 0.7 || ratio > 1.4) { paceOk = false; onLog("frame clock looks wrong (ratio=$ratio) - showing frames immediately"); return 0 }
                paceFirstPts = ptsUs; paceFirstWall = now
            }
        }
        var target = ptsUs * 1000 + paceOffsetNs
        if (paceOffsetNs == Long.MIN_VALUE || target > now + 600_000_000L || target < now - 600_000_000L) {
            paceOffsetNs = now + paceDelayNs - ptsUs * 1000
            target = now + paceDelayNs
        }
        if (target < now - 15_000_000L) {
            // מאחרים: מגדילים את ההשהיה (עד רבע שנייה) ומיישרים מחדש
            if (++paceLate >= 4) {
                paceLate = 0
                if (paceDelayNs < 250_000_000L) paceDelayNs += 30_000_000L
                paceOffsetNs = now + paceDelayNs - ptsUs * 1000
                paceCalm = now
            }
            return 0
        }
        if (now - paceCalm > 15_000_000_000L && paceDelayNs > 60_000_000L) {
            paceCalm = now; paceDelayNs -= 10_000_000L; paceOffsetNs -= 10_000_000L
        }
        return target
    }

    private var catchingUp = false
    private var outCount = 0L

    /** מציג כל פריים מוכן בזמן שלו. */
    private fun drain() {
        val codec = decoder ?: return
        try {
            while (true) {
                val out = codec.dequeueOutputBuffer(info, 0)
                when {
                    out >= 0 -> {
                        outCount++
                        if (surface == null || (catchingUp && outCount % 3 != 0L)) { codec.releaseOutputBuffer(out, false); continue }
                        val at = renderAt(info.presentationTimeUs)
                        if (at > 0) codec.releaseOutputBuffer(out, at) else codec.releaseOutputBuffer(out, true)
                        rendered++
                        if (rendered == 1L || rendered % 600 == 0L) onLog("rendered frame #$rendered")
                    }
                    out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> reportSize(codec.outputFormat)
                    out == MediaCodec.INFO_TRY_AGAIN_LATER -> break
                }
            }
        } catch (e: Exception) {
            recover("drain $e")
        }
    }

    /** הטלוויזיה לא עמדה ב-60 פריימים בשנייה - מעכשיו מבקשים 30 (חלק יותר בטלוויזיה חלשה). */
    private fun lowerFpsNextTime() {
        if (sharpFailed("too slow")) return
        val prefs = appContext.getSharedPreferences("airplay_guard", Context.MODE_PRIVATE)
        if (prefs.getInt("fps", 60) != 30) {
            onLog("switching to 30fps for next sessions")
            relaunchAfter = true
            prefs.edit().putInt("fps", 30).apply()
        }
    }

    /** הגודל האמיתי של התמונה (בלי שוליים) - כדי שהמסך יציג אותה בלי להימתח. */
    @Volatile var shownSize: Pair<Int, Int>? = null
        private set

    private fun reportSize(f: MediaFormat) {
        try {
            var w = f.getInteger(MediaFormat.KEY_WIDTH)
            var h = f.getInteger(MediaFormat.KEY_HEIGHT)
            if (f.containsKey("crop-right") && f.containsKey("crop-left")) w = f.getInteger("crop-right") - f.getInteger("crop-left") + 1
            if (f.containsKey("crop-bottom") && f.containsKey("crop-top")) h = f.getInteger("crop-bottom") - f.getInteger("crop-top") + 1
            fun opt(k: String) = if (f.containsKey(k)) f.getInteger(k) else -1
            onLog("shown size ${w}x$h range=${opt(MediaFormat.KEY_COLOR_RANGE)} standard=${opt(MediaFormat.KEY_COLOR_STANDARD)} transfer=${opt(MediaFormat.KEY_COLOR_TRANSFER)}")
            shownSize = w to h
            main.post { screen?.onVideoSize(w, h) }
        } catch (e: Exception) { }
    }

    private fun releaseVideo() {
        paceReset()
        try { decoder?.stop() } catch (e: Exception) { }
        try { decoder?.release() } catch (e: Exception) { }
        decoder = null
    }

    @JvmStatic
    fun onVideoReset() {
        paceReset()
        onLog("video reset")
        endSession()
    }

    @JvmStatic
    fun onConnection(count: Int) {
        // לא סוגרים לפי מספר החיבורים - האייפון פותח וסוגר חיבורי עזר; הסגירה האמיתית מגיעה ב-onVideoReset
        onLog("connections=$count")
    }

    // ===== קול =====

    private val audioLock = Object()
    private var audioDecoder: MediaCodec? = null
    private var audioType = 0
    private var track: AudioTrack? = null
    private var volume = 1f
    private val audioInfo = MediaCodec.BufferInfo()

    @JvmStatic
    fun onAudioFormat(ct: Int, spf: Int) {
        onLog("audio ct=$ct spf=$spf")
        synchronized(audioLock) {
            releaseAudio()
            audioType = ct
        }
    }

    @JvmStatic
    fun onAudio(data: ByteArray, ct: Int) {
        synchronized(audioLock) {
            if (audioDecoder == null || ct != audioType) {
                releaseAudio()
                audioType = ct
                audioDecoder = createAudioDecoder(ct) ?: return
            }
            val codec = audioDecoder ?: return
            try {
                val index = codec.dequeueInputBuffer(10_000)
                if (index >= 0) {
                    val buffer = codec.getInputBuffer(index) ?: return
                    buffer.clear()
                    if (data.size > buffer.capacity()) {
                        codec.queueInputBuffer(index, 0, 0, 0, 0)
                        return
                    }
                    buffer.put(data)
                    codec.queueInputBuffer(index, 0, data.size, 0, 0)
                }
                while (true) {
                    val out = codec.dequeueOutputBuffer(audioInfo, 0)
                    if (out >= 0) {
                        val pcm = codec.getOutputBuffer(out)
                        if (pcm != null && audioInfo.size > 0) {
                            val bytes = ByteArray(audioInfo.size)
                            pcm.position(audioInfo.offset)
                            pcm.get(bytes)
                            play(bytes)
                        }
                        codec.releaseOutputBuffer(out, false)
                    } else if (out == MediaCodec.INFO_TRY_AGAIN_LATER) break
                }
            } catch (e: Exception) {
                Log.w(TAG, "audio", e)
                releaseAudio()
            }
        }
    }

    private fun createAudioDecoder(ct: Int): MediaCodec? {
        return try {
            val format: MediaFormat
            when (ct) {
                8 -> { // AAC-ELD - הקול של שיקוף מסך
                    format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, 44100, 2)
                    format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectELD)
                    format.setByteBuffer("csd-0", ByteBuffer.wrap(byteArrayOf(0xF8.toByte(), 0xE8.toByte(), 0x50, 0x00)))
                }
                4 -> { // AAC-LC
                    format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, 44100, 2)
                    format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                    format.setByteBuffer("csd-0", ByteBuffer.wrap(byteArrayOf(0x12, 0x10)))
                }
                2 -> { // ALAC (מוזיקה בלבד, בלי שיקוף) - לא בכל טלוויזיה יש מפענח
                    format = MediaFormat.createAudioFormat("audio/alac", 44100, 2)
                    format.setByteBuffer("csd-0", ByteBuffer.wrap(hex("000001600010280a0e0200ff00000000000000000000ac44")))
                }
                else -> return null
            }
            val mime = format.getString(MediaFormat.KEY_MIME)!!
            MediaCodec.createDecoderByType(mime).apply {
                configure(format, null, null, 0)
                start()
            }
        } catch (e: Exception) {
            onLog("audio decoder failed ct=$ct: $e")
            null
        }
    }

    private fun hex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    /** כמה פריימים של קול נכתבו לרמקול (סופרים כ-Int, כמו playbackHeadPosition, כדי שהחיסור יעבוד גם אחרי "גלישה") */
    private var writtenFrames = 0
    private var droppedChunks = 0
    private var lastHead = 0
    private var headMovedAt = 0L
    private var lastPlayAt = 0L
    private var lowLatencyAudio = true

    /**
     * משמיע קול. שומרים שבתור לרמקול לא יהיה יותר מ-0.12 שנייה: אם הצטבר יותר (רשת שגמגמה, שעון של האייפון
     * קצת מהיר) - מדלגים על חתיכה קטנה של 10ms, וכך הקול לא "נגרר" אחרי התמונה.
     */
    private fun play(pcm: ByteArray) {
        val t = track ?: try {
            val min = AudioTrack.getMinBufferSize(44100, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
            AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(44100).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
                .setBufferSizeInBytes(maxOf(min, 44100 / 5 * 4)) // 0.2 שנייה - קצת יותר מהתקרה, כדי שכתיבה לא תיחתך
                .setTransferMode(AudioTrack.MODE_STREAM)
                .setPerformanceMode(if (lowLatencyAudio) AudioTrack.PERFORMANCE_MODE_LOW_LATENCY else AudioTrack.PERFORMANCE_MODE_NONE)
                .build()
                .also {
                    it.setVolume(volume)
                    if (Build.VERSION.SDK_INT >= 31) try { it.setStartThresholdInFrames(44100 * 6 / 100) } catch (e: Exception) { }
                    it.play()
                    track = it
                    writtenFrames = 0
                    droppedChunks = 0
                    lastHead = 0
                    headMovedAt = android.os.SystemClock.uptimeMillis()
                    onLog("audio track buffer=${it.bufferSizeInFrames} frames min=${min / 4}")
                }
        } catch (e: Exception) {
            return
        }
        // הרמקול מתחיל לנגן רק כשהתור שלו מלא מספיק. לכן כל עוד הוא לא זז - ממלאים, ולא מדלגים
        // (הדילוג לפני שהתחיל לנגן השאיר את השיקוף בלי קול בכלל)
        val head = t.playbackHeadPosition
        val nowMs = android.os.SystemClock.uptimeMillis()
        if (nowMs - lastPlayAt > 300) headMovedAt = nowMs // חזרנו מהפסקה (לא תקלה)
        lastPlayAt = nowMs
        if (head != lastHead) {
            if (lastHead <= 0 && head > 0) onLog("audio playing")
            lastHead = head
            headMovedAt = nowMs
        }
        val pending = writtenFrames - head
        if (head > 0 && nowMs - headMovedAt < 150 && pending > MAX_PENDING_FRAMES) {
            droppedChunks++
            if (droppedChunks == 1 || droppedChunks % 200 == 0) onLog("audio catching up (dropped $droppedChunks chunks, pending=$pending)")
            return
        }
        val n = t.write(pcm, 0, pcm.size, AudioTrack.WRITE_NON_BLOCKING)
        if (n > 0) writtenFrames += n / 4
        // הרמקול תקוע כבר שנייה וחצי למרות שיש מה לנגן: פותחים אותו מחדש במצב הרגיל
        if (nowMs - headMovedAt > 1500 && pending > 0) {
            onLog("audio stuck at $head pending=$pending - reopening")
            lowLatencyAudio = false
            try { t.release() } catch (e: Exception) { }
            track = null
        }
    }

    private const val MAX_PENDING_FRAMES = 44100 * 12 / 100

    private fun releaseAudio() {
        try { audioDecoder?.stop() } catch (e: Exception) { }
        try { audioDecoder?.release() } catch (e: Exception) { }
        audioDecoder = null
        try { track?.stop() } catch (e: Exception) { }
        try { track?.release() } catch (e: Exception) { }
        track = null
    }

    /** כפתורי הווליום באייפון משנים את עוצמת הקול בטלוויזיה (רק של השיקוף). */
    @JvmStatic
    fun onVolume(db: Float) {
        volume = when {
            db <= -144f -> 0f
            db >= 0f -> 1f
            else -> 10f.pow(db.coerceAtLeast(-30f) / 20f)
        }
        synchronized(audioLock) { try { track?.setVolume(volume) } catch (e: Exception) { } }
    }

    /** יומן קצר של AirPlay - אפשר להעתיק אותו מהשלט כשמשהו לא עובד */
    private val logLines = ArrayDeque<String>()

    fun log(): String = synchronized(logLines) { logLines.joinToString("\n") }

    @JvmStatic
    fun onLog(message: String) {
        Log.i(TAG, message)
        val time = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(java.util.Date())
        synchronized(logLines) {
            logLines.addLast("$time ${message.trim().take(300)}")
            while (logLines.size > 120) logLines.removeFirst()
        }
    }
}
