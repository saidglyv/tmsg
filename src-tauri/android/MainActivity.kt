package com.saidglyv.tmsg

import android.app.*
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.*
import android.net.Uri
import android.provider.CalendarContract.Instances
import android.os.*
import android.webkit.WebView
import android.widget.RemoteViews
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.View
import androidx.core.app.NotificationCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
private val Context.state get() = getSharedPreferences("tmsg-mobile", Context.MODE_PRIVATE)
private fun Context.snapshot() = JSONObject(state.getString("snapshot", "{}") ?: "{}")
private fun Context.token():String = state.getString("token",null) ?: UUID.randomUUID().toString().also {
    state.edit().putString("token",it).apply()
}

private fun Context.openApp(action:String, id:String="", owner:String=""):PendingIntent {
    val i = Intent(this, MainActivity::class.java).apply {
        data = Uri.Builder().scheme("tmsg-internal").authority(action).appendPath(owner).appendPath(id).build()
        flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        putExtra("auth",token())
        putExtra("command",JSONObject().put("action",action).put("id",id).put("owner",owner).toString())
    }
    return PendingIntent.getActivity(this, (owner+action+id).hashCode(),i,FLAGS)
}

internal class BackExit {
    enum class Action { HANDLED, PROMPT, LEAVE }
    private var lastPrompt: Long? = null

    fun next(handled: Boolean, confirm: Boolean, now: Long): Action {
        val prompted = lastPrompt
        lastPrompt = null
        if (handled) return Action.HANDLED
        if (!confirm || (prompted != null && now - prompted in 0L..2200L)) return Action.LEAVE
        lastPrompt = now
        return Action.PROMPT
    }
}

