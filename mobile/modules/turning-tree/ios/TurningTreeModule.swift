import ExpoModulesCore

/// A stage of growth's 3D model, from scripts/growing-tree.ts.
struct TreeMesh: Record {
  /// x, y, z of each corner, in ten-thousandths of the square's side.
  @Field var v: [Double] = []
  /// Three corners for each triangle.
  @Field var f: [Int] = []
}

public class TurningTreeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TurningTree")

    View(TurningTreeView.self) {
      Prop("mesh") { (view: TurningTreeView, mesh: TreeMesh) in
        view.setMesh(mesh)
      }
      Prop("color") { (view: TurningTreeView, color: UIColor) in
        view.setColor(color)
      }
      Prop("still") { (view: TurningTreeView, still: Bool) in
        view.setStill(still)
      }
    }
  }
}
