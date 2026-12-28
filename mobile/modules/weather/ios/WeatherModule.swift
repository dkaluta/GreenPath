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

/// WeatherKit's attribution, as Apple asks it shown wherever its weather is
/// credited: the combined mark (Apple's logo and "Weather" in the phone's
/// language) and the page of its data sources.
struct Mark: Record {
  /// The mark for light backgrounds, a PNG.
  @Field var lightMark: String = ""
  @Field var darkMark: String = ""
  @Field var legalPage: String = ""
  /// "Apple Weather".
  @Field var serviceName: String = ""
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

    AsyncFunction("attribution") { () -> Mark in
      let attribution = try await WeatherService.shared.attribution
      let mark = Mark()
      mark.lightMark = attribution.combinedMarkLightURL.absoluteString
      mark.darkMark = attribution.combinedMarkDarkURL.absoluteString
      mark.legalPage = attribution.legalPageURL.absoluteString
      mark.serviceName = attribution.serviceName
      return mark
    }
  }
}