class MainActivity : TauriActivity() {
    private var surface:WebView? = null
    // The device's own credential verifier handles pattern, PIN and password.
    private val credential get()=getSystemService(KeyguardManager::class.java)
    private fun lockEnabled()=state.getBoolean("deviceLock",false) && credential.isDeviceSecure
    private var covered=false
    private var authenticating=false
    private var requestedLock:Boolean?=null
    private fun cover(hide:Boolean) {
        covered=hide
        findViewById<android.view.View>(android.R.id.content)?.visibility =
            if(hide) android.view.View.INVISIBLE else android.view.View.VISIBLE
    }
    private fun applyProtection(){
        val flag=android.view.WindowManager.LayoutParams.FLAG_SECURE
        if(lockEnabled())window.addFlags(flag) else window.clearFlags(flag)
    }
    private val authenticate=registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ){ result ->
        authenticating=false
        if(result.resultCode==RESULT_OK){
            requestedLock?.let {
                state.edit().putBoolean("deviceLock",it).apply()
                applyProtection()
                for(provider in providers())provider.refresh(this)
            }
            cover(false)
        }else if(covered)finish()
        requestedLock=null
        surface?.evaluateJavascript("window.dispatchEvent(new Event('focus'))",null)
    }
    @Suppress("DEPRECATION")
    private fun confirmUnlock(change:Boolean?=null) {
        if(authenticating||!credential.isDeviceSecure)return
        val prompt=credential.createConfirmDeviceCredentialIntent("tmsg",null)
        if(prompt==null){if(covered)finish();return}
        requestedLock=change
        authenticating=true
        try {authenticate.launch(prompt)}catch(e:ActivityNotFoundException){
            authenticating=false
            requestedLock=null
            if(covered)finish()
        }
    }
    private val motion get()=getSystemService(android.hardware.SensorManager::class.java)
    private val accelerometer get()=motion.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER)
    private var flipEnabled=false
    private var faceUp=false
    private var faceDownAt=0L
    private val rotation=object:android.hardware.SensorEventListener{
        override fun onAccuracyChanged(sensor:android.hardware.Sensor?,accuracy:Int){}
        override fun onSensorChanged(e:android.hardware.SensorEvent){
            val z=e.values[2]
            if(z>7f)faceUp=true
            if(!faceUp||z> -8f){faceDownAt=0L;return}
            if(faceDownAt==0L)faceDownAt=e.timestamp
            if(e.timestamp-faceDownAt>600000000L){
                faceUp=false
                surface?.evaluateJavascript("window.dispatchEvent(new Event('tmsg-flip'))",null)
            }
        }
    }
    private fun flip(enable:Boolean){
        motion.unregisterListener(rotation)
        faceUp=false
        faceDownAt=0
        if(enable && !covered)accelerometer?.let{motion.registerListener(rotation,it,android.hardware.SensorManager.SENSOR_DELAY_NORMAL)}
    }
    override fun onStop(){
        flip(false)
        if(!authenticating&&lockEnabled())cover(true)
        super.onStop()
    }
    override fun onResume(){
        super.onResume()
        flip(flipEnabled)
        if(covered&&!isFinishing){
            if(lockEnabled())confirmUnlock() else cover(false)
        }
    }
    private var exportData: ByteArray? = null
    private val saveDocument = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val payload = exportData
        exportData = null
        val uri = result.data?.data
        if (result.resultCode == RESULT_OK && uri != null && payload != null) {
            Thread {
                val ok = runCatching {
                    requireNotNull(contentResolver.openOutputStream(uri)).use { it.write(payload) }
                }.isSuccess
                if (!ok) runOnUiThread {
                    Toast.makeText(this, R.string.export_error, Toast.LENGTH_LONG).show()
                }
            }.start()
        }
    }

    private fun export(json:JSONObject) {
        if (exportData != null) return
        val filename = json.getString("filename").substringAfterLast('/').substringAfterLast('\\').take(220)
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = json.getString("mime").substringBefore(";")
            putExtra(Intent.EXTRA_TITLE, filename)
        }
        exportData = if (json.has("base64")) android.util.Base64.decode(json.getString("base64"),android.util.Base64.DEFAULT)
            else json.getString("text").toByteArray()
        try {
            saveDocument.launch(intent)
        } catch (e: ActivityNotFoundException) {
            exportData = null
            Toast.makeText(this, R.string.export_error, Toast.LENGTH_LONG).show()
        }
    }
    private var calendarReply: ((Boolean)->Unit)? = null
    private val readEvents = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission()
    ) { granted -> calendarReply?.invoke(granted); calendarReply=null }

    private fun calendarRequest(req:JSONObject, send:(String)->Unit) {
        val permission = android.Manifest.permission.READ_CALENDAR
        val response=JSONObject().put("action","deviceEvents").put("owner",req.getString("owner")).put("id",req.getString("id"))
        val load: (Boolean)->Unit = { allowed ->
            if (!allowed) send(response.put("error",true).toString())
            else Thread {
                runCatching {
                    val now=System.currentTimeMillis()
                    val url=Instances.CONTENT_URI.buildUpon()
                    ContentUris.appendId(url,now-86400000L)
                    ContentUris.appendId(url,now+31*86400000L)
                    val rows=JSONArray()
                    val fields=arrayOf(Instances.EVENT_ID,Instances.TITLE,Instances.BEGIN,Instances.ALL_DAY)
                    requireNotNull(contentResolver.query(url.build(),fields,
                        Instances.VISIBLE+"=1 AND "+Instances.STATUS+"!="+Instances.STATUS_CANCELED,
                        null,Instances.BEGIN+" ASC")).use { cursor ->
                        while (cursor.moveToNext() && rows.length()<2500) {
                            rows.put(JSONObject().put("key",cursor.getLong(0).toString())
                                .put("title",cursor.getString(1).orEmpty().take(256))
                                .put("at",cursor.getLong(2)).put("allDay",cursor.getInt(3)==1))
                        }
                    }
                    response.put("events",rows)
                }.onFailure {response.put("error",true)}
                runOnUiThread { runCatching { send(response.toString()) } }
            }.start()
        }
        if(checkSelfPermission(permission)==android.content.pm.PackageManager.PERMISSION_GRANTED)load(true)
        else if(req.optBoolean("request") && calendarReply==null){
            calendarReply=load
            readEvents.launch(permission)
        }else load(false)
    }

    private var voiceReply: ((String)->Unit)? = null
    private fun voiceIntent() = Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS,1)
    }
    private val dictate = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val text = if (result.resultCode == RESULT_OK)
            result.data?.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            else null
        voiceReply?.invoke(text.orEmpty())
        voiceReply = null
    }
    private val backExit = BackExit()
    private var pending:String? = null
    private fun appearance(id:String?):String {
        val options = listOf("Default","Mint","Dusk")
        val names = options.associateWith { ComponentName(this, packageName+".Launcher"+it) }
        val pm = packageManager
        val enabled = android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        val disabled = android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        val keep = android.content.pm.PackageManager.DONT_KILL_APP
        if (id != null && options.contains(id)) {
            // Enable the new target before turning off the previous launcher.
            pm.setComponentEnabledSetting(names.getValue(id), enabled, keep)
            for ((name,component) in names) if (name != id) pm.setComponentEnabledSetting(component,disabled,keep)
        }
        val active = options.firstOrNull { pm.getComponentEnabledSetting(names.getValue(it)) == enabled } ?: "Default"
        val result = JSONObject().put("action","appearance").put("icon",active)
        result.put("canFlip",accelerometer!=null)
        result.put("secure",credential.isDeviceSecure).put("locked",lockEnabled())
        result.put("speech",voiceIntent().resolveActivity(pm) != null)
        if(Build.VERSION.SDK_INT>=26) result.put("pinnable",AppWidgetManager.getInstance(this).isRequestPinAppWidgetSupported)
        if(Build.VERSION.SDK_INT>=31) {
            val color = getColor(android.R.color.system_accent1_500)
            result.put("accent",String.format("#%06X",0xffffff and color))
        }
        return result.toString()
    }

    private fun take(i:Intent?) {
        if (i?.action == Intent.ACTION_PROCESS_TEXT || i?.action == packageName+".ADD") {
            val value = if(i.action == Intent.ACTION_PROCESS_TEXT) i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.take(4096)?.toString() else ""
            pending = JSONObject().put("action","add").put("text",value).toString()
            i.action = null
            surface?.evaluateJavascript("window.dispatchEvent(new Event('tmsg-intent'))",null)
            return
        }
        if(i?.getStringExtra("auth") != token()) return
        pending = i?.getStringExtra("command")
        i?.removeExtra("command")
        surface?.evaluateJavascript("window.dispatchEvent(new Event('tmsg-intent'))",null)
    }
    private fun paintWindow(mode: String) {
        val light = mode == "light"
        val color = when(mode) {
            "amoled" -> Color.BLACK
            "light" -> Color.rgb(248,249,251)
            else -> Color.rgb(15,17,21)
        }
        window.setBackgroundDrawable(ColorDrawable(color))
        surface?.setBackgroundColor(color)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if(Build.VERSION.SDK_INT >= 29) {
            window.isNavigationBarContrastEnforced = false
            window.isStatusBarContrastEnforced = false
        }
        paintWindow(state.getString("surface","dark") ?: "dark")
        // Keep resolution and let Android downshift when idle.
        val screen = windowManager.defaultDisplay
        val current = screen.mode
        val peak = screen.supportedModes.filter {
            it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight
        }.maxByOrNull { it.refreshRate }
        if (peak != null) window.attributes = window.attributes.apply {
            preferredRefreshRate = peak.refreshRate
        }
        applyProtection()
        if(lockEnabled())cover(true)
        take(intent)
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        take(intent)
    }
    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        surface = webView
        webView.isVerticalScrollBarEnabled = false
        webView.isHorizontalScrollBarEnabled = false
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        // Reserve only a small left-edge band for dragging the drawer or the page.
        // System gestures remain available above, below and on the right.
        if (Build.VERSION.SDK_INT >= 29) {
            webView.addOnLayoutChangeListener { view, _, _, _, _, _, _, _, _ ->
                val density = view.resources.displayMetrics.density
                val middle = view.height / 2
                val radius = (92 * density).toInt()
                view.systemGestureExclusionRects = listOf(android.graphics.Rect(
                    0, maxOf(0, middle-radius), (26*density).toInt(), minOf(view.height,middle+radius)
                ))
            }
        }
        paintWindow(state.getString("surface","dark") ?: "dark")
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val density = resources.displayMetrics.density
            val values = listOf(safe.top, safe.bottom, ime).map { it / density }
            webView.evaluateJavascript("window.tmsgInsets=$values;window.dispatchEvent(new Event('tmsg-insets'))", null)
            ViewCompat.onApplyWindowInsets(view, insets)
        }
        ViewCompat.requestApplyInsets(webView)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        val origins = mutableSetOf("http://tauri.localhost","https://tauri.localhost")
        if (BuildConfig.DEBUG) origins.add("http://localhost:1420")
        WebViewCompat.addWebMessageListener(webView,"TmsgCalendar",origins) { _, message, _, main, reply ->
            if (!main) return@addWebMessageListener
            val req = runCatching { JSONObject(message.data ?: "{}") }.getOrNull() ?: return@addWebMessageListener
            val trusted = setOf("calendar.google.com","outlook.live.com","outlook.office365.com",
                "www.officeholidays.com","calendars.icloud.com")
            val target = runCatching { java.net.URI(req.getString("url")) }.getOrNull() ?: return@addWebMessageListener
            if (target.scheme != "https" || target.rawAuthority !in trusted) return@addWebMessageListener
            Thread {
                val response = JSONObject().put("id",req.optString("id"))
                runCatching {
                    val conn = target.toURL().openConnection() as javax.net.ssl.HttpsURLConnection
                    try {
                        conn.connectTimeout = 8000
                        conn.readTimeout = 12000
                        conn.instanceFollowRedirects = false
                        require(conn.responseCode == 200)
                        val bytes = java.io.ByteArrayOutputStream()
                        conn.inputStream.use { stream ->
                            val chunk = ByteArray(8192)
                            while(true){
                                val count = stream.read(chunk)
                                if(count < 0) break
                                require(bytes.size()+count <= 2097152)
                                bytes.write(chunk,0,count)
                            }
                        }
                        response.put("text",bytes.toString("UTF-8"))
                    } finally { conn.disconnect() }
                }
                webView.post { runCatching { reply.postMessage(response.toString()) } }
            }.start()
        }
        WebViewCompat.addWebMessageListener(webView,"TmsgNative",origins) { _, message, _, main, reply ->
            if (main) runCatching {
                val json = JSONObject(message.data ?: "{}")
                when(json.optString("op")){
                    "surface" -> {
                        val mode = json.getString("mode")
                        paintWindow(mode)
                        if(state.getString("surface",null) != mode) state.edit().putString("surface",mode).apply()
                    }
                    "flip" -> {flipEnabled=json.optBoolean("enabled");flip(flipEnabled)}
                    "deviceLock" -> confirmUnlock(json.getBoolean("enabled"))
                    "deviceEvents" -> calendarRequest(json){ reply.postMessage(it) }
                    "share" -> {
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT,json.getString("text").take(65536))
                        }
                        startActivity(Intent.createChooser(send,null))
                    }
                    "voice" -> if(voiceReply == null) {
                        val id = json.getString("id")
                        voiceReply = { text ->
                            runCatching { reply.postMessage(JSONObject().put("action","voice").put("id",id).put("text",text).toString()) }
                        }
                        try { dictate.launch(voiceIntent()) }
                        catch(e:ActivityNotFoundException) {
                            voiceReply?.invoke("")
                            voiceReply=null
                            reply.postMessage(appearance(null))
                        }
                    }
                    "pinWidget" -> {
                        val widget = providers().find { it.action==json.optString("id") }
                        if(widget!=null && Build.VERSION.SDK_INT>=26){
                            AppWidgetManager.getInstance(this).requestPinAppWidget(ComponentName(this,widget.javaClass),null,null)
                        }
                    }
                    "icon" -> reply.postMessage(appearance(json.optString("id")))
                    "appearance" -> reply.postMessage(appearance(null))
                    "sync" -> save(this, json)
                    "read" -> pending?.let { reply.postMessage(it); pending=null }
                    "vibrate" -> webView.performHapticFeedback(
                        if (json.optBoolean("tick") && Build.VERSION.SDK_INT >= 27)
                            android.view.HapticFeedbackConstants.CLOCK_TICK
                        else android.view.HapticFeedbackConstants.KEYBOARD_TAP
                    )
                    "export" -> export(json)
                    else -> Unit
                }
            }.onFailure { android.util.Log.e("tmsg","Mobile command failed",it) }
        }
        onBackPressedDispatcher.addCallback(this, object:OnBackPressedCallback(true) {
            override fun handleOnBackPressed(){
                webView.evaluateJavascript("""(function(){
                    return !window.dispatchEvent(new Event('tmsg-back',{cancelable:true}));
                })()"""){ handled ->
                    if (isFinishing || isDestroyed) return@evaluateJavascript
                    val warning = state.getString("back", "").orEmpty()
                    when (backExit.next(handled == "true", warning.isNotBlank(), SystemClock.elapsedRealtime())) {
                        BackExit.Action.HANDLED -> Unit
                        BackExit.Action.PROMPT -> Toast.makeText(this@MainActivity, warning, Toast.LENGTH_SHORT).show()
                        BackExit.Action.LEAVE -> if (!moveTaskToBack(true)) finish()
                    }
                }
            }
        })
    }
}

