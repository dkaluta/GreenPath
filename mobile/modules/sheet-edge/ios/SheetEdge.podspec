Pod::Spec.new do |s|
  s.name           = 'SheetEdge'
  s.version        = '1.0.0'
  s.summary        = 'Where a system sheet is on screen, on every frame.'
  s.author         = 'GreenPath'
  s.homepage       = 'https://greenpath.org.il'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoUI'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
