package com.myphone.tvremote

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLExt
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * מצייר את השיקוף בעצמנו (OpenGL), על משטח קבוע שמכסה בדיוק את כל מסך הטלוויזיה.
 *
 * קודם הגדלנו סרטון ע"י משטח וידאו ענק שחורג מגבולות המסך. לא כל טלוויזיה יודעת לחתוך משטח כזה - וזה יכול להשאיר
 * פס שחור בצד או תמונה שלא מגיעה עד הקצה. כאן המשטח אף פעם לא זז ולא משנה גודל; רק הציור בתוכו משתנה.
 * חוץ מזה אפשר כאן להבהיר את התמונה.
 */
class MirrorRenderer private constructor(private val output: Surface, private val outW: Int, private val outH: Int) {

    private val thread = HandlerThread("mirror-gl", android.os.Process.THREAD_PRIORITY_DISPLAY).apply { start() }
    private val gl = Handler(thread.looper)

    /** לכאן המפענח כותב את הווידאו */
    lateinit var input: Surface
        private set
    private lateinit var texture: SurfaceTexture

    private var display = EGL14.EGL_NO_DISPLAY
    private var context = EGL14.EGL_NO_CONTEXT
    private var window = EGL14.EGL_NO_SURFACE
    private var program = 0
    private var tex = 0
    private var aPos = 0
    private var aTex = 0
    private var uMatrix = 0
    private var uGamma = 0
    private val matrix = FloatArray(16)
    private var hasFrame = false
    private var released = false

    /** איפה התמונה המלאה יושבת על המסך: שמאל, למעלה, ימין, למטה. 0..1 = המסך; מה שחורג פשוט לא מצויר */
    private var place = floatArrayOf(0f, 0f, 1f, 1f)
    private var gamma = 1f

    private var fbo = 0
    private var fboTex = 0
    private var fboW = 0
    private var fboH = 0

    fun setPlace(left: Float, top: Float, right: Float, bottom: Float) = post {
        place = floatArrayOf(left, top, right, bottom)
        if (hasFrame) draw(0)
    }

    /** 1 = כמו שהגיע מהטלפון; פחות מ-1 = בהיר יותר (בלי לשרוף את הלבן ובלי להאפיר את השחור) */
    fun setGamma(g: Float) = post {
        gamma = g
        if (hasFrame) draw(0)
    }

    /** תמונה קטנה של הפריים המלא (לפני ההגדלה): אילו נקודות מוארות. לא נקרא אם עוד אין תמונה. */
    fun sample(w: Int, h: Int, result: (BooleanArray) -> Unit) = post {
        if (!hasFrame) return@post
        ensureFbo(w, h)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glViewport(0, 0, w, h)
        quad(-1f, 1f, 1f, -1f, 1f) // הפוך: glReadPixels קורא מלמטה למעלה
        val buf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
        GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        val px = ByteArray(w * h * 4)
        buf.get(px)
        result(BooleanArray(w * h) { i -> (0..2).any { (px[i * 4 + it].toInt() and 0xff) > 20 } })
    }

    fun release() {
        val done = CountDownLatch(1)
        gl.postAtFrontOfQueue {
            released = true
            try { destroy() } catch (e: Exception) { }
            done.countDown()
        }
        done.await(1, TimeUnit.SECONDS)
        thread.quitSafely()
    }

    private fun post(block: () -> Unit) {
        gl.post { if (!released) try { block() } catch (e: Exception) { AirPlayServer.onLog("gl: $e") } }
    }

    private fun onFrame() {
        texture.updateTexImage()
        texture.getTransformMatrix(matrix)
        hasFrame = true
        // הזמן שבו המפענח ביקש להציג את הפריים (שיקוף חלק). זמן שלא נראה הגיוני - מציגים מיד
        val at = texture.timestamp
        val ahead = at - System.nanoTime()
        draw(if (ahead in 1L..600_000_000L) at else 0)
    }

