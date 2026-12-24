package com.dotmoon.snapsack

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
import android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
import android.view.WindowManager
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import kotlinx.coroutines.CompletableDeferred
import org.json.JSONObject

/** Snapsack's window: one page, from edge to edge. */
class MainActivity : Activity() {
    private var page: Page? = null
    private var asking: CompletableDeferred<Unit>? = null

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.setDecorFitsSystemWindows(false)
        window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS }
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { tell("back") }
        again()
    }
    fun again() {
        page?.destroy()
        val metrics = windowManager.currentWindowMetrics; val point = resources.displayMetrics.density
        val insets = metrics.windowInsets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
        // Behind the keyboard, while it moves, is more of the sack.
        val room = FrameLayout(this).apply { setBackgroundColor(SACK) }
        page = Page(this, JSONObject().put("top", insets.top / point).put("low", insets.bottom / point).put("high", metrics.bounds.height() / point)).also { room.addView(it, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) }
        // With the keyboard open the page ends where the keyboard begins.
        room.setOnApplyWindowInsetsListener { _, now ->
            val keyboard = now.getInsets(WindowInsets.Type.ime()).bottom; val page = page
            if (page != null) { val at = page.layoutParams as FrameLayout.LayoutParams; if (at.bottomMargin != keyboard) { at.bottomMargin = keyboard; page.layoutParams = at; page.tell("typing", keyboard > 0) } }
            WindowInsets.CONSUMED
        }
        setContentView(room)
        bars(false)
    }
    @android.annotation.SuppressLint("GestureBackNavigation") @Deprecated("Android 12 and older still ask it this way") override fun onBackPressed() = tell("back")
    override fun onResume() { super.onResume(); page?.onResume(); Snapsack.seen(this) }
    override fun onPause() { tell("rest"); page?.onPause(); super.onPause() }
    override fun onDestroy() { page?.destroy(); page = null; asking?.complete(Unit); trashing?.complete(false); Snapsack.closed(this); super.onDestroy() }
    fun tell(event: String, value: Any? = null) { page?.tell(event, value) }
    /** The clock and the battery are white on a dark sky. The bottom is always the dark sack. */
    fun bars(light: Boolean) { window.insetsController?.setSystemBarsAppearance(if (light) 0 else APPEARANCE_LIGHT_STATUS_BARS, APPEARANCE_LIGHT_STATUS_BARS or APPEARANCE_LIGHT_NAVIGATION_BARS) }

    // ---- may it look at your screenshots?
    suspend fun allow(): String {
        val was = Snapsack.shots.allowed(); if (was == "yes") return was
        val want = when {
            Build.VERSION.SDK_INT >= 34 -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
            Build.VERSION.SDK_INT >= 33 -> arrayOf(Manifest.permission.READ_MEDIA_IMAGES)
            else -> @Suppress("DEPRECATION") arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        val before = shouldShowRequestPermissionRationale(want[0]); val from = System.currentTimeMillis()
        asking?.complete(Unit); val answer = CompletableDeferred<Unit>().also { asking = it }
        requestPermissions(want, 1); answer.await()
        val now = Snapsack.shots.allowed()
        // Android doesn't ask a third time. Then it answers by itself, at once, and only its settings help.
        if (now == "no" && !before && System.currentTimeMillis() - from < 400) startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
        return now
    }
    override fun onRequestPermissionsResult(request: Int, names: Array<out String>, answers: IntArray) { super.onRequestPermissionsResult(request, names, answers); asking?.complete(Unit) }

    // ---- Android asks before it moves pictures to its trash, and before it takes them back.
    private var trashing: CompletableDeferred<Boolean>? = null
    suspend fun trash(pictures: List<Uri>, gone: Boolean): Boolean {
        // It takes at most this many at once.
        for ((i, some) in pictures.chunked(2000).withIndex()) {
            trashing?.complete(false); val answer = CompletableDeferred<Boolean>().also { trashing = it }
            startIntentSenderForResult(MediaStore.createTrashRequest(contentResolver, some, gone).intentSender, TRASH, null, 0, 0, 0)
            if (!answer.await()) return i > 0
        }
        return true
    }
    @Deprecated("The plain window still gets its answers this way") override fun onActivityResult(request: Int, result: Int, data: Intent?) { if (request == TRASH) trashing?.complete(result == RESULT_OK) }

    companion object { const val TRASH = 2; val PEACH = 0xFFFDD8C0.toInt(); val SACK = 0xFF291D13.toInt() }
}
