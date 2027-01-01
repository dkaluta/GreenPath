package expo.modules.turningtree

import android.graphics.Color
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.ColorCompat

/** A stage of growth's 3D model, from scripts/growing-tree.ts. */
class TreeMesh : Record {
  /** x, y, z of each corner, in ten-thousandths of the square's side. */
  @Field val v: List<Double> = emptyList()

  /** Three corners for each triangle. */
  @Field val f: List<Int> = emptyList()
}

class TurningTreeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TurningTree")

    View(TurningTreeView::class) {
      Prop("mesh") { view: TurningTreeView, mesh: TreeMesh -> view.setMesh(mesh) }
      // A Color, not an Int: "#…" is not a number, and the tree came out black.
      Prop("color") { view: TurningTreeView, color: Color ->
        view.setColor(ColorCompat.toArgb(color))
      }
      Prop("still") { view: TurningTreeView, still: Boolean -> view.setStill(still) }
    }
  }
}
