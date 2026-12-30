import ExpoModulesCore
import ExpoUI
import SwiftUI

/// Where the system sheet over the map is, as drawn, on every frame:
/// `SheetEdgeView` for the map's buttons, `revealWithSheet` for what the
/// sheet itself shows as it rises.
public class SheetEdgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SheetEdge")

    OnCreate {
      ViewModifierRegistry.register("revealWithSheet") { params, appContext, _ in
        try RevealWithSheetModifier(from: params, appContext: appContext)
      }
    }

    OnDestroy {
      ViewModifierRegistry.unregister("revealWithSheet")
    }

    View(SheetEdgeView.self) {
      Events("onSheetMove")
      Prop("active") { (view: SheetEdgeView, active: Bool) in
        view.active = active
      }
    }
  }
}
