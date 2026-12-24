package com.dotmoon.snapsack

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.concurrent.Semaphore
import kotlin.math.max
import kotlin.math.roundToInt

class Problem(val text: String) : Exception(text)
const val FAILED = "That didn’t work."
const val GONE = "It’s gone."

/** What is known about each screenshot: one small file on this phone, a line for each time something was learned. */
class Known(private val file: File) {
    private val seen = HashMap<String, JSONObject>()
    init {
        var lines = 0
        if (file.exists()) file.forEachLine { line -> try { val one = JSONObject(line); seen[one.getString("id")] = one.getJSONObject("seen"); lines++ } catch (_: JSONException) { /* it was cut off while writing */ } }
        if (lines > 200 && lines > seen.size * 2) tidy()
    }
    private fun line(id: String, what: JSONObject) = JSONObject().put("id", id).put("seen", what).toString() + "\n"
    private fun tidy() { val next = File(file.path + ".next"); next.writeText(seen.entries.joinToString("") { line(it.key, it.value) }); next.renameTo(file) }
    @Synchronized operator fun get(id: String): JSONObject? = seen[id]
    /** A line that was cut off must not take the next one with it. */
    @Synchronized operator fun set(id: String, what: JSONObject) { seen[id] = what; file.appendText((if (whole()) "" else "\n") + line(id, what)) }
    private fun whole() = !file.exists() || file.length() == 0L || java.io.RandomAccessFile(file, "r").use { it.seek(it.length() - 1); it.read() == '\n'.code }
    @Synchronized fun forget() { seen.clear(); file.delete() }
}

/** The screenshots on this phone. They stay where they are and are never changed, until you clear the sack. */
class Shots(private val app: Context) {
    class Shot(val id: String, val name: String, val time: Long, val wide: Int, val high: Int, val place: String, val uri: Uri)
    private val known = Known(File(app.filesDir, "seen.jsonl"))
    private val small = File(app.cacheDir, "small")
    @Volatile private var all = mapOf<String, Shot>()
    /** Making many small pictures at once would only make each of them slower. */
    private val turns = Semaphore(3)

    fun allowed(): String {
        fun may(what: String) = app.checkSelfPermission(what) == PackageManager.PERMISSION_GRANTED
        return when {
            may(if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES else @Suppress("DEPRECATION") Manifest.permission.READ_EXTERNAL_STORAGE) -> "yes"
            Build.VERSION.SDK_INT >= 34 && may(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) -> "some"
            else -> "no"
        }
    }