private fun save(c:Context, incoming:JSONObject) {
    val prior=c.snapshot()
    val same=prior.optString("owner")==incoming.optString("owner")
    val old=prior.optJSONArray("alerts") ?: JSONArray()
    val alerts=incoming.optJSONArray("alerts") ?: JSONArray()
    val active=incoming.optJSONArray("ids") ?: JSONArray()
    val ids=(0 until active.length()).map{active.getString(it)}.toSet()
    val manager=c.getSystemService(NotificationManager::class.java)
    val hideText = incoming.optBoolean("privacy")
    if(!same || !incoming.optBoolean("enabled") || (hideText && !prior.optBoolean("privacy")))manager.cancelAll()
    val previous=prior.optJSONArray("ids") ?: JSONArray()
    for(i in 0 until previous.length()){
        val id=previous.getString(i)
        if(!ids.contains(id))manager.cancel(id,12)
    }
    if(same && incoming.optBoolean("enabled"))for(i in 0 until old.length()){
        val row=old.getJSONObject(i)
        if(row.optBoolean("snoozed") && ids.contains(row.getString("id"))){
            if(hideText) row.put("title",incoming.optString("redacted","tmsg"))
            alerts.put(row)
        }
    }
    val delayed=mutableMapOf<String,Long>()
    for(i in 0 until alerts.length()) {
        val row=alerts.getJSONObject(i)
        if(row.optBoolean("snoozed")) delayed[row.getString("id")]=row.getLong("at")
    }
    val effective=JSONArray()
    for(i in 0 until alerts.length()){
        val row=alerts.getJSONObject(i)
        if(row.optBoolean("snoozed") || row.getLong("at") > (delayed[row.getString("id")] ?: 0L))effective.put(row)
    }
    incoming.put("alerts",effective)
    c.state.edit().putString("snapshot",incoming.toString()).putString("back",incoming.optString("back")).apply()
    if(incoming.optBoolean("sticky")) notify(c,incoming,null) else manager.cancel(99)
    schedule(c,incoming)
    for(provider in providers())provider.refresh(c)
}

