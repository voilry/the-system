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
 *
 * The takeover owns the id of the interrupt it is showing. The decision that
 * comes back names that id, so the answer the user gives can only ever
 * belong to the question they were asked: an overlay that remembered the
 * first question it ever showed would answer for every later one in the
 * name of the first.
 */
class InterruptOverlay(
    private val context: Context,
    private val onDecision: (id: String, decision: String) -> Unit,
) {
    private var root: View? = null
    private var manager: WindowManager? = null

    /** The interrupt on the screen right now. */
    private var currentId: String = ""

    private var systemLine: TextView? = null
    private var questLine: TextView? = null
    private var rewardLine: TextView? = null
    private var stakesLine: TextView? = null

    /**
     * Show the takeover. Returns false when the overlay permission is missing.
     *
     * A takeover that is already up is rewritten with the new lines rather
     * than refused: the System does not stack its questions, and a takeover
     * that still showed the old one would answer for the wrong interrupt.
     */
    fun show(payload: InterruptPayload): Boolean {
        currentId = payload.id

        if (root != null) {
            systemLine?.text = payload.systemLine
            questLine?.text = payload.questLine
            rewardLine?.text = payload.reward
            stakesLine?.text = payload.stakes
            return true
        }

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
        systemLine = null
        questLine = null
        rewardLine = null
        stakesLine = null
        if (view == null || windowManager == null) return
        try {
            windowManager.removeView(view)
        } catch (error: Throwable) {
            // The window was already gone.
        }
    }

    /**
     * The answer to the question on the screen.
     *
     * The id is taken before the window goes away: the decision has to name
     * the interrupt the user was looking at.
     */
    private fun decide(decision: String) {
        val id = currentId
        hide()
        onDecision(id, decision)
    }

    private fun buildView(payload: InterruptPayload): View {
        val column =
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(dp(24), dp(48), dp(24), dp(48))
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

        val system = line(payload.systemLine, 30f, COLOR_BONE, Typeface.BOLD).apply {
            gravity = Gravity.CENTER
        }
        systemLine = system
        column.addView(system)

        val quest = line(payload.questLine, 20f, COLOR_TEXT_2, Typeface.NORMAL).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, dp(32))
        }
        questLine = quest
        column.addView(quest)

        // design.md 15.4 — the consequence sits under its own choice: the
        // reward under Accept, the stakes under Decline. design.md 4.2 —
        // clay is the only colour that means a loss, so the stakes are clay
        // here as they are in the app.
        val reward = line(payload.reward, 16f, COLOR_EMBER, Typeface.NORMAL).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, 0)
        }
        rewardLine = reward
        column.addView(
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                addView(pill("Accept", filled = true) { decide("accept") })
                addView(reward)
            },
        )

        val stakes = line(payload.stakes, 16f, COLOR_CLAY, Typeface.NORMAL).apply {
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, 0)
        }
        stakesLine = stakes
        column.addView(
            LinearLayout(context).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(0, dp(24), 0, 0)
                addView(pill("Decline", filled = false) { decide("decline") })
                addView(stakes)
            },
        )

        return FrameLayout(context).apply {
            // design.md 15.4 — a takeover, not a card. The field is the whole
            // screen: the app the user was in is gone, and the System is what
            // is in front of them. The colour belongs to the root, because
            // the root is the window and the column is only its content.
            setBackgroundColor(COLOR_SPACE)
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
        // docs/design.md 4.1 — the core palette. The values are not `const`:
        // a colour literal with a `.toInt()` on it is a call, and a `const
        // val` may only be initialised with a constant expression. The
        // compiler refuses the other one, and nothing here needs a
        // compile-time constant.
        private val COLOR_SPACE = 0xFF100D0C.toInt()
        private val COLOR_SURFACE_2 = 0xFF262120.toInt()
        private val COLOR_BONE = 0xFFF1EBDD.toInt()
        private val COLOR_TEXT_2 = 0xFFB0A79A.toInt()
        private val COLOR_EMBER = 0xFFF5A524.toInt()
        private val COLOR_CLAY = 0xFFE8684A.toInt()
        private val COLOR_INK = 0xFF14110F.toInt()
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