    private fun draw(at: Long) {
        GLES20.glViewport(0, 0, outW, outH)
        GLES20.glClearColor(0f, 0f, 0f, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
        val p = place
        quad(p[0] * 2 - 1, 1 - p[3] * 2, p[2] * 2 - 1, 1 - p[1] * 2, gamma)
        if (at > 0) EGLExt.eglPresentationTimeANDROID(display, window, at)
        EGL14.eglSwapBuffers(display, window)
    }

    private val verts = ByteBuffer.allocateDirect(16 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()

    /** מצייר את הפריים המלא בין שתי הפינות (ביחידות של OpenGL) */
    private fun quad(x0: Float, y0: Float, x1: Float, y1: Float, g: Float) {
        verts.clear()
        verts.put(floatArrayOf(x0, y0, 0f, 0f, x1, y0, 1f, 0f, x0, y1, 0f, 1f, x1, y1, 1f, 1f))
        GLES20.glUseProgram(program)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex)
        GLES20.glUniformMatrix4fv(uMatrix, 1, false, matrix, 0)
        GLES20.glUniform1f(uGamma, g)
        verts.position(0)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, verts)
        verts.position(2)
        GLES20.glEnableVertexAttribArray(aTex)
        GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 16, verts)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    private fun ensureFbo(w: Int, h: Int) {
        if (fbo != 0 && w == fboW && h == fboH) return
        val id = IntArray(1)
        if (fbo == 0) {
            GLES20.glGenFramebuffers(1, id, 0); fbo = id[0]
            GLES20.glGenTextures(1, id, 0); fboTex = id[0]
        }
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, fboTex)
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, w, h, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, fbo)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, fboTex, 0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        fboW = w; fboH = h
    }

    private fun setup() {
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        val v = IntArray(2)
        check(EGL14.eglInitialize(display, v, 0, v, 1)) { "eglInitialize" }
        val configs = arrayOfNulls<EGLConfig>(1)
        val n = IntArray(1)
        EGL14.eglChooseConfig(display, intArrayOf(
            EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT, EGL14.EGL_NONE,
        ), 0, configs, 0, 1, n, 0)
        check(n[0] > 0) { "no egl config" }
        context = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
        window = EGL14.eglCreateWindowSurface(display, configs[0], output, intArrayOf(EGL14.EGL_NONE), 0)
        check(window != EGL14.EGL_NO_SURFACE && EGL14.eglMakeCurrent(display, window, window, context)) { "egl surface" }

        program = GLES20.glCreateProgram()
        for ((type, src) in listOf(GLES20.GL_VERTEX_SHADER to VERTEX, GLES20.GL_FRAGMENT_SHADER to FRAGMENT)) {
            val s = GLES20.glCreateShader(type)
            GLES20.glShaderSource(s, src)
            GLES20.glCompileShader(s)
            GLES20.glAttachShader(program, s)
        }
        GLES20.glLinkProgram(program)
        val ok = IntArray(1)
        GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, ok, 0)
        check(ok[0] != 0) { "shader: ${GLES20.glGetProgramInfoLog(program)}" }
        aPos = GLES20.glGetAttribLocation(program, "aPos")
        aTex = GLES20.glGetAttribLocation(program, "aTex")
        uMatrix = GLES20.glGetUniformLocation(program, "uMatrix")
        uGamma = GLES20.glGetUniformLocation(program, "uGamma")

        val id = IntArray(1)
        GLES20.glGenTextures(1, id, 0)
        tex = id[0]
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex)
        for (f in listOf(GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER))
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, f, GLES20.GL_LINEAR)
        for (f in listOf(GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T))
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, f, GLES20.GL_CLAMP_TO_EDGE)
        texture = SurfaceTexture(tex)
        texture.setOnFrameAvailableListener({ post { onFrame() } }, gl)
        input = Surface(texture)
    }

    private fun destroy() {
        if (::input.isInitialized) input.release()
        if (::texture.isInitialized) texture.release()
        if (display != EGL14.EGL_NO_DISPLAY) {
            EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
            if (window != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, window)
            if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
        }
        window = EGL14.EGL_NO_SURFACE
        context = EGL14.EGL_NO_CONTEXT
        display = EGL14.EGL_NO_DISPLAY
    }

    companion object {
        /** מחזיר null אם הטלוויזיה לא מצליחה - ואז מציגים ישירות, כמו קודם */
        fun create(output: Surface, w: Int, h: Int): MirrorRenderer? {
            val r = MirrorRenderer(output, w, h)
            var error: Throwable? = null
            val done = CountDownLatch(1)
            r.gl.post {
                try { r.setup() } catch (t: Throwable) { error = t }
                done.countDown()
            }
            val finished = done.await(3, TimeUnit.SECONDS)
            if (finished && error == null) return r
            AirPlayServer.onLog("gl renderer failed: ${error ?: "timeout"}")
            r.release()
            return null
        }

        private const val VERTEX = """
            attribute vec2 aPos; attribute vec2 aTex; uniform mat4 uMatrix; varying vec2 vTex;
            void main() { gl_Position = vec4(aPos, 0.0, 1.0); vTex = (uMatrix * vec4(aTex, 0.0, 1.0)).xy; }"""
        private const val FRAGMENT = """#extension GL_OES_EGL_image_external : require
            precision mediump float; varying highp vec2 vTex; uniform samplerExternalOES sTex; uniform float uGamma;
            void main() { gl_FragColor = vec4(pow(texture2D(sTex, vTex).rgb, vec3(uGamma)), 1.0); }"""
    }
}