    /** All pictures, newest first, each with the folder that it is in. */
    private fun pictures(): List<Shot> {
        if (allowed() == "no") return listOf()
        val found = ArrayList<Shot>(); val c = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val want = arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_TAKEN, MediaStore.Images.Media.DATE_MODIFIED, MediaStore.Images.Media.WIDTH, MediaStore.Images.Media.HEIGHT, MediaStore.Images.Media.ORIENTATION, MediaStore.Images.Media.RELATIVE_PATH)
        app.contentResolver.query(c, want, null, null, "${MediaStore.Images.Media.DATE_MODIFIED} DESC")?.use { row ->
            while (row.moveToNext()) {
                val number = row.getLong(0); val changed = row.getLong(3); val taken = row.getLong(2); val turned = row.getInt(6) % 180 != 0
                val (w, h) = row.getInt(4) to row.getInt(5)
                found += Shot("$number-$changed", row.getString(1).orEmpty(), if (taken > 0) taken else changed * 1000, if (turned) h else w, if (turned) w else h, row.getString(7).orEmpty().trimEnd('/'), ContentUris.withAppendedId(c, number))
            }
        }
        return found
    }
    private fun measured(shot: Shot): Shot? {
        if (shot.wide > 0 && shot.high > 0) return shot
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        try { app.contentResolver.openInputStream(shot.uri)?.use { BitmapFactory.decodeStream(it, null, size) } } catch (_: IOException) { return null }
        return if (size.outWidth > 0 && size.outHeight > 0) Shot(shot.id, shot.name, shot.time, size.outWidth, size.outHeight, shot.place, shot.uri) else null
    }

    /** What the page wants to know: the screenshots, the folders, and whether it may look. */
    fun list(places: JSONObject, may: Boolean): JSONObject {
        val pictures = pictures(); val folders = folders(pictures.map { it.place }, places)
        val on = folders.filter { it.on }.map { it.path }.toSet(); val shots = if (may) pictures.filter { it.place in on }.mapNotNull(::measured) else listOf()
        all = shots.associateBy { it.id }
        return JSONObject().put("allowed", allowed())
            .put("folders", JSONArray(folders.map { JSONObject().put("name", it.name).put("path", it.path).put("on", it.on) }))
            .put("shots", JSONArray(shots.map { JSONObject().put("id", it.id).put("name", it.name).put("time", it.time).put("wide", it.wide).put("high", it.high).put("seen", known[it.id] ?: JSONObject.NULL) }))
    }

    private fun one(id: String) = all[id] ?: throw Problem(GONE)
    fun uri(id: String) = one(id).uri
    /** The number of a picture stays the same in the trash, so it can come back from there too. */
    fun uris(ids: List<String>): List<Uri> = ids.mapNotNull { it.substringBefore('-').toLongOrNull() }.map { ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, it) }
    /** A copy that is at most this long. See-through parts turn white. */
    private fun shrink(uri: Uri, most: Int, good: Int): ByteArray {
        val full = ImageDecoder.decodeBitmap(ImageDecoder.createSource(app.contentResolver, uri)) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val long = max(info.size.width, info.size.height); if (long > most) { val k = most.toDouble() / long; decoder.setTargetSize(max(1, (info.size.width * k).roundToInt()), max(1, (info.size.height * k).roundToInt())) }
        }
        val flat = if (!full.hasAlpha()) full else Bitmap.createBitmap(full.width, full.height, Bitmap.Config.ARGB_8888).also { val on = Canvas(it); on.drawColor(Color.WHITE); on.drawBitmap(full, 0f, 0f, null) }
        return ByteArrayOutputStream().also { flat.compress(Bitmap.CompressFormat.JPEG, good, it) }.toByteArray()
    }
    /** A picture for the page, `small/id` or `full/id`. */
    fun picture(path: String): Pair<String, ByteArray>? {
        val shot = all[path.substringAfter('/')] ?: return null
        return try {
            if (path.startsWith("full/")) app.contentResolver.openInputStream(shot.uri)?.use { (app.contentResolver.getType(shot.uri) ?: "image/png") to it.readBytes() }
            else {
                val file = File(small, "${shot.id}.jpg"); if (file.exists()) return "image/jpeg" to file.readBytes()
                turns.acquire(); val bytes = try { shrink(shot.uri, 720, 82) } finally { turns.release() }
                small.mkdirs(); val next = File(small, "${shot.id}.${Thread.currentThread().id}"); next.writeBytes(bytes); next.renameTo(file)
                "image/jpeg" to bytes
            }
        } catch (_: IOException) { null } catch (_: SecurityException) { null }
    }

    /** Lets the server look at one, once, and keeps what it said. */
    suspend fun look(id: String, ask: suspend (JSONObject) -> JSONObject): JSONObject {
        known[id]?.let { return it }
        val data = java.util.Base64.getEncoder().encodeToString(shrink(one(id).uri, 1400, 74))
        val seen = ask(JSONObject().put("do", "look").put("tongue", if (java.util.Locale.getDefault().language == "pt") "pt" else "en").put("picture", "data:image/jpeg;base64,$data"))
        if (seen.optString("about").isEmpty()) throw Problem(FAILED)
        known[id] = seen
        return seen
    }
    fun forget() { known.forget(); small.deleteRecursively() }

    class Place(val name: String, val path: String, val on: Boolean)
    companion object {
        private val SHOTS = Regex("screen_?-? ?(shot|cap)|captura|print|pantalla", RegexOption.IGNORE_CASE)
        /** Folders with screenshots are on by themselves. The fullest few of the others are off, until you want them. */
        fun folders(of: List<String>, said: JSONObject): List<Place> {
            val many = of.filter { it.isNotEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.map { it.key }
            val (shots, rest) = many.partition { SHOTS.containsMatchIn(it) }
            val more = rest.filter { said.optBoolean(it) }; val others = rest.filter { it !in more }.take(max(0, 4 - more.size))
            return (shots + more + others).map { Place(it.substringAfterLast('/'), it, if (said.has(it)) said.optBoolean(it) else it in shots) }
        }
    }
}
