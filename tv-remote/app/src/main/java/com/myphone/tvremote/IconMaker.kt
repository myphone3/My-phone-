package com.myphone.tvremote

import android.content.Context
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.util.DisplayMetrics
import java.io.File
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * מכין את האייקונים והתמונות של מסך הבית:
 * - לוקח מכל אפליקציה את הקובץ הכי חד שיש בה (אנדרואיד נותן כברירת מחדל את הגרסה הקטנה, לפי צפיפות הטלוויזיה)
 * - כל האייקונים יוצאים באותו גודל בדיוק, ממלאים את הריבוע, עם אותן פינות עגולות
 * - התוצאה נשמרת בדיסק, כך שבפעם הבאה היא עולה מיד בלי לעבד שוב
 */
object IconMaker {
    /** מעלים את המספר כשמשנים את העיצוב, כדי שהאייקונים השמורים ייבנו מחדש. */
    private const val VERSION = 1
    private const val RADIUS = 0.235f

    fun icon(context: Context, info: ActivityInfo, size: Int): Drawable? =
        cached(context, "i", info, size, size) {
            val source = sharp(context, info, intArrayOf(info.icon, info.applicationInfo.icon)) ?: info.loadIcon(context.packageManager)
            round(square(source, size), size * RADIUS)
        }

    /**
     * תמונה רחבה לכרטיס במועדפים. אם התמונה של האפליקציה קטנה מדי (הייתה נראית מרוחה) - מחזיר null,
     * ואז הכרטיס נבנה מהאייקון החד.
     */
    fun banner(context: Context, info: ActivityInfo, override: Drawable?, width: Int, height: Int): Drawable? =
        cached(context, "b", info, width, height) {
            val source = override
                ?: sharp(context, info, intArrayOf(info.banner, info.applicationInfo.banner))
                ?: return@cached null
            if (source is BitmapDrawable && source.bitmap.width < width * 0.7f) return@cached null
            Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { cover(source, Canvas(it), width, height) }
        }

