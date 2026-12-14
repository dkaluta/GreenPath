import CoreLocation
import ExpoModulesCore
import WeatherKit

/// The weather now, as the greeting needs it.
struct Now: Record {
  /// WeatherKit's condition, as the REST API spells it: "MostlyCloudy".
  @Field var conditionCode: String = ""
  /// °C.
  @Field var temperature: Double = 0
  /// How strong the sun is now: the UV index, 0 at night.
  @Field var uvIndex: Int = 0
  /// How much of the sky is cloud, 0 to 1.
  @Field var cloudCover: Double = 0
}

/// Apple's WeatherKit on the device, for home's greeting: needs the
/// com.apple.developer.weatherkit entitlement (app.json) and WeatherKit on
/// the App ID. See docs/11-weather.markdown.
public class WeatherModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Weather")

    AsyncFunction("current") { (lat: Double, lng: Double) -> Now in
      let weather = try await WeatherService.shared.weather(
        for: CLLocation(latitude: lat, longitude: lng),
        including: .current
      )
      // "mostlyCloudy" → "MostlyCloudy", as the REST API and the server say it.
      let code = weather.condition.rawValue
      let now = Now()
      now.conditionCode = code.prefix(1).uppercased() + code.dropFirst()
      now.temperature = weather.temperature.converted(to: .celsius).value
      now.uvIndex = weather.uvIndex.value
      now.cloudCover = weather.cloudCover
      return now
    }
  }
}
