package com.skydesk.app.blocker

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import android.telecom.TelecomManager
import android.util.Base64
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.ByteArrayOutputStream
import java.lang.ref.WeakReference
import java.util.concurrent.Executors

class AppBlockerModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        const val MODULE_NAME = "AppBlockerModule"
        const val EVENT_EMERGENCY_LANDING = "SkyDeskEmergencyLanding"

        private var activeContextRef: WeakReference<ReactApplicationContext>? = null

        fun emitEmergencyLanding(sessionId: String) {
            val ctx = activeContextRef?.get() ?: return
            if (!ctx.hasActiveReactInstance()) return
            try {
                val payload = Arguments.createMap().apply {
                    putString("sessionId", sessionId)
                    putDouble("timestamp", System.currentTimeMillis().toDouble())
                }
                ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit(EVENT_EMERGENCY_LANDING, payload)
            } catch (_: Exception) {
                // JS side will also inspect SharedPreferences flag upon AppState resume
            }
        }
    }

    private val backgroundExecutor = Executors.newSingleThreadExecutor()

    init {
        activeContextRef = WeakReference(reactContext)
    }

    override fun getName(): String = MODULE_NAME

    override fun invalidate() {
        super.invalidate()
        backgroundExecutor.shutdownNow()
    }

    // Required by React Native NativeEventEmitter
    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}

    // =========================================================================
    // 1. Permission Checks & Settings Launchers
    // =========================================================================

    @ReactMethod
    fun hasUsageStatsPermission(promise: Promise) {
        try {
            val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    reactContext.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    reactContext.packageName
                )
            }
            promise.resolve(mode == AppOpsManager.MODE_ALLOWED)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun requestUsageStatsPermission(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                data = Uri.parse("package:${reactContext.packageName}")
            }
            try {
                reactContext.startActivity(intent)
            } catch (_: Exception) {
                val fallback = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(fallback)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("USAGE_SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun hasOverlayPermission(promise: Promise) {
        try {
            val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Settings.canDrawOverlays(reactContext)
            } else {
                true
            }
            promise.resolve(granted)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun requestOverlayPermission(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${reactContext.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OVERLAY_SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
                promise.resolve(pm.isIgnoringBatteryOptimizations(reactContext.packageName))
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun requestIgnoreBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:${reactContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    reactContext.startActivity(intent)
                } catch (_: Exception) {
                    val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    reactContext.startActivity(fallback)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("BATTERY_SETTINGS_ERROR", e.message, e)
        }
    }

    // =========================================================================
    // 2. Installed Apps Discovery (PackageManager + Base64 Thumbnails)
    // =========================================================================

    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        backgroundExecutor.execute {
            try {
                val pm = reactContext.packageManager
                val exempt = collectEssentialExemptPackages(pm)

                val mainIntent = Intent(Intent.ACTION_MAIN, null).apply {
                    addCategory(Intent.CATEGORY_LAUNCHER)
                }

                val resolvedList = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentActivities(mainIntent, PackageManager.ResolveInfoFlags.of(0L))
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(mainIntent, 0)
                }

                val seen = HashSet<String>()
                val appItems = mutableListOf<Triple<String, String, Pair<String, String>>>()

                for (resolveInfo in resolvedList) {
                    val pkg = resolveInfo.activityInfo?.packageName ?: continue
                    if (exempt.contains(pkg) || !seen.add(pkg)) continue

                    val appName = resolveInfo.loadLabel(pm)?.toString()?.trim().orEmpty()
                        .ifEmpty { pkg }

                    val appInfo = try {
                        pm.getApplicationInfo(pkg, 0)
                    } catch (_: Exception) {
                        null
                    }

                    val category = resolveAppCategory(pkg, appName, appInfo)
                    val iconBase64 = try {
                        drawableToBase64(resolveInfo.loadIcon(pm))
                    } catch (_: Exception) {
                        ""
                    }

                    appItems.add(Triple(appName, pkg, Pair(category, iconBase64)))
                }

                appItems.sortBy { it.first.lowercase() }

                val result = Arguments.createArray()
                for ((appName, pkg, meta) in appItems) {
                    val map = Arguments.createMap().apply {
                        putString("packageName", pkg)
                        putString("appName", appName)
                        putString("category", meta.first)
                        putString("iconBase64", meta.second)
                    }
                    result.pushMap(map)
                }

                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("GET_INSTALLED_APPS_ERROR", e.message, e)
            }
        }
    }

    private fun collectEssentialExemptPackages(pm: PackageManager): Set<String> {
        val exempt = mutableSetOf(
            reactContext.packageName,
            "com.android.settings",
            "com.android.systemui",
            "com.android.phone",
            "com.android.dialer",
            "com.google.android.dialer",
            "com.samsung.android.dialer",
            "com.android.server.telecom",
            "com.android.emergency",
            "com.android.contacts"
        )

        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY).forEach {
                it.activityInfo?.packageName?.let { pkg -> exempt.add(pkg) }
            }
        } catch (_: Exception) {}

        try {
            val telecom = reactContext.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
            telecom?.defaultDialerPackage?.let { exempt.add(it) }
        } catch (_: Exception) {}

        return exempt
    }

    private fun resolveAppCategory(pkg: String, appName: String, appInfo: ApplicationInfo?): String {
        val lowerPkg = pkg.lowercase()
        val lowerName = appName.lowercase()
        val combined = "$lowerPkg $lowerName"

        // 1. Games (Priority check using keywords + Android CATEGORY_GAME)
        if (lowerPkg.contains("pubg") || lowerPkg.contains("tencent.ig") ||
            lowerPkg.contains("freefire") || lowerPkg.contains("dts.freefire") ||
            lowerPkg.contains("supercell") || lowerPkg.contains("brawlstars") ||
            lowerPkg.contains("clash") || lowerPkg.contains("roblox") ||
            lowerPkg.contains("minecraft") || lowerPkg.contains("mojang") ||
            lowerPkg.contains("activision") || lowerPkg.contains("ea.gp") ||
            lowerPkg.contains("fifa") || lowerPkg.contains("ludo") ||
            lowerPkg.contains("king.candy") || lowerPkg.contains("mobile.legends") ||
            lowerPkg.contains("genshin") || lowerPkg.contains("gameloft") ||
            lowerName.contains("لعبة") || lowerName.contains("العاب") ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo?.category == ApplicationInfo.CATEGORY_GAME)
        ) {
            return "game"
        }

        // 2. Social & Messaging
        if (lowerPkg.contains("instagram") || lowerPkg.contains("tiktok") || lowerPkg.contains("musically") ||
            lowerPkg.contains("snapchat") || lowerPkg.contains("facebook") || lowerPkg.contains("twitter") ||
            lowerPkg.contains("com.twitter") || lowerPkg.contains("x.android") ||
            lowerPkg.contains("whatsapp") || lowerPkg.contains("telegram") || lowerPkg.contains("reddit") ||
            lowerPkg.contains("discord") || lowerPkg.contains("threads") || lowerPkg.contains("barcelona") ||
            lowerPkg.contains("orca") || lowerPkg.contains("messenger") || lowerPkg.contains("viber") ||
            lowerPkg.contains("wechat") || lowerPkg.contains("pinterest") ||
            combined.contains("تواصل") || combined.contains("شات") ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo?.category == ApplicationInfo.CATEGORY_SOCIAL)
        ) {
            return "social"
        }

        // 3. Video, Streaming & Entertainment
        if (lowerPkg.contains("youtube") || lowerPkg.contains("netflix") || lowerPkg.contains("twitch") ||
            lowerPkg.contains("shahid") || lowerPkg.contains("starz") || lowerPkg.contains("disney") ||
            lowerPkg.contains("primevideo") || lowerPkg.contains("crunchyroll") || lowerPkg.contains("spotify") ||
            lowerPkg.contains("anghami") || lowerPkg.contains("vlc") ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo?.category == ApplicationInfo.CATEGORY_VIDEO)
        ) {
            return "video"
        }

        // 4. Study, Docs, Productivity & Tools
        if (lowerPkg.contains("calculator") || lowerPkg.contains("docs") || lowerPkg.contains("pdf") ||
            lowerPkg.contains("adobe.reader") || lowerPkg.contains("notion") || lowerPkg.contains("anki") ||
            lowerPkg.contains("classroom") || lowerPkg.contains("moodle") || lowerPkg.contains("blackboard") ||
            lowerPkg.contains("office") || lowerPkg.contains("word") || lowerPkg.contains("excel") ||
            lowerPkg.contains("powerpoint") || lowerPkg.contains("notes") || lowerPkg.contains("keep") ||
            lowerPkg.contains("quizlet") || lowerPkg.contains("duolingo") || lowerPkg.contains("khan") ||
            lowerPkg.contains("translate") || lowerPkg.contains("camscanner") || lowerPkg.contains("teams") ||
            lowerPkg.contains("zoom") || lowerPkg.contains("drive") || lowerPkg.contains("calendar") ||
            lowerName.contains("جامعة") || lowerName.contains("مذاكرة") || lowerName.contains("آلة") ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo?.category == ApplicationInfo.CATEGORY_PRODUCTIVITY)
        ) {
            return "study"
        }

        return "other"
    }

    private fun drawableToBase64(drawable: Drawable): String {
        val size = 64
        val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
            Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
        } else {
            val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)
            drawable.setBounds(0, 0, size, size)
            drawable.draw(canvas)
            bmp
        }

        val stream = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 85, stream)
        val encoded = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
        return "data:image/png;base64,$encoded"
    }

    // =========================================================================
    // 3. Foreground Blocker Service Controls
    // =========================================================================

    @ReactMethod
    fun startBlocking(config: ReadableMap, promise: Promise) {
        try {
            val mode = if (config.hasKey("mode")) config.getString("mode") else AppBlockerService.MODE_BLACKLIST
            val destination = if (config.hasKey("destinationName")) config.getString("destinationName") else "وجهتك الدراسية"
            val originCity = if (config.hasKey("originCity")) config.getString("originCity") else ""
            val distanceKm = if (config.hasKey("distanceKm")) config.getInt("distanceKm") else 0
            val seatNumber = if (config.hasKey("seatNumber")) config.getString("seatNumber") else "1A"
            val blockingEnabled = if (config.hasKey("blockingEnabled")) config.getBoolean("blockingEnabled") else true
            val startTime = if (config.hasKey("flightStartTimestamp")) {
                config.getDouble("flightStartTimestamp").toLong()
            } else {
                System.currentTimeMillis()
            }
            val flightEndTimestamp = if (config.hasKey("flightEndTimestamp")) {
                config.getDouble("flightEndTimestamp").toLong()
            } else {
                System.currentTimeMillis() + 1_800_000L
            }
            val sessionId = if (config.hasKey("sessionId")) config.getString("sessionId") else ""

            val packagesList = ArrayList<String>()
            if (config.hasKey("packages")) {
                val arr = config.getArray("packages")
                if (arr != null) {
                    for (i in 0 until arr.size()) {
                        arr.getString(i)?.let { packagesList.add(it) }
                    }
                }
            }

            val intent = Intent(reactContext, AppBlockerService::class.java).apply {
                action = AppBlockerService.ACTION_START
                putExtra(AppBlockerService.EXTRA_MODE, mode)
                putStringArrayListExtra(AppBlockerService.EXTRA_PACKAGES, packagesList)
                putExtra(AppBlockerService.EXTRA_DESTINATION, destination)
                putExtra(AppBlockerService.EXTRA_ORIGIN_CITY, originCity)
                putExtra(AppBlockerService.EXTRA_DISTANCE_KM, distanceKm)
                putExtra(AppBlockerService.EXTRA_SEAT_NUMBER, seatNumber)
                putExtra(AppBlockerService.EXTRA_BLOCKING_ENABLED, blockingEnabled)
                putExtra(AppBlockerService.EXTRA_START_TIME, startTime)
                putExtra(AppBlockerService.EXTRA_END_TIME, flightEndTimestamp)
                putExtra(AppBlockerService.EXTRA_SESSION_ID, sessionId)
            }

            ContextCompat.startForegroundService(reactContext, intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("START_BLOCKING_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun updateBlockingRules(mode: String, packages: ReadableArray, promise: Promise) {
        try {
            val packagesList = ArrayList<String>()
            for (i in 0 until packages.size()) {
                packages.getString(i)?.let { packagesList.add(it) }
            }

            if (!AppBlockerService.isServiceRunning) {
                promise.resolve(false)
                return
            }

            val intent = Intent(reactContext, AppBlockerService::class.java).apply {
                action = AppBlockerService.ACTION_UPDATE_RULES
                putExtra(AppBlockerService.EXTRA_MODE, mode)
                putStringArrayListExtra(AppBlockerService.EXTRA_PACKAGES, packagesList)
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("UPDATE_RULES_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopBlocking(promise: Promise) {
        try {
            val intent = Intent(reactContext, AppBlockerService::class.java).apply {
                action = AppBlockerService.ACTION_STOP
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_BLOCKING_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun setBreakMode(isBreak: Boolean, updatedFlightEndTimestamp: Double, promise: Promise) {
        try {
            val intent = Intent(reactContext, AppBlockerService::class.java).apply {
                action = AppBlockerService.ACTION_SET_BREAK
                putExtra(AppBlockerService.EXTRA_IS_BREAK, isBreak)
                putExtra(AppBlockerService.EXTRA_END_TIME, updatedFlightEndTimestamp.toLong())
            }
            reactContext.startService(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SET_BREAK_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getBlockingStatus(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(AppBlockerService.PREFS_NAME, Context.MODE_PRIVATE)
            val result = Arguments.createMap().apply {
                putBoolean("isActive", AppBlockerService.isServiceRunning)
                putBoolean("isBreak", AppBlockerService.currentIsBreak)
                putString("mode", AppBlockerService.currentMode)
                putString("destinationName", AppBlockerService.currentDestination)
                putDouble("flightEndTimestamp", AppBlockerService.currentEndTimeMs.toDouble())
                putString("sessionId", AppBlockerService.currentSessionId)
                putBoolean("emergencyAborted", prefs.getBoolean(AppBlockerService.KEY_EMERGENCY_ABORTED, false))
                putString("abortedSessionId", prefs.getString(AppBlockerService.KEY_ABORTED_SESSION_ID, ""))
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("STATUS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun clearEmergencyAbortFlag(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(AppBlockerService.PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit()
                .putBoolean(AppBlockerService.KEY_EMERGENCY_ABORTED, false)
                .remove(AppBlockerService.KEY_ABORTED_SESSION_ID)
                .apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLEAR_FLAG_ERROR", e.message, e)
        }
    }
}
