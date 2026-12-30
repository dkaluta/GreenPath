package expo.modules.turningtree

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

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
      Prop("color") { view: TurningTreeView, color: Int -> view.setColor(color) }
      Prop("still") { view: TurningTreeView, still: Boolean -> view.setStill(still) }
    }
  }
}
