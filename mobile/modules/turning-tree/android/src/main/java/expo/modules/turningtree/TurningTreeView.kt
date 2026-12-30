package expo.modules.turningtree

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.os.SystemClock
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

private const val TURN_SECONDS = 4.0
private const val BOB = 0.0083

/**
 * The tree turning on its trunk: one flat colour with a soil grain printed on
 * it, on nothing. It moves as the web's does: keep
 * client/features/collection/turningTree.ts and the iPhone's view in step.
 */
class TurningTreeView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {
  private var corners = FloatArray(0)
  private var triangles = IntArray(0)
  private var at = FloatArray(0)
  private var still = false
  private var started = 0L

  private val outline = Path()
  private val square = RectF()
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val print = Paint().apply {
    // On the tree and nowhere else.
    xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP)
  }
  private var grain: Bitmap? = null

  init {
    setWillNotDraw(false)
  }

  fun setMesh(mesh: TreeMesh) {
    val count = mesh.v.size / 3
    corners = FloatArray(count * 3) { (mesh.v[it] / 10_000).toFloat() }
    triangles = mesh.f.filter { it in 0 until count }.toIntArray()
    at = FloatArray(count * 2)
    invalidate()
  }

  fun setColor(color: Int) {
    paint.color = color
    invalidate()
  }

  /** Animations turned off: drawn once, and again only when something changes. */
  fun setStill(still: Boolean) {
    this.still = still
    started = 0L
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val side = min(width, height).toFloat()
    if (side <= 0 || triangles.isEmpty()) return
    val now = SystemClock.uptimeMillis()
    if (started == 0L) started = now
    place(if (still) 0.0 else (now - started) / 1000.0, side)

    square.set(0f, 0f, side, side)
    val layer = canvas.saveLayer(square, null)
    canvas.drawPath(outline, paint)
    canvas.drawBitmap(grainFor(side), null, square, print)
    canvas.restoreToCount(layer)
    if (!still) postInvalidateOnAnimation()
  }

  /** Every triangle as one shape, so no seam shows between them. */
  private fun place(seconds: Double, side: Float) {
    val turn = 2 * PI * seconds / TURN_SECONDS
    val bob = (BOB * sin(2 * turn)).toFloat()
    val lean = (12 + 3 * sin(2 * turn + 1)) * PI / 180
    val ct = cos(turn).toFloat()
    val st = sin(turn).toFloat()
    val cl = cos(lean).toFloat()
    val sl = sin(lean).toFloat()
    for (i in 0 until at.size / 2) {
      val x = corners[i * 3]
      val y = corners[i * 3 + 1]
      val z = corners[i * 3 + 2]
      val depth = z * ct - x * st
      at[i * 2] = (0.5f + x * ct + z * st) * side
      at[i * 2 + 1] = (0.5f - (y * cl - depth * sl) - bob) * side
    }
    outline.rewind()
    for (i in 0 until triangles.size - 2 step 3) {
      val a = triangles[i] * 2
      var b = triangles[i + 1] * 2
      var c = triangles[i + 2] * 2
      // All wound one way, or a front and a back one would cancel out.
      val area =
        (at[b] - at[a]) * (at[c + 1] - at[a + 1]) - (at[b + 1] - at[a + 1]) * (at[c] - at[a])
      if (area < 0) b = c.also { c = b }
      outline.moveTo(at[a], at[a + 1])
      outline.lineTo(at[b], at[b + 1])
      outline.lineTo(at[c], at[c + 1])
      outline.close()
    }
  }

  /** The soil grain, two pixels to a point as on the web, made once. */
  private fun grainFor(side: Float): Bitmap {
    val size = (side / resources.displayMetrics.density * 2).roundToInt().coerceAtLeast(1)
    grain?.let { if (it.width == size) return it }
    return Bitmap.createBitmap(soilGrain(size), size, size, Bitmap.Config.ARGB_8888)
      .also { grain = it }
  }

  /** `soilGrain` of turningTree.ts. */
  private fun soilGrain(side: Int): IntArray {
    var seed = 7L
    fun random(): Double {
      seed = seed * 16807 % 2147483647
      return seed / 2147483647.0
    }
    val across = side / 2 + 1
    val coarse = DoubleArray(across * across) { random() * 2 - 1 }
    return IntArray(side * side) {
      val crumb = random()
      var shade =
        coarse[it / side / 2 * across + it % side / 2] * 0.09 + (random() * 2 - 1) * 0.05
      if (crumb > 0.985) shade -= 0.12
      if (crumb < 0.012) shade -= 0.14
      val tone = if (shade < 0) 0 else 255
      Color.argb((abs(shade) * 170).toInt().coerceAtMost(255), tone, tone, tone)
    }
  }
}
