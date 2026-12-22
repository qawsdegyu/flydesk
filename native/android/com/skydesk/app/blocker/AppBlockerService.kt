package com.skydesk.app.blocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.telecom.TelecomManager
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import java.util.Locale
import java.util.concurrent.TimeUnit

class AppBlockerService : Service() {

    companion object {
        const val PREFS_NAME = "skydesk_blocker_prefs"
        const val KEY_ACTIVE = "is_active"
        const val KEY_MODE = "mode"
        const val KEY_PACKAGES = "selected_packages"
        const val KEY_DESTINATION = "destination_name"
        const val KEY_END_TIME = "flight_end_timestamp"
        const val KEY_START_TIME = "flight_start_timestamp"
        const val KEY_IS_BREAK = "is_break"
        const val KEY_SESSION_ID = "session_id"
        const val KEY_BLOCKING_ENABLED = "blocking_enabled"
        const val KEY_ORIGIN_CITY = "origin_city"
        const val KEY_DISTANCE_KM = "distance_km"
        const val KEY_SEAT_NUMBER = "seat_number"
        const val KEY_EMERGENCY_ABORTED = "emergency_aborted"
        const val KEY_ABORTED_SESSION_ID = "aborted_session_id"

        const val ACTION_START = "com.skydesk.app.blocker.ACTION_START"
        const val ACTION_STOP = "com.skydesk.app.blocker.ACTION_STOP"
        const val ACTION_SET_BREAK = "com.skydesk.app.blocker.ACTION_SET_BREAK"
        const val ACTION_UPDATE_END = "com.skydesk.app.blocker.ACTION_UPDATE_END"
        const val ACTION_UPDATE_RULES = "com.skydesk.app.blocker.ACTION_UPDATE_RULES"

        const val EXTRA_MODE = "extra_mode"
        const val EXTRA_PACKAGES = "extra_packages"
        const val EXTRA_DESTINATION = "extra_destination"
        const val EXTRA_ORIGIN_CITY = "extra_origin_city"
        const val EXTRA_DISTANCE_KM = "extra_distance_km"
        const val EXTRA_SEAT_NUMBER = "extra_seat_number"
        const val EXTRA_BLOCKING_ENABLED = "extra_blocking_enabled"
        const val EXTRA_END_TIME = "extra_end_time"
        const val EXTRA_START_TIME = "extra_start_time"
        const val EXTRA_IS_BREAK = "extra_is_break"
        const val EXTRA_SESSION_ID = "extra_session_id"

        const val MODE_WHITELIST = "WHITELIST"
        const val MODE_BLACKLIST = "BLACKLIST"

        private const val CHANNEL_ID = "skydesk_flight_blocker_channel"
        private const val NOTIFICATION_ID = 40921
        private const val POLL_INTERVAL_MS = 800L

        @Volatile
        var isServiceRunning: Boolean = false
            private set

        @Volatile
        var currentIsBreak: Boolean = false
            private set

        @Volatile
        var currentBlockingEnabled: Boolean = true
            private set

        @Volatile
        var currentMode: String = MODE_BLACKLIST
            private set

        @Volatile
        var currentDestination: String = ""
            private set

        @Volatile
        var currentOriginCity: String = ""
            private set

        @Volatile
        var currentDistanceKm: Int = 0
            private set

        @Volatile
        var currentSeatNumber: String = "1A"
            private set

        @Volatile
        var currentStartTimeMs: Long = 0L
            private set

        @Volatile
        var currentEndTimeMs: Long = 0L
            private set

        @Volatile
        var currentSessionId: String = ""
            private set
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var countdownTextView: TextView? = null
    private var blockedAppTextView: TextView? = null
    private var emergencyConfirmLayout: LinearLayout? = null
    private var emergencyButtonView: TextView? = null

    private var selectedPackages: MutableSet<String> = mutableSetOf()
    private var essentialExemptPackages: Set<String> = emptySet()
    private var lastKnownForegroundPackage: String? = null
    private var isOverlayShowing: Boolean = false
    private var lastNotificationUpdateMs: Long = 0L

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (!isServiceRunning) return
            try {
                monitorForegroundApp()
            } catch (_: Exception) {
                // Keep monitoring resilient across manufacturer ROM quirks
            }
            mainHandler.postDelayed(this, POLL_INTERVAL_MS)
        }
    }

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        essentialExemptPackages = resolveEssentialSystemPackages()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopBlockingInternal(emergency = false)
                return START_NOT_STICKY
            }

            ACTION_SET_BREAK -> {
                val breakActive = intent.getBooleanExtra(EXTRA_IS_BREAK, false)
                val newEndTime = intent.getLongExtra(EXTRA_END_TIME, currentEndTimeMs)
                currentIsBreak = breakActive
                if (newEndTime > 0L) {
                    currentEndTimeMs = newEndTime
                }
                persistState()
                if (breakActive) {
                    hideOverlay()
                }
                updateForegroundNotification()
                return START_STICKY
            }

            ACTION_UPDATE_END -> {
                val newEndTime = intent.getLongExtra(EXTRA_END_TIME, currentEndTimeMs)
                if (newEndTime > 0L) {
                    currentEndTimeMs = newEndTime
                    persistState()
                    updateOverlayCountdown()
                }
                return START_STICKY
            }

            ACTION_UPDATE_RULES -> {
                val nextMode = intent.getStringExtra(EXTRA_MODE)
                if (!nextMode.isNullOrBlank()) {
                    currentMode = nextMode
                }
                val nextPackages = intent.getStringArrayListExtra(EXTRA_PACKAGES)
                if (nextPackages != null) {
                    selectedPackages = nextPackages.toMutableSet()
                }
                persistState()
                updateForegroundNotification()
                return START_STICKY
            }

            ACTION_START -> {
                currentMode = intent.getStringExtra(EXTRA_MODE) ?: MODE_BLACKLIST
                selectedPackages = (intent.getStringArrayListExtra(EXTRA_PACKAGES) ?: arrayListOf()).toMutableSet()
                currentDestination = intent.getStringExtra(EXTRA_DESTINATION) ?: "وجهتك الدراسية"
                currentOriginCity = intent.getStringExtra(EXTRA_ORIGIN_CITY) ?: ""
                currentDistanceKm = intent.getIntExtra(EXTRA_DISTANCE_KM, 0)
                currentSeatNumber = intent.getStringExtra(EXTRA_SEAT_NUMBER) ?: "1A"
                currentBlockingEnabled = intent.getBooleanExtra(EXTRA_BLOCKING_ENABLED, true)
                currentStartTimeMs = intent.getLongExtra(EXTRA_START_TIME, System.currentTimeMillis())
                currentEndTimeMs = intent.getLongExtra(EXTRA_END_TIME, System.currentTimeMillis() + 1_800_000L)
                currentSessionId = intent.getStringExtra(EXTRA_SESSION_ID) ?: ""
                currentIsBreak = false
                lastKnownForegroundPackage = packageName
                clearEmergencyFlag()
                persistState()
                startForegroundWithNotification()
                startPolling()
                return START_STICKY
            }

            else -> {
                // Service restarted by OS (START_STICKY): restore persisted flight state
                if (restorePersistedState()) {
                    startForegroundWithNotification()
                    startPolling()
                    return START_STICKY
                } else {
                    stopSelf()
                    return START_NOT_STICKY
                }
            }
        }
    }

    override fun onDestroy() {
        isServiceRunning = false
        mainHandler.removeCallbacks(pollRunnable)
        hideOverlay()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun startPolling() {
        isServiceRunning = true
        mainHandler.removeCallbacks(pollRunnable)
        mainHandler.post(pollRunnable)
    }

    private fun stopBlockingInternal(emergency: Boolean) {
        isServiceRunning = false
        currentIsBreak = false
        mainHandler.removeCallbacks(pollRunnable)
        hideOverlay()

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val editor = prefs.edit()
            .putBoolean(KEY_ACTIVE, false)
            .putBoolean(KEY_IS_BREAK, false)

        if (emergency) {
            editor.putBoolean(KEY_EMERGENCY_ABORTED, true)
            editor.putString(KEY_ABORTED_SESSION_ID, currentSessionId)
        }
        editor.apply()

        if (emergency) {
            AppBlockerModule.emitEmergencyLanding(currentSessionId)
            launchSkyDeskApp(emergencyLanding = true)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun monitorForegroundApp() {
        val now = System.currentTimeMillis()

        // Refresh persistent countdown notification progress bar every 15 seconds
        if (now - lastNotificationUpdateMs >= 15_000L) {
            updateForegroundNotification()
        }

        // If running purely as a pinned countdown flight notification (blocking disabled), skip overlay
        if (!currentBlockingEnabled) {
            if (isOverlayShowing) hideOverlay()
            return
        }

        // During break period, blocking is paused
        if (currentIsBreak) {
            if (isOverlayShowing) hideOverlay()
            return
        }

        // If flight time already elapsed and app did not explicitly stop yet, release lock
        if (currentEndTimeMs > 0L && now >= currentEndTimeMs + 5_000L) {
            if (isOverlayShowing) hideOverlay()
            return
        }

        val foregroundPkg = detectForegroundPackage(now)
        if (foregroundPkg.isNullOrBlank()) {
            if (isOverlayShowing) updateOverlayCountdown()
            return
        }

        if (shouldBlockPackage(foregroundPkg)) {
            if (!isOverlayShowing) {
                showOverlay(foregroundPkg)
            } else {
                updateOverlayCountdown()
                updateBlockedAppLabel(foregroundPkg)
            }
        } else {
            if (isOverlayShowing) {
                hideOverlay()
            }
        }
    }

    private fun detectForegroundPackage(now: Long): String? {
        val usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return lastKnownForegroundPackage

        val events = usageStatsManager.queryEvents(now - 6_000L, now)
        val event = UsageEvents.Event()
        var latestPkg: String? = null
        var latestTime = 0L

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val isResumed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
            } else {
                @Suppress("DEPRECATION")
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            }

            if (isResumed && event.timeStamp >= latestTime && !event.packageName.isNullOrBlank()) {
                latestTime = event.timeStamp
                latestPkg = event.packageName
            }
        }

        if (latestPkg != null) {
            lastKnownForegroundPackage = latestPkg
        }
        return lastKnownForegroundPackage
    }

    private fun shouldBlockPackage(pkg: String): Boolean {
        // Never block SkyDesk or essential OS packages (Dialer, Settings, Launcher, SystemUI, IME)
        if (pkg == packageName) return false
        if (essentialExemptPackages.contains(pkg)) return false
        if (pkg.contains("incallui", ignoreCase = true) || pkg.contains("dialer", ignoreCase = true)) {
            return false
        }

        return when (currentMode) {
            MODE_WHITELIST -> !selectedPackages.contains(pkg)
            MODE_BLACKLIST -> selectedPackages.contains(pkg)
            else -> selectedPackages.contains(pkg)
        }
    }

    private fun resolveEssentialSystemPackages(): Set<String> {
        val exempt = mutableSetOf(
            packageName,
            "com.android.systemui",
            "com.android.settings",
            "com.android.phone",
            "com.android.server.telecom",
            "com.android.incallui",
            "com.google.android.dialer",
            "com.samsung.android.dialer",
            "com.samsung.android.incallui",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "android"
        )

        // Add installed home launchers so the home screen stays reachable
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val launchers = packageManager.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            for (info in launchers) {
                info.activityInfo?.packageName?.let { exempt.add(it) }
            }
        } catch (_: Exception) {}

        // Add default dialer package
        try {
            val telecom = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
            telecom?.defaultDialerPackage?.let { exempt.add(it) }
        } catch (_: Exception) {}

        // Add enabled keyboard / IME packages
        try {
            val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.enabledInputMethodList?.forEach { exempt.add(it.packageName) }
        } catch (_: Exception) {}

        return exempt
    }

    private fun showOverlay(blockedPackageName: String) {
        if (!Settings.canDrawOverlays(this)) return
        if (isOverlayShowing) return

        val wm = windowManager ?: return
        val view = buildCockpitOverlayView(blockedPackageName)

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        try {
            wm.addView(view, params)
            overlayView = view
            isOverlayShowing = true
            updateOverlayCountdown()
        } catch (_: Exception) {
            isOverlayShowing = false
            overlayView = null
        }
    }

    private fun hideOverlay() {
        val view = overlayView ?: return
        try {
            windowManager?.removeView(view)
        } catch (_: Exception) {}
        overlayView = null
        countdownTextView = null
        blockedAppTextView = null
        emergencyConfirmLayout = null
        emergencyButtonView = null
        isOverlayShowing = false
    }

    private fun buildCockpitOverlayView(blockedPackageName: String): View {
        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(Color.parseColor("#F5050A14"))
            setPadding(dp(24), dp(48), dp(24), dp(48))
        }

        // Glass Cockpit Card
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutDirection = View.LAYOUT_DIRECTION_RTL
            setPadding(dp(24), dp(28), dp(24), dp(28))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#E60F172A"))
                cornerRadius = dp(24).toFloat()
                setStroke(dp(1), Color.parseColor("#4D38BDF8"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        // Top Badge
        val badge = TextView(this).apply {
            text = "✈️  SKYDESK — قمرة القيادة الدراسية"
            setTextColor(Color.parseColor("#38BDF8"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(14), dp(6), dp(14), dp(6))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#1F38BDF8"))
                cornerRadius = dp(99).toFloat()
                setStroke(dp(1), Color.parseColor("#5538BDF8"))
            }
        }
        card.addView(badge)

        // Headline
        val title = TextView(this).apply {
            text = "المجال الجوي مغلق للتركيز"
            setTextColor(Color.parseColor("#F8FAFC"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 23f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(20) }
        }
        card.addView(title)

        // Blocked App Name Subtitle
        val appLabel = resolveAppLabel(blockedPackageName)
        val blockedTv = TextView(this).apply {
            text = "تم حظر \"$appLabel\" حفاظاً على رحلتك إلى $currentDestination"
            setTextColor(Color.parseColor("#94A3B8"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10) }
        }
        blockedAppTextView = blockedTv
        card.addView(blockedTv)

        // Remaining Timer Box
        val timerContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(16), dp(20), dp(16))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#99020617"))
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), Color.parseColor("#3364748B"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(24) }
        }

        val timerLabel = TextView(this).apply {
            text = "الوقت المتبقي حتى الهبوط"
            setTextColor(Color.parseColor("#64748B"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            gravity = Gravity.CENTER
        }
        timerContainer.addView(timerLabel)

        val timerValue = TextView(this).apply {
            text = formatRemainingTime()
            setTextColor(Color.parseColor("#38BDF8"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 36f)
            typeface = Typeface.MONOSPACE
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4) }
        }
        countdownTextView = timerValue
        timerContainer.addView(timerValue)
        card.addView(timerContainer)

        // Primary CTA: Return to Study
        val returnBtn = TextView(this).apply {
            text = "العودة للدراسة"
            setTextColor(Color.parseColor("#020617"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(16), dp(20), dp(16))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#38BDF8"))
                cornerRadius = dp(16).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(28) }
            setOnClickListener {
                hideOverlay()
                launchSkyDeskApp(emergencyLanding = false)
            }
        }
        card.addView(returnBtn)

        // Secondary CTA: Emergency Landing (with inline 2-step confirmation)
        val emergencyBtn = TextView(this).apply {
            text = "هبوط اضطراري (إلغاء الرحلة وخسارة الختم)"
            setTextColor(Color.parseColor("#FCA5A5"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#1AEF4444"))
                cornerRadius = dp(14).toFloat()
                setStroke(dp(1), Color.parseColor("#55EF4444"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
            setOnClickListener {
                visibility = View.GONE
                emergencyConfirmLayout?.visibility = View.VISIBLE
            }
        }
        emergencyButtonView = emergencyBtn
        card.addView(emergencyBtn)

        // Inline Confirmation Box
        val confirmBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            visibility = View.GONE
            setPadding(dp(14), dp(14), dp(14), dp(14))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#29EF4444"))
                cornerRadius = dp(14).toFloat()
                setStroke(dp(1), Color.parseColor("#99EF4444"))
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(14) }
        }

        val confirmWarning = TextView(this).apply {
            text = "هل أنت متأكد؟ سيؤدي الهبوط الاضطراري إلى إلغاء الرحلة نهائياً وخسارة ختم $currentDestination."
            setTextColor(Color.parseColor("#FEE2E2"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            gravity = Gravity.CENTER
        }
        confirmBox.addView(confirmWarning)

        val confirmRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12) }
        }

        val cancelAbortBtn = TextView(this).apply {
            text = "تراجع"
            setTextColor(Color.parseColor("#E2E8F0"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#33475569"))
                cornerRadius = dp(10).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(8)
            }
            setOnClickListener {
                confirmBox.visibility = View.GONE
                emergencyButtonView?.visibility = View.VISIBLE
            }
        }

        val confirmAbortBtn = TextView(this).apply {
            text = "تأكيد الهبوط الاضطراري"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#DC2626"))
                cornerRadius = dp(10).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.4f)
            setOnClickListener {
                stopBlockingInternal(emergency = true)
            }
        }

        confirmRow.addView(cancelAbortBtn)
        confirmRow.addView(confirmAbortBtn)
        confirmBox.addView(confirmRow)
        emergencyConfirmLayout = confirmBox
        card.addView(confirmBox)

        root.addView(card)
        return root
    }

    private fun updateOverlayCountdown() {
        countdownTextView?.text = formatRemainingTime()
    }

    private fun updateBlockedAppLabel(pkg: String) {
        val label = resolveAppLabel(pkg)
        blockedAppTextView?.text = "تم حظر \"$label\" حفاظاً على رحلتك إلى $currentDestination"
    }

    private fun resolveAppLabel(pkg: String): String {
        return try {
            val appInfo = packageManager.getApplicationInfo(pkg, 0)
            packageManager.getApplicationLabel(appInfo).toString()
        } catch (_: Exception) {
            pkg
        }
    }

    private fun formatRemainingTime(): String {
        val remainingMs = (currentEndTimeMs - System.currentTimeMillis()).coerceAtLeast(0L)
        val hours = TimeUnit.MILLISECONDS.toHours(remainingMs)
        val minutes = TimeUnit.MILLISECONDS.toMinutes(remainingMs) % 60
        val seconds = TimeUnit.MILLISECONDS.toSeconds(remainingMs) % 60
        return String.format(Locale.US, "%02d:%02d:%02d", hours, minutes, seconds)
    }

    private fun launchSkyDeskApp(emergencyLanding: Boolean) {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
            putExtra("skydesk_emergency_landing", emergencyLanding)
        }
        if (launchIntent != null) {
            startActivity(launchIntent)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "رحلات SkyDesk وحظر المشتتات",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "إشعار دائم أثناء الرحلة الدراسية لحماية التركيز وحظر التطبيقات المشتتة"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags)

        val now = System.currentTimeMillis()
        val totalSpan = (currentEndTimeMs - currentStartTimeMs).coerceAtLeast(1_000L)
        val elapsed = (now - currentStartTimeMs).coerceIn(0L, totalSpan)
        val progressPct = ((elapsed.toDouble() / totalSpan.toDouble()) * 100.0).toInt().coerceIn(0, 100)

        val routePrefix = if (currentOriginCity.isNotBlank()) {
            "$currentOriginCity ← $currentDestination"
        } else {
            "رحلة إلى $currentDestination"
        }
        val titleText = "✈️ $routePrefix • مقعد $currentSeatNumber"

        val modeTitle = when {
            !currentBlockingEnabled -> "مؤقت رحلة ثابت"
            currentMode == MODE_WHITELIST -> "التركيز الصارم"
            else -> "حظر المشتتات"
        }
        val distSuffix = if (currentDistanceKm > 0) " • ${currentDistanceKm} كم" else ""
        val statusText = if (currentIsBreak) {
            "استراحة قصيرة — الحظر متوقف مؤقتاً • متبقي ${formatRemainingTime()}"
        } else {
            "متبقي للوصول -${formatRemainingTime()}$distSuffix ($modeTitle)"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(titleText)
            .setContentText(statusText)
            .setSmallIcon(applicationInfo.icon)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setWhen(currentEndTimeMs)
            .setUsesChronometer(true)
            .setProgress(100, progressPct, false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(pendingIntent)

        // Native Android live reverse countdown (-HH:MM:SS ticking down to 00:00)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setChronometerCountDown(true)
        }

        return builder.build()
    }

    private fun startForegroundWithNotification() {
        val notification = buildNotification()
        lastNotificationUpdateMs = System.currentTimeMillis()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun updateForegroundNotification() {
        lastNotificationUpdateMs = System.currentTimeMillis()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun persistState() {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_ACTIVE, true)
            .putBoolean(KEY_BLOCKING_ENABLED, currentBlockingEnabled)
            .putString(KEY_MODE, currentMode)
            .putStringSet(KEY_PACKAGES, selectedPackages)
            .putString(KEY_DESTINATION, currentDestination)
            .putString(KEY_ORIGIN_CITY, currentOriginCity)
            .putInt(KEY_DISTANCE_KM, currentDistanceKm)
            .putString(KEY_SEAT_NUMBER, currentSeatNumber)
            .putLong(KEY_START_TIME, currentStartTimeMs)
            .putLong(KEY_END_TIME, currentEndTimeMs)
            .putBoolean(KEY_IS_BREAK, currentIsBreak)
            .putString(KEY_SESSION_ID, currentSessionId)
            .apply()
    }

    private fun clearEmergencyFlag() {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_EMERGENCY_ABORTED, false)
            .remove(KEY_ABORTED_SESSION_ID)
            .apply()
    }

    private fun restorePersistedState(): Boolean {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_ACTIVE, false)) return false

        val endTime = prefs.getLong(KEY_END_TIME, 0L)
        if (endTime <= System.currentTimeMillis()) {
            prefs.edit().putBoolean(KEY_ACTIVE, false).apply()
            return false
        }

        currentBlockingEnabled = prefs.getBoolean(KEY_BLOCKING_ENABLED, true)
        currentMode = prefs.getString(KEY_MODE, MODE_BLACKLIST) ?: MODE_BLACKLIST
        selectedPackages = (prefs.getStringSet(KEY_PACKAGES, emptySet()) ?: emptySet()).toMutableSet()
        currentDestination = prefs.getString(KEY_DESTINATION, "رحلتك الدراسية") ?: "رحلتك الدراسية"
        currentOriginCity = prefs.getString(KEY_ORIGIN_CITY, "") ?: ""
        currentDistanceKm = prefs.getInt(KEY_DISTANCE_KM, 0)
        currentSeatNumber = prefs.getString(KEY_SEAT_NUMBER, "1A") ?: "1A"
        currentStartTimeMs = prefs.getLong(KEY_START_TIME, System.currentTimeMillis())
        currentEndTimeMs = endTime
        currentIsBreak = prefs.getBoolean(KEY_IS_BREAK, false)
        currentSessionId = prefs.getString(KEY_SESSION_ID, "") ?: ""
        return true
    }
}
