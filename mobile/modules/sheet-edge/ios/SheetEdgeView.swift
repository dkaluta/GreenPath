import ExpoModulesCore
import UIKit

/// Draws nothing. While `active`, it reports the top edge of the sheet
/// presented over its window, for the frame about to be drawn.
///
/// SwiftUI says where a sheet is during a drag, but once the finger lifts
/// only where it will end up. So this reads the sheet's layers: during a drag
/// as they are set, and while it settles from what Core Animation is drawing,
/// carried on to the next frame. What follows it is then drawn together with
/// it, not a frame behind.
final class SheetEdgeView: ExpoView {
  let onSheetMove = EventDispatcher()

  var active = false {
    didSet { if active != oldValue { restart() } }
  }

  private var link: CADisplayLink?
  private weak var sheet: UIView?
  private weak var controller: UIViewController?
  private var watches: [NSKeyValueObservation] = []
  /// The last edges drawn, newest last, to carry the motion on from.
  private var drawn: [(time: CFTimeInterval, y: CGFloat)] = []
  /// Where the layers were set to at the last frame, and how far from that
  /// they were drawn: UIKit shrinks a low sheet and pulls it in from the
  /// screen's sides without saying so in the layers it sets.
  private var set: (time: CFTimeInterval, y: CGFloat)?
  private var aside: CGFloat = 0
  private var settling = false
  private var sent: CGFloat?
  private var stillFrames = 0

  override func didMoveToWindow() {
    super.didMoveToWindow()
    restart()
  }

  deinit {
    link?.invalidate()
  }

  private func restart() {
    link?.invalidate()
    link = nil
    // Taken down, the sheet is still followed until it is gone.
    if (!active || window == nil) && sheet?.window == nil {
      forget()
      return
    }
    let link = CADisplayLink(target: Frames(self), selector: #selector(Frames.tick(_:)))
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
    link.add(to: .main, forMode: .common)
    self.link = link
    stillFrames = 0
  }

  private func forget() {
    watches = []
    sheet = nil
    controller = nil
    drawn = []
    settling = false
    set = nil
    aside = 0
    sent = nil
  }

  /// The sheet over this window, once there is one.
  private func find() {
    var next = window?.rootViewController?.presentedViewController
    while let candidate = next {
      if let view = candidate.sheetPresentationController?.presentedView, view.window != nil {
        controller = candidate
        sheet = view
        // At rest no frame is read: a drag or an animation starts by setting
        // the layer, which starts the frames again.
        watches = [
          view.layer.observe(\.position) { [weak self] _, _ in self?.moved() },
          view.layer.observe(\.bounds) { [weak self] _, _ in self?.moved() },
        ]
        return
      }
      next = candidate.presentedViewController
    }
  }

  /// The sheet's layer was set: by a finger, to be drawn just there, or as
  /// the end of an animation, which the frames follow.
  private func moved() {
    stillFrames = 0
    link?.isPaused = false
    if let sheet, sheet.window != nil, !isAnimated(sheet) {
      send(edgeSet(sheet) + aside, in: sheet)
    }
  }

  private func edgeSet(_ sheet: UIView) -> CGFloat {
    sheet.convert(sheet.bounds, to: nil).minY
  }

  private func isAnimated(_ view: UIView) -> Bool {
    if UIView.inheritedAnimationDuration > 0 { return true }
    var layer: CALayer? = view.layer
    while let current = layer {
      if current.animationKeys()?.isEmpty == false { return true }
      layer = current.superlayer
    }
    return false
  }

  fileprivate func tick(_ link: CADisplayLink) {
    if sheet?.window == nil {
      forget()
      if !active {
        link.invalidate()
        self.link = nil
        return
      }
      find()
    }
    guard let sheet, let screen = sheet.window else { return }
    let layer = sheet.layer.presentation() ?? sheet.layer
    let now = CACurrentMediaTime()
    let y = layer.convert(layer.bounds, to: screen.layer.presentation() ?? screen.layer).minY
    let still = drawn.last.map { abs($0.y - y) < 0.05 } ?? false
    let animated = isAnimated(sheet)
    // An animation starts from where the finger left the sheet, which is not
    // drawn yet.
    let starts = animated && !settling
    if starts { drawn = [] }
    settling = animated
    drawn.append((now, starts ? sent ?? y : y))
    if drawn.count > 3 { drawn.removeFirst() }

    if animated {
      set = nil
      aside = 0
    } else {
      // What is drawn now was set by the last frame.
      if let set, now - set.time < 0.025 { aside = y - set.y }
      set = (now, edgeSet(sheet))
    }

    // This frame's changes are seen at the next refresh; called late, at the
    // one after.
    let frame = max(link.targetTimestamp - link.timestamp, 1 / 240)
    var shown = link.targetTimestamp
    if shown < now + frame / 2 { shown = now + frame }
    let next = animated ? carriedOn(to: shown) : edgeSet(sheet) + aside
    send(next, in: sheet)

    stillFrames = still ? stillFrames + 1 : 0
    if stillFrames > 30 { link.isPaused = true }
  }

  /// Where the edge will be at `time`, on the curve through the last frames.
  private func carriedOn(to time: CFTimeInterval) -> CGFloat {
    guard let c = drawn.last else { return 0 }
    // After a pause or a dropped frame the last ones say nothing.
    let recent = drawn.filter { c.time - $0.time < 0.05 }
    guard recent.count > 1 else { return c.y }
    let b = recent[recent.count - 2]
    let speed = (c.y - b.y) / (c.time - b.time)
    guard recent.count > 2 else { return c.y + speed * (time - c.time) }
    let a = recent[0]
    let before = (b.y - a.y) / (b.time - a.time)
    let bend = (speed - before) / (c.time - a.time)
    return c.y + speed * (time - c.time) + bend * (time - c.time) * (time - b.time)
  }

  private func send(_ y: CGFloat, in sheet: UIView) {
    if let sent, abs(sent - y) < 0.05 { return }
    sent = y
    SheetEdge.shared.height = (sheet.window?.bounds.height ?? 0) - y
    onSheetMove([
      "y": y,
      "passing": controller?.isBeingPresented == true || controller?.isBeingDismissed == true,
    ])
  }
}

/// A display link keeps its target; this one does not keep the view.
private final class Frames {
  weak var view: SheetEdgeView?
  init(_ view: SheetEdgeView) { self.view = view }
  @objc func tick(_ link: CADisplayLink) {
    guard let view else { return link.invalidate() }
    view.tick(link)
  }
}
