Pod::Spec.new do |s|
  s.name           = 'Weather'
  s.version        = '1.0.0'
  s.summary        = 'The weather now, from WeatherKit on the device.'
  s.author         = 'GreenPath'
  s.homepage       = 'https://greenpath.org.il'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WeatherKit', 'CoreLocation'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
