package com.dotmoon.snapsack

import android.annotation.SuppressLint
import android.webkit.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.IOException

/** The page the computer shows too, with a phone's layout. It only loads our own files, and your screenshots. */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class Page(private val window: MainActivity, facts: JSONObject) : WebView(window) {
    private val facts = facts.toString()

    inner class Native {
        /** What the page has to know before it draws anything. */
        @JavascriptInterface fun facts() = this@Page.facts
        @JavascriptInterface fun call(id: Int, name: String, args: String) {
            Snapsack.scope.launch {
                val (worked, value) = try { true to Snapsack.invoke(window, name, JSONObject(args)) }
                catch (e: Problem) { false to e.text }
                catch (e: CancellationException) { throw e }
                catch (_: JSONException) { false to FAILED }
                catch (_: IOException) { false to FAILED }
                catch (_: SecurityException) { false to "I’m not allowed to do that here." }
                val result = when (value) { null, is Unit -> "null"; is JSONObject, is JSONArray, is Number, is Boolean -> value.toString(); else -> JSONObject.quote(value.toString()) }
                evaluateJavascript("phoneReply($id,$worked,$result)", null)
            }
        }
    }

    init {
        setBackgroundColor(MainActivity.PEACH)
        overScrollMode = OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false
        settings.apply { javaScriptEnabled = true; allowFileAccess = false; allowContentAccess = false; textZoom = 100; useWideViewPort = true; cacheMode = WebSettings.LOAD_DEFAULT }
        setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        addJavascriptInterface(Native(), "Native")
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val path = request.url.path.orEmpty().trimStart('/'); val host = request.url.host.orEmpty()
                return if (host != HOME) nothing() else if (path.startsWith("small/") || path.startsWith("full/")) shot(path) else file(path)
            }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { window.again(); return true }
        }
        loadUrl("https://$HOME/index.html")
    }

    fun tell(event: String, value: Any? = null) = evaluateJavascript("window.phoneEvent?.('$event',${if (value is String) JSONObject.quote(value) else value ?: "null"})", null)

    private fun nothing() = WebResourceResponse("text/plain", null, 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    private fun shot(path: String): WebResourceResponse { val (kind, bytes) = Snapsack.shots.picture(path) ?: return nothing(); return WebResourceResponse(kind, null, 200, "OK", mapOf("Cache-Control" to "max-age=31536000, immutable"), ByteArrayInputStream(bytes)) }
    private fun file(name: String): WebResourceResponse {
        val kind = KINDS[name.substringAfterLast('.')] ?: return nothing()
        val stream = try { context.assets.open(name) } catch (_: IOException) { return nothing() }
        val body = if (!name.endsWith(".html")) stream else ByteArrayInputStream(String(stream.use { it.readBytes() })
            .replace(Regex("<meta name=\"viewport\"[^>]*>"), "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no\"><script src=\"phone.js\"></script>").toByteArray())
        return WebResourceResponse(kind, if (kind.startsWith("text")) "utf-8" else null, 200, "OK", mapOf("Content-Security-Policy" to RULES, "Cache-Control" to "no-store"), body)
    }

    private companion object {
        /** A made-up address that can never exist on the internet. Requests to it are answered from inside the app. */
        const val HOME = "snapsack.invalid"
        const val RULES = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"
        val KINDS = mapOf("html" to "text/html", "js" to "text/javascript", "txt" to "text/plain", "css" to "text/css", "woff2" to "font/woff2", "jpg" to "image/jpeg")
    }
}