    /** כרטיס רחב לאפליקציה בלי תמונה טובה: רקע בצבע של האייקון, והאייקון החד באמצע. */
    fun card(context: Context, info: ActivityInfo, width: Int, height: Int): Drawable? =
        cached(context, "c", info, width, height) {
            val size = (height * 0.64f).toInt()
            val icon = (icon(context, info, size) as? BitmapDrawable)?.bitmap ?: return@cached null
            val base = average(icon)
            val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(out)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.DITHER_FLAG)
            paint.shader = android.graphics.LinearGradient(0f, 0f, width.toFloat(), height.toFloat(), tone(base, 0.62f), tone(base, 0.30f), Shader.TileMode.CLAMP)
            canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
            canvas.drawBitmap(icon, (width - size) / 2f, (height - size) / 2f, Paint(Paint.FILTER_BITMAP_FLAG))
            out
        }

    // ===== שמירה בדיסק =====

    private fun cached(context: Context, kind: String, info: ActivityInfo, w: Int, h: Int, make: () -> Bitmap?): Drawable? {
        val dir = File(context.cacheDir, "icons$VERSION").apply { mkdirs() }
        // עדכון של האפליקציה משנה את השם, ולכן האייקון ייבנה מחדש
        val stamp = try { File(info.applicationInfo.sourceDir).lastModified() } catch (e: Exception) { 0L }
        val prefix = "$kind-${info.packageName}-${w}x$h-"
        val file = File(dir, "$prefix$stamp.png")
        if (file.exists()) {
            if (file.length() == 0L) return null // כבר בדקנו: אין לה תמונה מתאימה
            BitmapFactory.decodeFile(file.path)?.let { return BitmapDrawable(context.resources, it) }
        }
        val bitmap = try { make() } catch (e: Exception) { return null } catch (e: OutOfMemoryError) { return null }
        try {
            dir.listFiles { f -> f.name.startsWith(prefix) }?.forEach { it.delete() }
            val temp = File.createTempFile("new", null, dir)
            if (bitmap != null) temp.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            if (!temp.renameTo(file)) temp.delete()
        } catch (e: Exception) { }
        return bitmap?.let { BitmapDrawable(context.resources, it) }
    }

    // ===== טעינה חדה =====

    private fun sharp(context: Context, info: ActivityInfo, ids: IntArray): Drawable? {
        val id = ids.firstOrNull { it != 0 } ?: return null
        val res = try { context.packageManager.getResourcesForApplication(info.applicationInfo) } catch (e: Exception) { return null }
        for (density in intArrayOf(DisplayMetrics.DENSITY_XXXHIGH, DisplayMetrics.DENSITY_XXHIGH, 0)) {
            try { res.getDrawableForDensity(id, density, null)?.let { return it } } catch (e: Exception) { } catch (e: OutOfMemoryError) { }
        }
        return null
    }

    // ===== ציור =====

    private fun square(source: Drawable, size: Int): Bitmap {
        val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        if (source is AdaptiveIconDrawable) {
            // אייקון מודרני: מציירים את השכבות עצמן בלי המסכה של הטלוויזיה (שיכולה להיות עיגול או ריבוע חד)
            canvas.drawColor(Color.WHITE)
            val extra = size / 4 // 108 יחידות, מתוכן 72 נראות
            for (layer in listOf(source.background, source.foreground)) {
                layer ?: continue
                layer.setBounds(-extra, -extra, size + extra, size + extra)
                layer.draw(canvas)
            }
            return out
        }
        // אייקון ישן: מורידים את השוליים השקופים, ואז ממלאים את כל הריבוע
        val work = max(size, 192)
        val raw = Bitmap.createBitmap(work, work, Bitmap.Config.ARGB_8888)
        contain(source, Canvas(raw), work)
        val px = IntArray(work * work)
        raw.getPixels(px, 0, work, 0, 0, work, work)
        var left = work; var top = work; var right = -1; var bottom = -1; var solid = 0
        for (y in 0 until work) for (x in 0 until work) if (px[y * work + x] ushr 24 > 200) {
            solid++
            if (x < left) left = x; if (x > right) right = x
            if (y < top) top = y; if (y > bottom) bottom = y
        }
        if (right < 0) return raw.let { Bitmap.createScaledBitmap(it, size, size, true) }
        val w = right - left + 1; val h = bottom - top + 1; val side = max(w, h)
        val full = min(w, h) >= side * 0.94f && solid >= w * h * 0.75f // ריבוע (עם או בלי פינות) או עיגול מלא
        val edge = if (full) edgeColor(px, work, left, top, right, bottom) else null
        canvas.drawColor(edge ?: Color.WHITE)
        // צבע אחיד בשוליים: ממשיכים אותו עד הפינות. אחרת: הציור יושב על לוח לבן עם קצת אוויר
        val opaque = full && solid >= w * h * 0.985f
        val scale = size / side.toFloat() * if (opaque) 1f else if (edge != null) 1.03f else 0.76f
        val m = Matrix().apply {
            setTranslate(-(left + w / 2f), -(top + h / 2f)); postScale(scale, scale); postTranslate(size / 2f, size / 2f)
        }
        canvas.drawBitmap(raw, m, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        raw.recycle()
        return out
    }

    /** הצבע של היקף האייקון, אם הוא אחיד. */
    private fun edgeColor(px: IntArray, work: Int, l: Int, t: Int, r: Int, b: Int): Int? {
        val inset = max(2, (r - l) / 28)
        val cx = (l + r) / 2; val cy = (t + b) / 2; val d = (r - l) / 6
        val points = listOf(
            l + inset to cy, r - inset to cy, cx to t + inset, cx to b - inset,
            l + inset to cy - d, l + inset to cy + d, r - inset to cy - d, r - inset to cy + d,
        ).map { (x, y) -> px[y.coerceIn(0, work - 1) * work + x.coerceIn(0, work - 1)] }
        val red = points.sumOf { Color.red(it) } / points.size
        val green = points.sumOf { Color.green(it) } / points.size
        val blue = points.sumOf { Color.blue(it) } / points.size
        val even = points.all { it ushr 24 > 200 && abs(Color.red(it) - red) + abs(Color.green(it) - green) + abs(Color.blue(it) - blue) < 90 }
        return if (even) Color.rgb(red, green, blue) else null
    }

    private fun round(source: Bitmap, radius: Float): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
        Canvas(out).drawRoundRect(0f, 0f, source.width.toFloat(), source.height.toFloat(), radius, radius, paint)
        return out
    }

    private fun contain(d: Drawable, canvas: Canvas, size: Int) {
        val iw = d.intrinsicWidth.takeIf { it > 0 } ?: size
        val ih = d.intrinsicHeight.takeIf { it > 0 } ?: size
        val k = size / max(iw, ih).toFloat()
        val w = (iw * k).toInt(); val h = (ih * k).toInt()
        d.isFilterBitmap = true
        d.setBounds((size - w) / 2, (size - h) / 2, (size + w) / 2, (size + h) / 2)
        d.draw(canvas)
    }

    private fun cover(d: Drawable, canvas: Canvas, width: Int, height: Int) {
        val iw = d.intrinsicWidth.takeIf { it > 0 } ?: width
        val ih = d.intrinsicHeight.takeIf { it > 0 } ?: height
        val k = max(width / iw.toFloat(), height / ih.toFloat())
        val w = Math.round(iw * k); val h = Math.round(ih * k)
        d.isFilterBitmap = true
        val x = (width - w) / 2; val y = (height - h) / 2
        d.setBounds(x, y, x + w, y + h)
        d.draw(canvas)
    }

    /** הצבע הבולט באייקון (פיקסלים צבעוניים שוקלים יותר מלבן, אפור ושחור). */
    private fun average(b: Bitmap): Int {
        var r = 0.0; var g = 0.0; var bl = 0.0; var sum = 0.0
        val step = max(1, b.width / 24)
        val hsv = FloatArray(3)
        for (y in 0 until b.height step step) for (x in 0 until b.width step step) {
            val c = b.getPixel(x, y)
            if (c ushr 24 < 200) continue
            Color.colorToHSV(c, hsv)
            val weight = 0.02 + hsv[1] * hsv[2]
            r += Color.red(c) * weight; g += Color.green(c) * weight; bl += Color.blue(c) * weight; sum += weight
        }
        return if (sum == 0.0) Color.GRAY else Color.rgb((r / sum).toInt(), (g / sum).toInt(), (bl / sum).toInt())
    }

    private fun tone(color: Int, value: Float): Int {
        val hsv = FloatArray(3)
        Color.colorToHSV(color, hsv)
        hsv[1] = min(hsv[1], 0.72f); hsv[2] = value
        return Color.HSVToColor(hsv)
    }
}
