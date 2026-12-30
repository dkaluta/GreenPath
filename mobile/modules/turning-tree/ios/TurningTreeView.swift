import ExpoModulesCore
import MetalKit

/// The tree turning on its trunk, drawn with Metal on a clear background: one
/// flat colour with a soil grain printed on it. It moves as the web's does:
/// keep client/features/collection/turningTree.ts and the Android view in step.
final class TurningTreeView: ExpoView, MTKViewDelegate {
  private static let turnSeconds = 4.0
  private static let bob = 0.0083

  /// As in `shader`, below.
  private struct Pose {
    var turn: SIMD2<Float>
    var lean: SIMD2<Float>
    var color: SIMD4<Float>
    var bob: Float
  }

  private let canvas = MTKView()
  private let queue: MTLCommandQueue?
  private let pipeline: MTLRenderPipelineState?
  private var corners: MTLBuffer?
  private var cornerCount = 0
  private var grain: MTLTexture?
  private var grainSide = 0
  private var color = SIMD4<Float>(0, 0, 0, 1)
  private var started: CFTimeInterval?

  required init(appContext: AppContext? = nil) {
    let device = MTLCreateSystemDefaultDevice()
    queue = device?.makeCommandQueue()
    canvas.device = device
    canvas.colorPixelFormat = .bgra8Unorm
    canvas.sampleCount = 4
    canvas.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
    canvas.isOpaque = false
    canvas.backgroundColor = .clear
    canvas.isUserInteractionEnabled = false
    canvas.preferredFramesPerSecond = 60
    pipeline = Self.makePipeline(device, canvas)
    super.init(appContext: appContext)
    canvas.delegate = self
    addSubview(canvas)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    canvas.frame = bounds
    canvas.setNeedsDisplay()
  }

  func setMesh(_ mesh: TreeMesh) {
    // A triangle after the other, each with its own three corners.
    var points: [SIMD3<Float>] = []
    points.reserveCapacity(mesh.f.count)
    for corner in mesh.f where corner >= 0 && corner * 3 + 2 < mesh.v.count {
      let at = corner * 3
      points.append(
        SIMD3(Float(mesh.v[at]), Float(mesh.v[at + 1]), Float(mesh.v[at + 2])) / 10_000)
    }
    cornerCount = points.count - points.count % 3
    corners = points.isEmpty
      ? nil
      : canvas.device?.makeBuffer(
        bytes: points, length: points.count * MemoryLayout<SIMD3<Float>>.stride)
    canvas.setNeedsDisplay()
  }

