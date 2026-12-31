package com.myphone.tvremote

import kotlin.math.abs

/**
 * מחליט איזה חלק מהשיקוף הוא "הסרטון", כדי להציג אותו על כל המסך.
 * מקבל כל חצי שנייה תמונה קטנה של השיקוף (רק: איפה מואר ואיפה שחור), ומחזיר [שמאל, למעלה, ימין, למטה] או null = כל התמונה.
 *
 * סצנה חשוכה בסרטון נראית בדיוק כמו פסים שחורים. לכן אחרי שמצאנו סרטון נשארים עליו, ומשחררים רק כשמופיעה
 * לאורך זמן תמונה אמיתית *מחוץ* לו (יצאתם מהסרטון) - ולא כשהסרטון עצמו נהיה כהה.
 */
class ZoomFinder {
    var crop: FloatArray? = null
        private set
    private val recent = ArrayDeque<BooleanArray>()
    private var w = 0
    private var h = 0
    private var candidate: FloatArray? = null
    private var candidateCount = 0
    private var outside = 0

    fun reset() {
        crop = null
        recent.clear()
        candidate = null
        candidateCount = 0
        outside = 0
    }

    /** מחזיר true אם ההגדלה השתנתה */
    fun feed(lit: BooleanArray, width: Int, height: Int): Boolean {
        if (width != w || height != h) { reset(); w = width; h = height }
        if (lit.none { it }) return false // הכול שחור - לא לומדים מזה כלום
        recent.addLast(lit)
        while (recent.size > KEEP) recent.removeFirst()
        val now = crop
        if (now != null) {
            // רק מה שמחוץ לסרטון קובע
            if (litOutside(lit, now) < OUTSIDE_MAX) { outside = 0; return false }
            if (++outside < RELEASE_AFTER) return false
            // אולי זה פשוט סרטון אחר / גדול יותר: עוברים אליו ישר, בלי לקפוץ קודם לתמונה הקטנה
            val next = find(union())
            outside = 0
            candidate = null
            candidateCount = 0
            if (same(next, now)) return false
            crop = next
            if (next == null) recent.clear()
            return true
        }

        val found = find(union())
        if (found == null) { candidate = null; candidateCount = 0; return false }
        if (same(found, candidate)) candidateCount++ else candidateCount = 1
        candidate = found
        if (candidateCount < LOCK_AFTER) return false
        crop = found
        candidate = null
        candidateCount = 0
        outside = 0
        return true
    }

    /** כל מה שהיה מואר בשניות האחרונות */
    private fun union(): BooleanArray {
        val out = BooleanArray(w * h)
        for (frame in recent) for (i in out.indices) if (frame[i]) out[i] = true
        return out
    }

    /** הגוש המואר הגדול ביותר, אם הוא נראה כמו סרטון: מלבן שוכב ומלא, וכמעט הכול מסביבו שחור. */
    private fun find(lit: BooleanArray): FloatArray? {
        var best: IntArray? = null
        var bestArea = 0
        var y = 0
        while (y < h) {
            if (rowCount(lit, y) < maxOf(2, w / 12)) { y++; continue }
            val top = y
            while (y < h && rowCount(lit, y) >= maxOf(2, w / 12)) y++
            val bottom = y // לא כולל
            var left = w
            var right = 0
            for (x in 0 until w) {
                var c = 0
                for (yy in top until bottom) if (lit[yy * w + x]) c++
                if (c >= maxOf(1, (bottom - top) / 12)) { if (x < left) left = x; right = x + 1 }
            }
            val area = (right - left) * (bottom - top)
            if (right > left && area > bestArea) { bestArea = area; best = intArrayOf(left, top, right, bottom) }
        }
        val b = best ?: return null
        var inside = 0
        for (yy in b[1] until b[3]) for (x in b[0] until b[2]) if (lit[yy * w + x]) inside++
        val rect = floatArrayOf(b[0].toFloat() / w, b[1].toFloat() / h, b[2].toFloat() / w, b[3].toFloat() / h)
        val fw = rect[2] - rect[0]
        val fh = rect[3] - rect[1]
        val aspect = (fw * w) / (fh * h)
        val videoLike = inside > bestArea * 0.5f && aspect in 1.2f..2.6f && fh > 0.15f && fw > 0.3f && fw * fh < 0.94f
        return if (videoLike && litOutside(lit, rect) < OUTSIDE_MAX) rect else null
    }

    private fun rowCount(lit: BooleanArray, y: Int): Int {
        var c = 0
        for (x in 0 until w) if (lit[y * w + x]) c++
        return c
    }

    /** איזה חלק מהשטח שמחוץ למלבן מואר (עם שוליים של נקודה אחת מסביב) */
    private fun litOutside(lit: BooleanArray, r: FloatArray): Float {
        val l = Math.round(r[0] * w) - 1
        val t = Math.round(r[1] * h) - 1
        val rr = Math.round(r[2] * w)
        val bb = Math.round(r[3] * h)
        var all = 0
        var on = 0
        for (y in 0 until h) for (x in 0 until w) {
            if (x in l..rr && y in t..bb) continue
            all++
            if (lit[y * w + x]) on++
        }
        return if (all == 0) 0f else on.toFloat() / all
    }

    private fun same(a: FloatArray?, b: FloatArray?): Boolean {
        if (a == null || b == null) return a == null && b == null
        for (i in 0..3) if (abs(a[i] - b[i]) > 0.04f) return false
        return true
    }

    companion object {
        private const val KEEP = 6           // 3 שניות
        private const val LOCK_AFTER = 2
        private const val RELEASE_AFTER = 5  // 2.5 שניות: כפתורי הנגן שקופצים לרגע לא מקטינים את הסרטון
        private const val OUTSIDE_MAX = 0.07f
    }
}
