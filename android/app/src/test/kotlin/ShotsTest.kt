import com.dotmoon.snapsack.*
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File
import kotlin.io.path.createTempDirectory

class ShotsTest {
    private fun about(what: String) = JSONObject().put("about", what)
    @Test fun remembersAndForgets() {
        val file = File(createTempDirectory().toFile(), "seen.jsonl"); val one = Known(file)
        assertNull(one["1-2"]); one["1-2"] = about("A chat, é 😀\nand more"); one["3-4"] = about("A map")
        // Cut off in the middle of a line, as when the battery dies. The next one is still safe.
        file.appendText("{\"id\":\"5-6\",\"se"); val again = Known(file)
        assertEquals("A chat, é 😀\nand more", again["1-2"]?.getString("about")); assertNull(again["5-6"])
        again["7-8"] = about("A ticket"); assertEquals("A ticket", Known(file)["7-8"]?.getString("about")); assertEquals("A map", Known(file)["3-4"]?.getString("about"))
        again.forget(); assertNull(again["1-2"]); assertNull(Known(file)["1-2"])
    }
    @Test fun staysSmall() {
        val file = File(createTempDirectory().toFile(), "seen.jsonl"); Known(file).also { k -> repeat(500) { k["same"] = about("$it") } }
        assertEquals("499", Known(file)["same"]?.getString("about")); assertEquals(1, file.readLines().size)
    }
    @Test fun folders() {
        val of = List(9) { "DCIM/Camera" } + List(3) { "Pictures/Screenshots" } + List(5) { "Pictures/WhatsApp Images" } + listOf("DCIM/Screen captures", "Download", "Pictures/a", "Pictures/b", "Pictures/c", "")
        fun on(said: String) = Shots.folders(of, JSONObject(said)).filter { it.on }.map { it.name }
        assertEquals(listOf("Screenshots", "Screen captures"), on("{}"))
        assertEquals(listOf("Screenshots", "Screen captures", "Camera", "c"), on("""{"DCIM/Camera":true,"Pictures/c":true}"""))
        assertEquals(listOf("Screen captures"), on("""{"Pictures/Screenshots":false}"""))
        assertEquals(6, Shots.folders(of, JSONObject()).size)
        for (name in listOf("Pictures/Capturas de tela", "DCIM/Screenshots", "Pictures/ScreenRecorder/Screen_shot", "Prints")) assertTrue(name, Shots.folders(listOf(name), JSONObject()).single().on)
    }
    @Test fun signIn() {
        assertEquals("a b", Net.readCallback("GET /callback?code=a%20b HTTP/1.1")?.getOrNull()); assertTrue(Net.readCallback("GET /callback?error=x HTTP/1.1")!!.isFailure); assertNull(Net.readCallback("GET /favicon.ico HTTP/1.1"))
        assertTrue(Net.newer("0.10.0", "0.9.9")); assertFalse(Net.newer("0.1.0", "0.1.0")); assertFalse(Net.newer("x", "0.1.0"))
    }
}
