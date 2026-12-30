Pod::Spec.new do |s|
  s.name           = 'TurningTree'
  s.version        = '1.0.0'
  s.summary        = 'A 3D tree turning on its trunk, in one colour with a soil grain.'
  s.author         = 'GreenPath'
  s.homepage       = 'https://greenpath.org.il'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MetalKit'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
