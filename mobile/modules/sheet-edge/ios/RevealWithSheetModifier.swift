import ExpoModulesCore
import SwiftUI

/// How much of the sheet is on screen, as drawn.
final class SheetEdge: ObservableObject {
  static let shared = SheetEdge()
  @Published var height: CGFloat = 0
}

/// Unseen while the sheet shows `from` points or less, whole from `to`.
struct RevealWithSheetModifier: ViewModifier, Record {
  @Field var from: CGFloat = 0
  @Field var to: CGFloat = 1
  @ObservedObject private var edge = SheetEdge.shared

  init() {}

  func body(content: Content) -> some View {
    content.opacity(min(max((edge.height - from) / max(to - from, 1), 0), 1))
  }
}