private fun schedule(c:Context,data:JSONObject) {
    val alarms=c.getSystemService(AlarmManager::class.java)
    val pi=PendingIntent.getBroadcast(c,1,Intent(c,ReminderReceiver::class.java).setAction("fire"),FLAGS)
    alarms.cancel(pi)
    val alerts=data.optJSONArray("alerts") ?: return
    val next=(0 until alerts.length()).minOfOrNull{alerts.getJSONObject(it).getLong("at")} ?: return
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pi)
}

private fun notify(c:Context,data:JSONObject,row:JSONObject?){
    val manager=c.getSystemService(NotificationManager::class.java)
    if(!manager.areNotificationsEnabled() || !data.optBoolean("enabled"))return
    val tone=(row?.optInt("tone",data.optInt("alarm",1)) ?: 0).coerceIn(0,4)
    val buzz=row!=null && data.optBoolean("alarmBuzz")
    val popup=data.optBoolean("popup",true)
    val channel=if(row==null)"quick-count" else "reminders-$tone-$buzz-$popup"
    val sound=if(tone==0||row==null)null else Uri.parse("android.resource://"+c.packageName+"/raw/signal"+tone)
    if(Build.VERSION.SDK_INT>=26){
        val ch=NotificationChannel(channel,if(row==null)data.optString("quick") else data.optString("reminders")+" "+tone,
            if(row==null)NotificationManager.IMPORTANCE_LOW else if(popup) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT)
        ch.setShowBadge(row==null)
        ch.enableVibration(buzz)
        ch.setSound(sound,android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build())
        manager.createNotificationChannel(ch)
    }
    val builder=NotificationCompat.Builder(c,channel).setSmallIcon(R.drawable.ic_status)
        .setContentTitle("tmsg").setVibrate(if(buzz) longArrayOf(0,160,80,120) else null).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setSound(sound)
    if(row==null){
        manager.notify(99,builder.setNumber(data.optInt("badge")).setOngoing(true).setOnlyAlertOnce(true).setContentText(data.optString("quick"))
            .setContentIntent(c.openApp("add")).build())
    }else{
        val id=row.getString("id")
        val owner=data.optString("owner")
        val later=Intent(c,ReminderReceiver::class.java).setAction("later").setData(Uri.Builder().scheme("tmsg-internal").authority("later").appendPath(owner).appendPath(id).build()).putExtra("row",row.toString()).putExtra("owner",owner)
        val device=id.startsWith("device:")
        val event=device||id.startsWith("event:")
        builder.setOngoing(data.optBoolean("persist")).setContentText(row.getString("title")).setAutoCancel(true).setContentIntent(c.openApp(if(device)"calendar" else if(event)"countdown" else "task",id,owner))
        if(id!="digest"&&!event&&data.optBoolean("actionDone",true))builder.addAction(0,data.getString("done"),c.openApp("done",id,owner))
        if(id!="digest"&&!event&&data.optBoolean("actionLater",true))builder.addAction(0,data.getString("later"),PendingIntent.getBroadcast(c,id.hashCode(),later,FLAGS))
        manager.notify(id,12,builder.build())
    }
}

