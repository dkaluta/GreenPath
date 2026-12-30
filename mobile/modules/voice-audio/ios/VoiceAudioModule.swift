import AVFoundation
import ExpoModulesCore

/// Spoken guidance's audio (src/navigation/useVoice.ts): whether the sound
/// goes to earbuds or headphones, which turns guidance on by itself, and
/// the audio session that lowers other apps' sound (music, podcasts) while
/// a turn is spoken, instead of pausing it.
///
/// expo-speech's AVSpeechSynthesizer speaks in the app's audio session
/// (`usesApplicationAudioSession`, its default), so the category set here
/// is the one it plays in.
public class VoiceAudioModule: Module {
  private var routeObserver: NSObjectProtocol?
  /// Kept while it plays: a player nobody holds stops at once.
  private var treePlayer: AVAudioPlayer?

  public func definition() -> ModuleDefinition {
    Name("VoiceAudio")

    Events("onRouteChange")

    /// True while the sound goes to wired or Bluetooth earbuds or headphones.
    Function("headphones") { () -> Bool in
      Self.headphones()
    }

    OnStartObserving {
      self.routeObserver = NotificationCenter.default.addObserver(
        forName: AVAudioSession.routeChangeNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.sendEvent("onRouteChange", ["headphones": Self.headphones()])
      }
    }

    OnStopObserving {
      if let observer = self.routeObserver {
        NotificationCenter.default.removeObserver(observer)
      }
      self.routeObserver = nil
    }

    /// Before speaking: a navigation prompt, heard through the silent
    /// switch, with other audio lowered (not paused) under it.
    AsyncFunction("duck") {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
      try session.setActive(true)
    }

    /// After speaking: other audio comes back up.
    AsyncFunction("unduck") {
      try AVAudioSession.sharedInstance().setActive(
        false,
        options: .notifyOthersOnDeactivation
      )
    }

    /// The sound of a tree to check just ahead (useTreePrompts.ts), when it
    /// is not spoken: over other apps' audio, and silent when the phone is.
    AsyncFunction("playTree") {
      guard let url = Bundle.main.url(forResource: "tree_ahead", withExtension: "wav")
      else { return }
      try AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
      let player = try AVAudioPlayer(contentsOf: url)
      self.treePlayer = player
      player.play()
    }
  }

  private static let headphonePorts: Set<AVAudioSession.Port> = [
    .headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE,
  ]

  private static func headphones() -> Bool {
    AVAudioSession.sharedInstance().currentRoute.outputs.contains {
      headphonePorts.contains($0.portType)
    }
  }
}
