package com.myphone.tvremote

import org.junit.Assert.*
import org.junit.Test

class ZoomFinderTest {
    private val w = 54
    private val h = 117
    /** מלבנים מוארים על רקע שחור: x1,y1,x2,y2 */
    private fun img(vararg r: IntArray, w: Int = this.w, h: Int = this.h) = BooleanArray(w * h) { i ->
        r.any { i % w >= it[0] && i % w < it[2] && i / w >= it[1] && i / w < it[3] }
    }
    private val video = intArrayOf(0, 43, 54, 73) // 16:9 באמצע טלפון עומד
    private fun locked() = ZoomFinder().apply { repeat(3) { feed(img(video), w, h) }; assertNotNull(crop) }

    @Test fun zoomsTelegramVideo() {
        val c = locked().crop!!
        assertEquals(43f / h, c[1], 0.01f); assertEquals(73f / h, c[3], 0.01f)
    }
    @Test fun darkSceneDoesNotShrink() {
        val f = locked()
        repeat(60) { assertFalse(f.feed(img(), w, h)) }                          // שחור לגמרי
        repeat(60) { assertFalse(f.feed(img(intArrayOf(20, 55, 30, 60)), w, h)) } // רק נר קטן באמצע
        assertNotNull(f.crop)
    }
    @Test fun shortControlsDoNotShrink() {
        val f = locked()
        repeat(4) { assertFalse(f.feed(img(video, intArrayOf(0, 0, 54, 14), intArrayOf(0, 100, 54, 117)), w, h)) }
        repeat(5) { assertFalse(f.feed(img(video), w, h)) }
        assertNotNull(f.crop)
    }
    @Test fun leavingVideoReturnsToFullPhone() {
        val f = locked()
        repeat(6) { f.feed(img(intArrayOf(0, 0, 54, 117)), w, h) }
        assertNull(f.crop)
    }
    @Test fun normalScreenIsNotZoomed() {
        val f = ZoomFinder()
        repeat(20) { f.feed(img(intArrayOf(0, 0, 54, 117)), w, h) }
        assertNull(f.crop)
        repeat(20) { f.feed(img(intArrayOf(0, 10, 54, 40), intArrayOf(0, 60, 54, 117)), w, h) }
        assertNull(f.crop)
    }
    @Test fun landscapePhoneWithSideBars() {
        val f = ZoomFinder()
        repeat(3) { f.feed(img(intArrayOf(9, 0, 87, 44), w = 96, h = 44), 96, 44) }
        assertEquals(9f / 96, f.crop!![0], 0.01f)
    }
    @Test fun startsInDarkSceneThenGrows() {
        val f = ZoomFinder()
        repeat(4) { f.feed(img(intArrayOf(8, 48, 46, 66)), w, h) }
        repeat(8) { f.feed(img(video), w, h) }
        assertEquals(43f / h, f.crop!![1], 0.03f)
    }
    @Test fun parsesSavedNetworks() {
        val out = "Network Id      SSID                         Security type\n" +
            "%-12d %-32s %-4s\n".format(0, "My Home WiFi", "wpa2-psk^") + "%-12d %-32s %-4s\n".format(3, "הבית שלנו", "wpa2-psk/wpa3-sae^")
        assertEquals(listOf(0 to "My Home WiFi", 3 to "הבית שלנו"), WifiKeeper.parseSaved(out))
        assertEquals(emptyList<Pair<Int, String>>(), WifiKeeper.parseSaved("No networks"))
    }
}