class ReminderReceiver:BroadcastReceiver(){
    override fun onReceive(context:Context,intent:Intent){
        val data=context.snapshot()
        val alerts=data.optJSONArray("alerts") ?: return
        val future=JSONArray()
        val now=System.currentTimeMillis()
        if(intent.action=="later"&&data.optString("owner")==intent.getStringExtra("owner")){
            val item=JSONObject(intent.getStringExtra("row") ?: return)
            context.getSystemService(NotificationManager::class.java).cancel(item.getString("id"),12)
            if(data.optBoolean("privacy"))item.put("title",data.optString("redacted","tmsg"))
            future.put(item.put("at",now+600000L).put("snoozed",true))
        }
        if(intent.action==Intent.ACTION_BOOT_COMPLETED&&data.optBoolean("sticky")) notify(context,data,null)
        for(i in 0 until alerts.length()){
            val row=alerts.getJSONObject(i)
            if(intent.action=="later" && future.length()>0 && row.getString("id")==future.getJSONObject(0).getString("id") && row.getLong("at")<=now+600000L) continue
            if(row.getLong("at")<=now)notify(context,data,row) else future.put(row)
        }
        data.put("alerts",future)
        context.state.edit().putString("snapshot",data.toString()).apply()
        schedule(context,data)
    }
}

