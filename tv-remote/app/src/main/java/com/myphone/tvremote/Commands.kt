package com.myphone.tvremote

import android.content.Context
import android.content.Intent
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject

/** כל הפקודות שהטלפון יכול לשלוח, גם דרך הרשת הביתית וגם דרך האינטרנט. */
object Commands {
    class Result(val ok: Boolean, val body: Any)

    private fun ok(body: Any = JSONObject().put("ok", true)) = Result(true, body)
    private fun fail(error: String) = Result(false, JSONObject().put("error", error))

    /** מתי השתמשו בשלט לאחרונה (לא כולל בדיקות מצב) - לא מעדכנים באמצע שימוש */
    @Volatile var lastUse = 0L

    /** פקודות שפותחות משהו: אחריהן לא מחזירים למסך הבית, גם מיד אחרי הדלקה */
    private val CHOICES = setOf("launch", "key", "click", "youtube", "web_search", "install_store")

    fun handle(context: Context, command: String, params: Map<String, String>): Result {
        if (command != "status" && command != "diag" && command != "keyboards") lastUse = System.currentTimeMillis()
        if (command in CHOICES && params["k"] != "HOME") RemoteAccessibility.markChoice()
        return handleInner(context, command, params)
    }

    private fun handleInner(context: Context, command: String, params: Map<String, String>): Result = when (command) {
        "status" -> {
            AdbBridge.ensureConnected()
            AdbBridge.ensureAccessibility()
            ok(
            JSONObject()
                .put("connected", AdbBridge.connected)
                .put("status", AdbBridge.status)
                .put("name", TvIdentity.name(context))
                .put("tv", TvIdentity.id(context))
                .put("remoteUrl", Config.remoteUrl(TvIdentity.id(context)))
                .put("cloud", CloudRelay.online)
                .put("lan", RemoteService.address().removePrefix("http://").substringBefore(':'))
                .put("mirrorPort", MirrorServer.PORT)
                .put("airplay", AirPlayServer.port > 0)
                .put("version", Updater.currentVersion(context))
                .put("update", Updater.state)
                .put("airplayError", AirPlayServer.lastError)
                .put("homeOurs", RemoteAccessibility.homeTakeover(context))
            )
        }
        // מסך הבית שלנו - מדליקים/מכבים גם מהטלפון
        "home_mode" -> {
            val prefs = context.getSharedPreferences("home", Context.MODE_PRIVATE)
            if (params["on"] == "1") {
                RemoteAccessibility.originalHome(context)
                prefs.edit().putBoolean("takeover", true).apply()
                HomeGuard.apply()
                context.startActivity(Intent(context, HomeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } else {
                prefs.edit().putBoolean("takeover", false).apply()
                HomeGuard.restore(prefs.getString("original", null))
            }
            ok(JSONObject().put("homeOurs", params["on"] == "1"))
        }
        "key" -> {
            val code = KEYS[params["k"]]
            if (code == null) fail("unknown key") else if (params["k"] == "HOME") {
                // "בית" בשלט שלנו פותח את מסך הבית שלנו
                CursorOverlay.hide()
                // ישירות (מיידי); "am start" דרך ADB לוקח כמעט שנייה בטלוויזיה חלשה - רק כגיבוי
                try {
                    (RemoteAccessibility.instance ?: context).startActivity(
                        android.content.Intent(context, HomeActivity::class.java)
                            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP),
                    )
                } catch (e: Exception) {
                    AdbBridge.shell("am start -n ${context.packageName}/${context.packageName}.HomeActivity")
                }
                ok()
            } else {
                CursorOverlay.hide()
                // עונים רק אחרי שהלחיצה באמת נלחצה. אם לא - הטלפון יודע, ומנסה שוב
                if (AdbBridge.pressKeys(code, (params["n"]?.toIntOrNull() ?: 1).coerceIn(1, 10))) ok() else fail("key_failed")
            }
        }
        "text" -> {
            val text = params["t"].orEmpty()
            if (text.length > 300) fail("too_long") else AdbBridge.typeText(text)?.let { fail(it) } ?: ok()
        }
        "mouse" -> {
            val dx = params["dx"]?.toFloatOrNull() ?: 0f
            val dy = params["dy"]?.toFloatOrNull() ?: 0f
            CursorOverlay.move(dx.coerceIn(-400f, 400f), dy.coerceIn(-400f, 400f))
            ok()
        }
        "click" -> {
            AdbBridge.ensureAccessibility()
            ok(JSONObject().put("ok", true).put("how", CursorOverlay.click()))
        }
        "longpress" -> { CursorOverlay.longPress(); ok() }
        "scroll" -> {
            CursorOverlay.scroll(
                (params["dx"]?.toFloatOrNull() ?: 0f).coerceIn(-600f, 600f),
                (params["dy"]?.toFloatOrNull() ?: 0f).coerceIn(-600f, 600f),
            )
            ok()
        }
        "submit" -> { AdbBridge.submitText(); ok() }
        "youtube" -> {
            val query = params["q"].orEmpty().trim()
            if (query.isEmpty() || query.length > 300) fail("empty") else {
                val smartTube = Apps.smartTubeSearch(context, query)
                if (smartTube != null) AdbBridge.shell(smartTube)
                else AdbBridge.youtubeSearch(query, Apps.youtubeApp(context))
                ok(JSONObject().put("ok", true).put("app", if (smartTube != null) "smarttube" else "youtube"))
            }
        }
        "web_search" -> {
            val query = params["q"].orEmpty().trim()
            if (query.isEmpty() || query.length > 300) fail("empty") else { AdbBridge.webSearch(query); ok() }
        }
        "apps" -> {
            val array = JSONArray()
            for ((pkg, label) in Apps.list(context)) array.put(JSONObject().put("pkg", pkg).put("label", label))
            ok(array)
        }
        "icon" -> {
            val pkg = params["pkg"].orEmpty()
            val png = Apps.iconPng(context, pkg, 72)
            if (png == null) fail("not found")
            else ok(JSONObject().put("pkg", pkg).put("png", Base64.encodeToString(png, Base64.NO_WRAP)))
        }
        "launch" -> if (Apps.launch(context, params["pkg"].orEmpty())) ok() else fail("not found")
        "reconnect" -> { AdbBridge.reconnect(); ok() }
        "keyboard" -> { AdbBridge.useGboard(); ok() }
        "keyboards" -> {
            val (current, list) = AdbBridge.keyboards()
            val array = JSONArray()
            for (id in list) {
                val pkg = id.substringBefore('/')
                val label = try { context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(pkg, 0)).toString() } catch (e: Exception) { pkg }
                array.put(JSONObject().put("id", id).put("label", label))
            }
            ok(JSONObject().put("ok", true).put("current", current ?: "").put("list", array))
        }
        "set_keyboard" -> if (AdbBridge.setKeyboard(params["id"].orEmpty())) ok() else fail("bad keyboard")
        "recent" -> {
            val array = JSONArray()
            for ((pkg, label) in Apps.recent(context)) array.put(JSONObject().put("pkg", pkg).put("label", label))
            ok(array)
        }
        "update_check" -> { Updater.checkNow(context, force = true); ok(JSONObject().put("ok", true).put("version", Updater.currentVersion(context)).put("state", Updater.state)) }
        "diag" -> ok(JSONObject().put("ok", true).put("text", Diagnostics.report(context)))
        "airplay_log" -> ok(JSONObject().put("ok", true).put("log", AirPlayServer.log()).put("port", AirPlayServer.port).put("error", AirPlayServer.lastError))
        "mirror_zoom" -> {
            val screen = MirrorActivity.current
            if (screen == null) fail("not_mirroring") else { screen.runOnUiThread { screen.toggleZoom() }; ok() }
        }
        "mirror_stop" -> { MirrorServer.stop(); AirPlayServer.stop(); ok() }
        "storage" -> ok(StorageReport.build(context))
        "delete_download" -> if (StorageReport.deleteDownload(params["name"].orEmpty())) ok() else fail("not deleted")
        "clean_downloads" -> ok(StorageReport.cleanDownloads())
        "uninstall" -> if (StorageReport.uninstall(context, params["pkg"].orEmpty())) ok() else fail("not removed")
        "install_store" -> {
            val error = if (StoreInstaller.installed(context)) null else StoreInstaller.install(context)
            if (error == null) { StoreInstaller.open(context); ok(JSONObject().put("ok", true)) } else fail(error)
        }
        "boost" -> ok(JSONObject().put("ok", true).put("freedMb", Speed.boost(context)))
        "trim" -> ok(JSONObject().put("ok", true).put("freed", StorageReport.trimCaches(context)))
        "photos" -> {
            val list = JSONArray()
            for (file in PhotoStore.list(context)) {
                list.put(JSONObject().put("id", file.nameWithoutExtension).put("thumb", PhotoStore.thumb(file)))
            }
            ok(JSONObject().put("photos", list).put("interval", PhotoStore.intervalSec(context)))
        }
        "photo_add" -> {
            val error = PhotoStore.addPart(
                context, params["id"].orEmpty(),
                params["part"]?.toIntOrNull() ?: -1, params["total"]?.toIntOrNull() ?: 0, params["data"].orEmpty(),
            )
            if (error == null) ok() else fail(error)
        }
        "photo_delete" -> if (PhotoStore.delete(context, params["id"].orEmpty())) ok() else fail("not found")
        "photo_interval" -> {
            PhotoStore.setInterval(context, params["sec"]?.toIntOrNull() ?: 20)
            ok()
        }
        "rename" -> {
            val name = params["name"].orEmpty().trim()
            if (name.isEmpty() || name.length > 30) fail("bad name") else {
                TvIdentity.setName(context, name)
                AirPlayServer.restart() // שהאייפון יראה את השם החדש
                ok()
            }
        }
        else -> fail("unknown command")
    }
}
