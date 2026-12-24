package com.dotmoon.snapsack

import android.app.Application
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.database.ContentObserver
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import kotlinx.coroutines.*
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.Base64
import java.util.Locale

class SnapsackApp : Application() { override fun onCreate() { super.onCreate(); Snapsack.begin(this) } }

/** What the page can ask for, the same commands as on a computer. */
object Snapsack {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    lateinit var app: Application private set
    val shots by lazy { Shots(app) }
    private val settingsFile by lazy { File(app.filesDir, "settings.json") }
    private val settings by lazy { try { JSONObject(settingsFile.readText()) } catch (_: IOException) { JSONObject() } catch (_: JSONException) { JSONObject() } }
    private lateinit var net: Net
    private var front: MainActivity? = null
    private var allowed = ""
    private var soon: Job? = null
    private val portuguese get() = Locale.getDefault().language == "pt"

    fun begin(app: Application) {
        this.app = app
        net = Net(BuildConfig.SERVER, "sb_publishable_Y5QWrq6JsFb824tDzddhzQ_rqTtEWPU", File(app.filesDir, "account"), ::browse, ::landing)
        // A new screenshot falls in by itself. Android says it a few times for each one.
        app.contentResolver.registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(self: Boolean) { soon?.cancel(); soon = scope.launch { delay(700); front?.tell("changed") } }
        })
    }
    private fun set(name: String, value: Any) = synchronized(settings) { settings.put(name, value); val next = File(settingsFile.path + ".next"); next.writeText(settings.toString()); next.renameTo(settingsFile) }
    private fun list() = synchronized(settings) { settings.optJSONObject("places") ?: JSONObject() }.let { shots.list(it, settings.optBoolean("may")) }

    fun seen(window: MainActivity) {
        front = window; scope.launch { checked() }
        // You may have changed your mind in Android's settings.
        val now = shots.allowed(); if (allowed.isNotEmpty() && now != allowed) window.tell("allowed", now); allowed = now
    }
    fun closed(window: MainActivity) { if (front === window) front = null }
    /** Whether the sign-in from last time still counts. Without internet it does. */
    private suspend fun checked() { if (net.saved() == null) return; try { if (net.restore() == null) front?.tell("account") } catch (_: Problem) {} }

    suspend fun invoke(window: MainActivity, name: String, a: JSONObject): Any? = withContext(Dispatchers.IO) {
        when (name) {
            "start" -> list().put("settings", settings).put("portuguese", portuguese).put("version", BuildConfig.VERSION_NAME).put("account", net.saved()?.name ?: JSONObject.NULL)
            "shots" -> list()
            "set" -> set(a.getString("name"), a.get("value"))
            "place" -> { val all = synchronized(settings) { JSONObject((settings.optJSONObject("places") ?: JSONObject()).toString()) }; set("places", all.put(a.getString("path"), a.getBoolean("on"))) }
            "allow" -> withContext(Dispatchers.Main) { window.allow() }.also { allowed = it }
            "look" -> shots.look(a.getString("id"), net::ask)
            "ask" -> a.getJSONObject("wish").let { if (it.optString("do") in setOf("plan", "pick")) net.ask(it) else throw Problem(FAILED) }
            "forget" -> shots.forget()
            "clear", "unclear" -> { val ids = a.getJSONArray("ids").let { all -> List(all.length()) { all.getString(it) } }; val uris = shots.uris(ids); if (uris.isEmpty()) throw Problem(GONE); withContext(Dispatchers.Main) { window.trash(uris, name == "clear") } }
            "share" -> withContext(Dispatchers.Main) {
                val uri = shots.uri(a.getString("id"))
                val send = Intent(Intent.ACTION_SEND).setType(app.contentResolver.getType(uri) ?: "image/*").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri(null, uri) }
                try { window.startActivity(Intent.createChooser(send, null)) } catch (_: ActivityNotFoundException) { throw Problem(FAILED) }
            }
            "words" -> withContext(Dispatchers.Main) { app.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Snapsack", a.getString("text"))) }
            "sign_in" -> net.signIn(a.getString("provider")).name
            "sign_in_stop" -> net.stop()
            "sign_out" -> { withContext(Dispatchers.Main) { window.tell("account") }; net.signOut() }
            "newest" -> net.newest()
            // Android puts it in place itself, after asking you.
            "renew" -> browse("${Net.RELEASES}/Snapsack.apk")
            "browse" -> a.getString("link").let { if (it.startsWith("https://dotmoon.vercel.app/")) browse(it) else throw Problem(FAILED) }
            "bars" -> withContext(Dispatchers.Main) { window.bars(a.getBoolean("light")) }
            "buzz" -> app.getSystemService(Vibrator::class.java).vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK))
            "leave" -> withContext(Dispatchers.Main) { window.moveTaskToBack(true) }
            else -> throw Problem("unknown command $name")
        }
    }

    private fun browse(link: String) = try { app.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: ActivityNotFoundException) { throw Problem("This phone has no browser.") }
    /** What the browser shows after signing in. It takes you back by itself. */
    private fun landing(worked: Boolean): ByteArray {
        fun bytes(name: String) = app.assets.open(name).use { it.readBytes() }
        val (title, text) = when {
            portuguese && worked -> "Pronto, entrou." to "Voltando para o Snapsack."
            portuguese -> "Não deu certo." to "Volte para o Snapsack e tente de novo."
            worked -> "You’re in." to "Taking you back to Snapsack."
            else -> "That didn’t work." to "Go back to Snapsack and try again."
        }
        return String(bytes("landing.html"))
            .replace("{{font}}", Base64.getEncoder().encodeToString(bytes("hanken-latin.woff2"))).replace("{{ink}}", if (worked) "#fe885a" else "#a8988c")
            .replace("{{state}}", if (worked) "in" else "out").replace("{{lang}}", if (portuguese) "pt-BR" else "en").replace("{{title}}", title).replace("{{text}}", text)
            .replace("</html>", "<a href=\"snapsack://back\" style=\"position:fixed;inset:0\" aria-label=\"Snapsack\"></a><script>setTimeout(() => { location.href = 'snapsack://back'; }, 1800)</script></html>").toByteArray()
    }
}
