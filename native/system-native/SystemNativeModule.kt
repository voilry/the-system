package com.thesystem.app

import android.app.Activity
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.result.contract.ActivityResultContract
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import java.time.Duration
import java.time.Instant
import java.util.concurrent.Executors
import kotlin.math.max
import kotlinx.coroutines.runBlocking

/**
 * The native bridge for the things only Android can do.
 *
 * Source of truth: docs/plan.md 16.1 (Android only: Usage Access, the
 * interrupt overlay, Health Connect, battery optimisation, exact alarms) and
 * 10.1 (permissions as unlocks: granting Usage Access is framed as the
 * System gaining sight, and it is always the user's choice).
 *
 * Every call degrades safely. If the permission is missing, or the device
 * does not have the feature, the call resolves with "not available" instead
 * of throwing. The app never depends on any of them.
 */
class SystemNativeModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()
    private var overlay: InterruptOverlay? = null

    /**
     * The permission question that is open right now.
     *
     * The answer comes back on the main thread while the question is asked
     * on the module's own thread, so the field is volatile: a promise that
     * is not seen by the thread that has to settle it is a promise that is
     * never settled.
     */
    @Volatile
    private var healthPermissionPromise: Promise? = null

    /**
     * The Health Connect permission screen answers through the activity
     * result, so the listener has to exist before the module is constructed.
     */
    private val healthPermissionListener =
        object : ActivityEventListener {
            override fun onActivityResult(
                activity: Activity,
                requestCode: Int,
                resultCode: Int,
                data: Intent?,
            ) {
                if (requestCode != HEALTH_PERMISSION_REQUEST) return
                val promise = healthPermissionPromise ?: return
                healthPermissionPromise = null
                val granted =
                    try {
                        val contract: ActivityResultContract<Set<String>, Set<String>> =
                            PermissionController.createRequestPermissionResultContract()
                        contract.parseResult(resultCode, data).containsAll(healthPermissions())
                    } catch (error: Throwable) {
                        false
                    }
                promise.resolve(granted)
            }

            override fun onNewIntent(intent: Intent) = Unit
        }

    init {
        reactContext.addActivityEventListener(healthPermissionListener)
    }

    override fun getName(): String = NAME

    // NativeEventEmitter requires these two, even when the module emits
    // nothing itself.
    @ReactMethod fun addListener(eventName: String) = Unit

    @ReactMethod fun removeListeners(count: Int) = Unit

    override fun invalidate() {
        super.invalidate()
        executor.shutdownNow()
        // The window belongs to the main thread, and the module is torn down
        // on the JavaScript thread. Removing a window from the wrong thread
        // throws, and the throw is swallowed below — the takeover would then
        // stay on the screen with nothing left to answer it.
        reactContext.runOnUiQueueThread {
            overlay?.hide()
            overlay = null
        }
        // A permission question that will never be answered must not leave
        // the screen waiting for one.
        healthPermissionPromise?.resolve(false)
        healthPermissionPromise = null
    }

    // ---------------------------------------------------------------- usage

    @ReactMethod
    fun isUsageAccessGranted(promise: Promise) {
        promise.resolve(hasUsageAccess())
    }

    @ReactMethod
    fun openUsageAccessSettings(promise: Promise) {
        promise.resolve(
            openSettings(
                Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                },
            ),
        )
    }

    @ReactMethod
    fun getUsageDigest(windowStart: Double, windowEnd: Double, promise: Promise) {
        val start = windowStart.toLong().coerceAtLeast(0L)
        val end = windowEnd.toLong()
        if (end <= start) {
            // The window is empty. Reading a minute of it anyway would be a
            // reading nobody asked for, and the day would carry minutes it
            // never had.
            promise.resolve(emptyUsageDigest(false))
            return
        }
        if (!hasUsageAccess()) {
            promise.resolve(emptyUsageDigest(false))
            return
        }
        val manager =
            reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        if (manager == null) {
            promise.resolve(emptyUsageDigest(false))
            return
        }
        try {
            promise.resolve(computeUsageDigest(manager, start, end))
        } catch (error: Throwable) {
            promise.resolve(emptyUsageDigest(false))
        }
    }

    // -------------------------------------------------------------- overlay

    @ReactMethod
    fun isOverlayGranted(promise: Promise) {
        promise.resolve(canDrawOverlays())
    }

    @ReactMethod
    fun openOverlaySettings(promise: Promise) {
        promise.resolve(
            openSettings(
                Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${reactContext.packageName}"),
                ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) },
            ),
        )
    }

    @ReactMethod
    fun showInterruptOverlay(payload: ReadableMap, promise: Promise) {
        val data =
            InterruptPayload(
                id = payload.getString("id") ?: "",
                systemLine = payload.getString("systemLine") ?: "",
                questLine = payload.getString("questLine") ?: "",
                reward = payload.getString("reward") ?: "",
                stakes = payload.getString("stakes") ?: "",
            )
        reactContext.runOnUiQueueThread {
            try {
                // The overlay is kept between interrupts, and the decision
                // names the interrupt it is showing: the callback carries the
                // id, so it can never answer for a question that is no
                // longer on the screen.
                val view =
                    overlay
                        ?: InterruptOverlay(reactContext) { id, decision ->
                                emitDecision(id, decision)
                            }.also { overlay = it }
                promise.resolve(view.show(data))
            } catch (error: Throwable) {
                promise.resolve(false)
            }
        }
    }

    @ReactMethod
    fun hideInterruptOverlay(promise: Promise) {
        reactContext.runOnUiQueueThread {
            overlay?.hide()
            promise.resolve(true)
        }
    }

    // -------------------------------------------------------------- battery

    @ReactMethod
    fun isBatteryOptimizationExempt(promise: Promise) {
        promise.resolve(isBatteryExempt())
    }

    @ReactMethod
    fun requestBatteryOptimizationExemption(promise: Promise) {
        promise.resolve(
            openSettings(
                Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:${reactContext.packageName}"),
                ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) },
            ),
        )
    }

    // --------------------------------------------------------------- health

    @ReactMethod
    fun hasHealthPermissions(promise: Promise) {
        val client = healthClient()
        if (client == null) {
            promise.resolve(false)
            return
        }
        executor.execute {
            try {
                val granted = runBlocking { client.permissionController.getGrantedPermissions() }
                promise.resolve(healthPermissions().all { it in granted })
            } catch (error: Throwable) {
                promise.resolve(false)
            }
        }
    }

    @ReactMethod
    fun requestHealthPermissions(promise: Promise) {
        val client = healthClient()
        if (client == null) {
            promise.resolve(false)
            return
        }
        // The activity belongs to the main thread, and it is read now: by
        // the time the question is asked the user may have left the screen.
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.resolve(false)
            return
        }
        // A second question while the first is still open would leave the
        // first promise unanswered for ever. The old one is answered first:
        // the user can only answer one permission screen at a time, and a
        // promise that is never settled is a screen that waits for ever.
        healthPermissionPromise?.resolve(false)
        healthPermissionPromise = promise
        try {
            val contract = PermissionController.createRequestPermissionResultContract()
            val intent = contract.createIntent(reactContext, healthPermissions())
            reactContext.runOnUiQueueThread {
                try {
                    activity.startActivityForResult(intent, HEALTH_PERMISSION_REQUEST)
                } catch (error: Throwable) {
                    val pending = healthPermissionPromise
                    healthPermissionPromise = null
                    pending?.resolve(false)
                }
            }
        } catch (error: Throwable) {
            healthPermissionPromise = null
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun readHealthSummary(windowStart: Double, windowEnd: Double, promise: Promise) {
        val client = healthClient()
        if (client == null) {
            promise.resolve(emptyHealthSummary())
            return
        }
        // The window is the day that is closing, the same as the usage
        // digest. A day settled late must not report today's steps as
        // yesterday's.
        val startMillis = windowStart.toLong().coerceAtLeast(0L)
        val endMillis = windowEnd.toLong()
        if (endMillis <= startMillis) {
            // The window is empty. Reading a minute of it anyway would be a
            // reading nobody asked for.
            promise.resolve(emptyHealthSummary())
            return
        }
        executor.execute {
            try {
                val result =
                    runBlocking {
                        val granted = client.permissionController.getGrantedPermissions()
                        val permissions = healthPermissions()
                        if (!permissions.all { it in granted }) {
                            return@runBlocking emptyHealthSummary()
                        }

                        val start = Instant.ofEpochMilli(startMillis)
                        val end = Instant.ofEpochMilli(endMillis)
                        val filter = TimeRangeFilter.between(start, end)

                        var steps = 0L
                        var sleepMinutes = 0L

                        if (HealthPermission.getReadPermission(StepsRecord::class) in granted) {
                            val records =
                                client.readRecords(
                                    ReadRecordsRequest(
                                        recordType = StepsRecord::class,
                                        timeRangeFilter = filter,
                                    ),
                                )
                            // A record that reaches over the edge of the
                            // window belongs partly to the day before. The
                            // steps are shared out by the part that is
                            // inside.
                            steps =
                                records.records.sumOf {
                                    val total = Duration.between(it.startTime, it.endTime).toMillis()
                                    val inside = overlapMillis(it.startTime, it.endTime, start, end)
                                    if (total <= 0L || inside <= 0L) {
                                        0L
                                    } else {
                                        Math.round(
                                            it.count.toDouble() * inside.toDouble() / total.toDouble(),
                                        )
                                    }
                                }
                        }

                        if (HealthPermission.getReadPermission(SleepSessionRecord::class) in granted) {
                            val records =
                                client.readRecords(
                                    ReadRecordsRequest(
                                        recordType = SleepSessionRecord::class,
                                        timeRangeFilter = filter,
                                    ),
                                )
                            // A night of sleep belongs half to one day and
                            // half to the next. Counting the whole session
                            // on both days would count it twice.
                            sleepMinutes =
                                records.records.sumOf {
                                    overlapMillis(it.startTime, it.endTime, start, end) / 60_000L
                                }
                        }

                        val map = Arguments.createMap()
                        map.putBoolean("granted", true)
                        map.putDouble("steps", steps.toDouble())
                        map.putDouble("sleepMinutes", sleepMinutes.toDouble())
                        map
                    }
                promise.resolve(result)
            } catch (error: Throwable) {
                promise.resolve(emptyHealthSummary())
            }
        }
    }

    // --------------------------------------------------------------- helpers

    /**
     * How much of a record falls inside the window.
     *
     * Health Connect answers with the records that touch the window, whole.
     * A night of sleep starts at ten and ends at six, so it belongs to both
     * days: without this, each day counts the whole night and the sleep is
     * counted twice.
     *
     * The minutes are worked out in milliseconds on purpose. `Duration`
     * gained `toMinutes()` in Java 9, and Android only has it from API 29 —
     * the app runs from API 26, so the call would crash on the oldest
     * devices it supports.
     */
    private fun overlapMillis(
        recordStart: Instant,
        recordEnd: Instant,
        windowStart: Instant,
        windowEnd: Instant,
    ): Long {
        val from = if (recordStart.isAfter(windowStart)) recordStart else windowStart
        val to = if (recordEnd.isBefore(windowEnd)) recordEnd else windowEnd
        if (!to.isAfter(from)) return 0L
        return Duration.between(from, to).toMillis()
    }

    private fun hasUsageAccess(): Boolean {
        val appOps =
            reactContext.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        return try {
            @Suppress("DEPRECATION")
            val mode =
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    reactContext.packageName,
                )
            // The mode is MODE_DEFAULT when the user has not granted usage
            // access. The permission being in the manifest is not the grant:
            // the grant is the user's decision, and the device records it as
            // MODE_ALLOWED. Reading MODE_DEFAULT as a grant is how the app
            // ends up telling the user it can see their day on a device
            // where it cannot.
            mode == AppOpsManager.MODE_ALLOWED
        } catch (error: Throwable) {
            false
        }
    }

    private fun canDrawOverlays(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Settings.canDrawOverlays(reactContext)
        } else {
            true
        }

    private fun isBatteryExempt(): Boolean {
        val power =
            reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
        return try {
            power.isIgnoringBatteryOptimizations(reactContext.packageName)
        } catch (error: Throwable) {
            false
        }
    }

    private fun openSettings(intent: Intent): Boolean =
        try {
            reactContext.startActivity(intent)
            true
        } catch (error: Throwable) {
            false
        }

    private fun healthClient(): HealthConnectClient? {
        return try {
            if (HealthConnectClient.getSdkStatus(reactContext) != HealthConnectClient.SDK_AVAILABLE) {
                null
            } else {
                HealthConnectClient.getOrCreate(reactContext)
            }
        } catch (error: Throwable) {
            null
        }
    }

    private fun healthPermissions(): Set<String> =
        setOf(
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(SleepSessionRecord::class),
        )

    private fun emitDecision(id: String, decision: String) {
        val map = Arguments.createMap()
        map.putString("id", id)
        map.putString("decision", decision)
        try {
            reactContext.emitDeviceEvent(EVENT_INTERRUPT_DECISION, map)
        } catch (error: Throwable) {
            // The JavaScript surface is not running. The overlay is gone
            // either way and the interrupt stays pending.
        }
    }

    // ----------------------------------------------------------- usage digest

    /**
     * The usage digest is a summary, never a log. Package names never leave
     * this function: they are folded into six categories and the minutes
     * are what cross the bridge.
     */
    private fun computeUsageDigest(
        manager: UsageStatsManager,
        start: Long,
        end: Long,
    ): WritableMap {
        val events = manager.queryEvents(start, end)
        val event = UsageEvents.Event()
        val perPackage = mutableMapOf<String, Long>()

        var currentPackage: String? = null
        var currentStart = start
        var lastForegroundEnd = start
        var sawForeground = false
        var longestIdle = 0L

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val pkg = event.packageName ?: ""
            when (event.eventType) {
                UsageEvents.Event.MOVE_TO_FOREGROUND -> {
                    val active = currentPackage
                    if (active == null) {
                        if (sawForeground) {
                            longestIdle = max(longestIdle, event.timeStamp - lastForegroundEnd)
                        }
                        currentPackage = pkg
                        currentStart = event.timeStamp
                        sawForeground = true
                    } else if (pkg != active) {
                        // The app was in the foreground until this moment:
                        // there was no idle gap, and the time it held is the
                        // time between the two events. The old code measured
                        // it from the last background event, which dropped
                        // the app's minutes altogether.
                        perPackage[active] =
                            (perPackage[active] ?: 0L) + max(0L, event.timeStamp - currentStart)
                        currentPackage = pkg
                        currentStart = event.timeStamp
                    }
                }

                UsageEvents.Event.MOVE_TO_BACKGROUND -> {
                    val active = currentPackage
                    if (active != null && (pkg == active || pkg.isEmpty())) {
                        perPackage[active] =
                            (perPackage[active] ?: 0L) + max(0L, event.timeStamp - currentStart)
                        lastForegroundEnd = event.timeStamp
                        currentPackage = null
                    }
                }
            }
        }

        currentPackage?.let { active ->
            perPackage[active] = (perPackage[active] ?: 0L) + max(0L, end - currentStart)
        }
        if (sawForeground && currentPackage == null) {
            longestIdle = max(longestIdle, end - lastForegroundEnd)
        }

        val categories = mutableMapOf<String, Long>()
        var total = 0L
        for ((pkg, millis) in perPackage) {
            val minutes = millis / 60_000L
            if (minutes <= 0L) continue
            total += minutes
            val category = categoryFor(pkg)
            categories[category] = (categories[category] ?: 0L) + minutes
        }

        val map = Arguments.createMap()
        map.putBoolean("granted", true)
        val categoryMap = Arguments.createMap()
        for ((name, minutes) in categories) {
            categoryMap.putDouble(name, minutes.toDouble())
        }
        map.putMap("categories", categoryMap)
        map.putDouble("socialMinutes", (categories["social"] ?: 0L).toDouble())
        map.putDouble("totalMinutes", total.toDouble())
        map.putDouble("longestIdleMinutes", (longestIdle / 60_000L).toDouble())
        return map
    }

    private fun categoryFor(pkg: String): String {
        val lower = pkg.lowercase()
        for (prefix in SOCIAL_PACKAGES) {
            if (lower.startsWith(prefix)) return "social"
        }
        for (prefix in VIDEO_PACKAGES) {
            if (lower.startsWith(prefix)) return "video"
        }
        for (prefix in GAME_PACKAGES) {
            if (lower.startsWith(prefix)) return "games"
        }
        for (prefix in MESSAGE_PACKAGES) {
            if (lower.startsWith(prefix)) return "messages"
        }
        for (prefix in WORK_PACKAGES) {
            if (lower.startsWith(prefix)) return "work"
        }
        return "other"
    }

    private fun emptyUsageDigest(granted: Boolean): WritableMap {
        val map = Arguments.createMap()
        map.putBoolean("granted", granted)
        map.putMap("categories", Arguments.createMap())
        map.putDouble("socialMinutes", 0.0)
        map.putDouble("totalMinutes", 0.0)
        map.putDouble("longestIdleMinutes", 0.0)
        return map
    }

    private fun emptyHealthSummary(): WritableMap {
        val map = Arguments.createMap()
        map.putBoolean("granted", false)
        return map
    }

    companion object {
        const val NAME = "SystemNative"
        const val EVENT_INTERRUPT_DECISION = "SystemNativeInterruptDecision"
        private const val HEALTH_PERMISSION_REQUEST = 4711

        private val SOCIAL_PACKAGES =
            listOf(
                "com.facebook.",
                "com.instagram.",
                "com.twitter.",
                "com.x.",
                "com.reddit.",
                "com.tiktok.",
                "com.snapchat.",
                "com.pinterest.",
                "com.linkedin.",
                "com.tumblr.",
                "com.mastodon.",
            )

        private val VIDEO_PACKAGES =
            listOf(
                "com.youtube.",
                "com.google.android.youtube",
                "com.netflix.",
                "com.vimeo.",
                "com.twitch.",
                "com.google.android.apps.youtube",
            )

        private val GAME_PACKAGES =
            listOf(
                "com.supercell.",
                "com.king.",
                "com.epicgames.",
                "com.valvesoftware.",
                "com.mojang.",
                "com.ea.",
                "com.gamedevltd.",
            )

        private val MESSAGE_PACKAGES =
            listOf(
                "com.whatsapp.",
                "org.telegram.",
                "com.discord.",
                "com.slack.",
                "com.microsoft.teams",
                "com.google.android.apps.messaging",
                "com.samsung.android.messaging",
                "org.thoughtcrime.securesms",
            )

        private val WORK_PACKAGES =
            listOf(
                "com.google.android.apps.docs",
                "com.google.android.apps.spreadsheet",
                "com.google.android.apps.presentation",
                "com.microsoft.office",
                "com.notion.",
                "com.evernote.",
                "com.todoist.",
                "com.obsidian.",
                "com.trello.",
                "com.asana.",
            )
    }
}