  func setColor(_ color: UIColor) {
    var (red, green, blue, alpha): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 1)
    color.getRed(&red, green: &green, blue: &blue, alpha: &alpha)
    self.color = SIMD4(Float(red), Float(green), Float(blue), 1)
    canvas.setNeedsDisplay()
  }

  /// Reduce Motion: drawn once, and again only when something changes.
  func setStill(_ still: Bool) {
    canvas.enableSetNeedsDisplay = still
    canvas.isPaused = still
    started = nil
    canvas.setNeedsDisplay()
  }

  func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

  func draw(in view: MTKView) {
    guard let queue, let pipeline, let corners, cornerCount > 0,
      let pass = view.currentRenderPassDescriptor,
      let drawable = view.currentDrawable,
      let grain = grain(for: Int(bounds.width * 2)),
      let commands = queue.makeCommandBuffer(),
      let encoder = commands.makeRenderCommandEncoder(descriptor: pass)
    else { return }

    let now = CACurrentMediaTime()
    let start = started ?? now
    started = start
    let turn = 2 * Double.pi * (view.isPaused ? 0 : now - start) / Self.turnSeconds
    let lean = (12 + 3 * sin(2 * turn + 1)) * Double.pi / 180
    var pose = Pose(
      turn: SIMD2(Float(cos(turn)), Float(sin(turn))),
      lean: SIMD2(Float(cos(lean)), Float(sin(lean))),
      color: color,
      bob: Float(Self.bob * sin(2 * turn)))

    encoder.setRenderPipelineState(pipeline)
    encoder.setVertexBuffer(corners, offset: 0, index: 0)
    encoder.setVertexBytes(&pose, length: MemoryLayout<Pose>.stride, index: 1)
    encoder.setFragmentBytes(&pose, length: MemoryLayout<Pose>.stride, index: 1)
    encoder.setFragmentTexture(grain, index: 0)
    encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: cornerCount)
    encoder.endEncoding()
    commands.present(drawable)
    commands.commit()
  }

  /// The soil grain at `side` pixels, two to a point as on the web, made once.
  private func grain(for side: Int) -> MTLTexture? {
    if side == grainSide, grain != nil { return grain }
    guard side > 0 else { return nil }
    let about = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .rg8Unorm, width: side, height: side, mipmapped: false)
    guard let texture = canvas.device?.makeTexture(descriptor: about) else { return nil }
    texture.replace(
      region: MTLRegionMake2D(0, 0, side, side), mipmapLevel: 0,
      withBytes: Self.soilGrain(side), bytesPerRow: side * 2)
    grain = texture
    grainSide = side
    return texture
  }

  /// `soilGrain` of turningTree.ts: for each pixel black or white, and how much.
  private static func soilGrain(_ side: Int) -> [UInt8] {
    var seed = 7
    func random() -> Double {
      seed = seed * 16807 % 2_147_483_647
      return Double(seed) / 2_147_483_647
    }
    let across = side / 2 + 1
    let coarse = (0..<across * across).map { _ in random() * 2 - 1 }
    var pixels = [UInt8](repeating: 0, count: side * side * 2)
    for y in 0..<side {
      for x in 0..<side {
        let crumb = random()
        var shade = coarse[y / 2 * across + x / 2] * 0.09 + (random() * 2 - 1) * 0.05
        if crumb > 0.985 { shade -= 0.12 }
        if crumb < 0.012 { shade -= 0.14 }
        pixels[(y * side + x) * 2] = shade < 0 ? 0 : 255
        pixels[(y * side + x) * 2 + 1] = UInt8(min(255, abs(shade) * 170))
      }
    }
    return pixels
  }

  private static func makePipeline(_ device: MTLDevice?, _ canvas: MTKView)
    -> MTLRenderPipelineState?
  {
    guard let device else { return nil }
    do {
      let library = try device.makeLibrary(source: shader, options: nil)
      let about = MTLRenderPipelineDescriptor()
      about.vertexFunction = library.makeFunction(name: "corner")
      about.fragmentFunction = library.makeFunction(name: "bark")
      about.colorAttachments[0].pixelFormat = canvas.colorPixelFormat
      about.rasterSampleCount = canvas.sampleCount
      return try device.makeRenderPipelineState(descriptor: about)
    } catch {
      NSLog("TurningTree: could not make the shader: \(error)")
      return nil
    }
  }

  private static let shader = """
    #include <metal_stdlib>
    using namespace metal;

    struct Pose { float2 turn; float2 lean; float4 color; float bob; };
    struct Corner { float4 position [[position]]; float2 across; };

    vertex Corner corner(uint i [[vertex_id]],
                         const device float3 *corners [[buffer(0)]],
                         constant Pose &pose [[buffer(1)]]) {
      float3 p = corners[i];
      float x = p.x * pose.turn.x + p.z * pose.turn.y;
      float depth = p.z * pose.turn.x - p.x * pose.turn.y;
      float y = p.y * pose.lean.x - depth * pose.lean.y + pose.bob;
      Corner out;
      out.position = float4(x * 2, y * 2, 0, 1);
      out.across = float2(0.5 + x, 0.5 - y);
      return out;
    }

    // The grain stays where it is while the tree turns under it.
    fragment float4 bark(Corner in [[stage_in]],
                         constant Pose &pose [[buffer(1)]],
                         texture2d<float> grain [[texture(0)]]) {
      constexpr sampler nearest(filter::nearest);
      float2 speck = grain.sample(nearest, in.across).rg;
      return float4(mix(pose.color.rgb, float3(speck.r), speck.g), 1);
    }
    """
}
