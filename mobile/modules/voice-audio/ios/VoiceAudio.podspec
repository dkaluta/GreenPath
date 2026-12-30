Pod::Spec.new do |s|
  s.name           = 'VoiceAudio'
  s.version        = '1.0.0'
  s.summary        = 'Where the sound goes, and lowering other audio while guidance speaks.'
  s.author         = 'GreenPath'
  s.homepage       = 'https://greenpath.org.il'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation'

  s.source_files = '**/*.swift'
  # The sound of a tree to check ahead, copied into the app itself.
  s.resources = 'sounds/*.wav'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
