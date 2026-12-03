import CoreGraphics
import ExpoModulesCore
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// Where and when the photo was taken.
struct Geotag: Record {
  @Field var lat: Double = 0
  @Field var lng: Double = 0
  /// Metres.
  @Field var accuracyM: Double = 0
  /// Milliseconds since 1970.
  @Field var takenAt: Double = 0
}

final class PhotoFailed: GenericException<String>, @unchecked Sendable {
  override var reason: String { "Could not \(param) the photo" }
}

/// Rewrites a camera photo as a plain JPEG: sRGB, 8-bit, SDR, upright, no
/// larger than `maxSide` pixels, and with no metadata but the geotag and
/// the time it was taken (no maker notes, HDR gain maps, depth or Live
/// Photo data).
public class TreePhotoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TreePhoto")

    AsyncFunction("normalize") {
      (uri: String, maxSide: Int, quality: Double, geotag: Geotag) -> String in
      guard let input = URL(string: uri),
        let source = CGImageSourceCreateWithURL(input as CFURL, nil)
      else { throw PhotoFailed("open") }

      // Downsampled, turned upright, and decoded as SDR.
      let decodeOptions: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: maxSide,
        kCGImageSourceShouldCacheImmediately: true,
      ]
      guard
        let decoded = CGImageSourceCreateThumbnailAtIndex(
          source, 0, decodeOptions as CFDictionary)
      else { throw PhotoFailed("decode") }

      // Drawn into an 8-bit sRGB canvas: wide colour (Display P3) is
      // converted, anything brighter than SDR white is clipped.
      let width = decoded.width
      let height = decoded.height
      guard let srgb = CGColorSpace(name: CGColorSpace.sRGB),
        let context = CGContext(
          data: nil, width: width, height: height, bitsPerComponent: 8,
          bytesPerRow: 0, space: srgb,
          bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      else { throw PhotoFailed("draw") }
      context.interpolationQuality = .high
      context.draw(decoded, in: CGRect(x: 0, y: 0, width: width, height: height))
      guard let image = context.makeImage() else { throw PhotoFailed("draw") }

      let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("TreePhoto", isDirectory: true)
      try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      let output = folder.appendingPathComponent("\(UUID().uuidString).jpg")
      guard
        let destination = CGImageDestinationCreateWithURL(
          output as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
      else { throw PhotoFailed("save") }

      let taken = Date(timeIntervalSince1970: geotag.takenAt / 1000)
      let properties: [CFString: Any] = [
        kCGImageDestinationLossyCompressionQuality: quality,
        kCGImagePropertyOrientation: 1,
        kCGImagePropertyGPSDictionary: gps(geotag, at: taken),
        kCGImagePropertyExifDictionary: exif(at: taken),
      ]
      CGImageDestinationAddImage(destination, image, properties as CFDictionary)
      guard CGImageDestinationFinalize(destination) else { throw PhotoFailed("save") }
      return output.absoluteString
    }
  }
}

private func formatter(_ format: String, _ zone: TimeZone) -> DateFormatter {
  let formatter = DateFormatter()
  formatter.locale = Locale(identifier: "en_US_POSIX")
  formatter.calendar = Calendar(identifier: .gregorian)
  formatter.timeZone = zone
  formatter.dateFormat = format
  return formatter
}

private func gps(_ geotag: Geotag, at date: Date) -> [CFString: Any] {
  let utc = TimeZone(identifier: "UTC")!
  return [
    kCGImagePropertyGPSVersion: [2, 3, 0, 0],
    kCGImagePropertyGPSLatitude: abs(geotag.lat),
    kCGImagePropertyGPSLatitudeRef: geotag.lat >= 0 ? "N" : "S",
    kCGImagePropertyGPSLongitude: abs(geotag.lng),
    kCGImagePropertyGPSLongitudeRef: geotag.lng >= 0 ? "E" : "W",
    kCGImagePropertyGPSHPositioningError: geotag.accuracyM,
    kCGImagePropertyGPSDateStamp: formatter("yyyy:MM:dd", utc).string(from: date),
    kCGImagePropertyGPSTimeStamp: formatter("HH:mm:ss", utc).string(from: date),
  ]
}

private func exif(at date: Date) -> [CFString: Any] {
  let zone = TimeZone.current
  let seconds = zone.secondsFromGMT(for: date)
  let offset = String(
    format: "%@%02d:%02d", seconds < 0 ? "-" : "+", abs(seconds) / 3600,
    abs(seconds) % 3600 / 60)
  return [
    kCGImagePropertyExifDateTimeOriginal: formatter("yyyy:MM:dd HH:mm:ss", zone).string(
      from: date),
    kCGImagePropertyExifOffsetTimeOriginal: offset,
  ]
}
