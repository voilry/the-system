package com.thesystem.app

import android.content.Context
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The native interrupt takeover.
 *
 * Source of truth: docs/design.md 15.4 and docs/plan.md 7.3. The System takes
 * the screen over. No red, no alarm styling, no countdown. A still, dark
 * field with one ember line, the quest, and two choices.
 *
 * The overlay is drawn with plain Android views so that it can appear over
 * any app, without the React surface being visible.
 */
class InterruptOverlay(
    private val context: Context,
    private val onDecision: (decision: String) -> Unit,
) {
    private var root: View? = null
    private var manager: WindowManager? = null

    /** Show the takeover. Returns false when the overlay permission is missing. */
    fun show(payload: InterruptPayload): Boolean {
        if (root != null) return true

        val windowManager =
            context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return false

        val overlayType =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            }

        val params =
            WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                overlayType,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT,
            )

        val view = buildView(payload)
        return try {
            windowManager.addView(view, params)
            manager = windowManager
            root = view
            true
        } catch (error: Throwable) {
            root = null
            manager = null
            false
        }
    }

    /** Remove the takeover. Safe to call when nothing is showing. */
    fun hide() {
        val view = root
        val windowManager = manager
        root = null
        manager = null
        if (view == null || windowManager == null) return
        try {
            windowManager.removeView(view)
        } catch (error: Throwable) {
            // The window was already gone.
        }
    }

    private fun buildView(payload: InterruptPayload): View {
        val column =
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(dp(24), dp(48), dp(24), dp(48))
                setBackgroundColor(COLOR_SPACE)
            }

        column.addView(
            View(context).apply {
                layoutParams =
                    LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        dp(1),
                    ).apply { bottomMargin = dp(32) }
                setBackgroundColor(COLOR_EMBER)
                // design.md 17 — the rule is decoration. A screen reader has
                // nothing to say about a line that only marks a place.
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            },
        )

        column.addView(
            line(payload.systemLine, 30f, COLOR_BONE, Typeface.BOLD).apply {
                gravity = Gravity.CENTER
            },
        )

        column.addView(
            line(payload.questLine, 20f, COLOR_TEXT_2, Typeface.NORMAL).apply {
                gravity = Gravity.CENTER
                setPadding(0, dp(16), 0, dp(32))
            },
        )

        column.addView(
            line(payload.reward, 16f, COLOR_EMBER, Typeface.NORMAL).apply {
                gravity = Gravity.CENTER
            },
        )

        column.addView(
            line(payload.stakes, 16f, COLOR_TEXT_2, Typeface.NORMAL).apply {
                gravity = Gravity.CENTER
                setPadding(0, dp(4), 0, dp(40))
            },
        )

        column.addView(
            pill("Accept", filled = true) {
                hide()
                onDecision("accept")
            },
        )

        column.addView(
            pill("Decline", filled = false) {
                hide()
                onDecision("decline")
            }.apply { setPadding(0, dp(12), 0, 0) },
        )

        return FrameLayout(context).apply {
            // design.md 17 — the overlay is its own window, so it has to
            // tell the system that its contents are worth reading. Without
            // this the screen reader walks straight past the takeover.
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
            addView(
                column,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.CENTER,
                ),
            )
        }
    }

    private fun line(text: String, size: Float, color: Int, style: Int): TextView =
        TextView(context).apply {
            this.text = text
            setTextColor(color)
            textSize = size
            typeface = Typeface.create("sans-serif", style)
            includeFontPadding = false
        }

    private fun pill(label: String, filled: Boolean, onPress: () -> Unit): TextView =
        TextView(context).apply {
            text = label
            setTextColor(if (filled) COLOR_INK else COLOR_BONE)
            textSize = 18f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            includeFontPadding = false
            gravity = Gravity.CENTER
            val horizontal = dp(28)
            val vertical = dp(18)
            setPadding(horizontal, vertical, horizontal, vertical)
            background =
                GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = dp(28).toFloat()
                    // design.md 3 — fills, not frames. The second choice is a
                    // surface, the same surface the in-app secondary button
                    // is, and not an outline around nothing.
                    setColor(if (filled) COLOR_EMBER else COLOR_SURFACE_2)
                }
            isClickable = true
            isFocusable = true
            setOnClickListener { onPress() }
        }

    private fun dp(value: Int): Int =
        (value * context.resources.displayMetrics.density).toInt().coerceAtLeast(1)

    companion object {
        // docs/design.md 4.1 — the core palette.
        private const val COLOR_SPACE = 0xFF100D0C.toInt()
        private const val COLOR_SURFACE_2 = 0xFF262120.toInt()
        private const val COLOR_BONE = 0xFFF1EBDD.toInt()
        private const val COLOR_TEXT_2 = 0xFFB0A79A.toInt()
        private const val COLOR_EMBER = 0xFFF5A524.toInt()
        private const val COLOR_INK = 0xFF14110F.toInt()
    }
}

/** The lines the overlay shows. */
data class InterruptPayload(
    val id: String,
    val systemLine: String,
    val questLine: String,
    val reward: String,
    val stakes: String,
)