open class SnapshotWidget(val action:String):AppWidgetProvider(){
    override fun onUpdate(context:Context,appWidgetManager:AppWidgetManager,appWidgetIds:IntArray) = refresh(context)
    fun refresh(c:Context){
        val manager=AppWidgetManager.getInstance(c)
        val ids=manager.getAppWidgetIds(ComponentName(c,javaClass))
        if(ids.isEmpty())return
        val data=c.snapshot()
        val view=RemoteViews(c.packageName,R.layout.workspace_widget)
        view.setTextViewText(R.id.heading,"tmsg    "+data.optString(action+"Label"))
        view.setTextViewText(R.id.rows,if(c.state.getBoolean("deviceLock",false)) "••••" else data.optString(action,if(action=="add")"+" else "—"))
        if(action=="heatmap")view.setTextViewTextSize(R.id.rows,android.util.TypedValue.COMPLEX_UNIT_SP,12f)
        view.setOnClickPendingIntent(R.id.widget,c.openApp(if(action=="add")"widgetAdd" else action,owner=data.optString("owner")))
        manager.updateAppWidget(ids,view)
    }
}
class TasksWidget:SnapshotWidget("tasks")
class QuickWidget:SnapshotWidget("add")
class HabitWidget:SnapshotWidget("habits")
class EventWidget:SnapshotWidget("countdown")

class FocusWidget:SnapshotWidget("pomodoro")
class MatrixWidget:SnapshotWidget("matrix")
class WeekWidget:SnapshotWidget("calendar")
class StatsWidget:SnapshotWidget("analytics")
class StartFocusWidget:SnapshotWidget("startFocus")
class FocusListsWidget:SnapshotWidget("focusLists")
class DailyHabitsWidget:SnapshotWidget("dailyHabits")
class PlannerWidget:SnapshotWidget("coach")
class MonthWidget:SnapshotWidget("month")
class TimelineWidget:SnapshotWidget("timeline")
class HeatWidget:SnapshotWidget("heatmap")
class ScheduleWidget:SnapshotWidget("schedule")
private fun providers() = listOf(TasksWidget(),QuickWidget(),HabitWidget(),EventWidget(),FocusWidget(),MatrixWidget(),WeekWidget(),StatsWidget(),StartFocusWidget(),FocusListsWidget(),DailyHabitsWidget(),PlannerWidget(),MonthWidget(),TimelineWidget(),ScheduleWidget(),HeatWidget())
