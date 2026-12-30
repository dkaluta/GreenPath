package expo.modules.voiceaudio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Spoken guidance's audio (src/navigation/useVoice.ts): whether the sound
 * goes to earbuds or headphones, which turns guidance on by itself, and
 * the transient audio focus that lowers other apps' sound (music,
 * podcasts) while a turn is spoken, instead of pausing it.
 */
class VoiceAudioModule : Module() {
  private val audio: AudioManager?
    get() = appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

  private var focus: AudioFocusRequest? = null

  private val devices = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) = changed()
    override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) = changed()
  }

  private fun changed() {
    sendEvent("onRouteChange", Bundle().apply { putBoolean("headphones", headphones()) })
  }

  private fun headphones(): Boolean {
    val outputs = audio?.getDevices(AudioManager.GET_DEVICES_OUTPUTS) ?: return false
    return outputs.any { it.type in HEADPHONES }
  }

  override fun definition() = ModuleDefinition {
    Name("VoiceAudio")

    Events("onRouteChange")

    /** True while wired or Bluetooth earbuds or headphones are connected. */
    Function("headphones") { headphones() }

    OnStartObserving {
      audio?.registerAudioDeviceCallback(devices, Handler(Looper.getMainLooper()))
    }

    OnStopObserving {
      audio?.unregisterAudioDeviceCallback(devices)
    }

    /** Before speaking: other apps lower their sound ("may duck"). */
    AsyncFunction("duck") {
      val manager = audio ?: return@AsyncFunction null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
          .setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          .build()
        focus = request
        manager.requestAudioFocus(request)
      } else {
        @Suppress("DEPRECATION")
        manager.requestAudioFocus(
          null,
          AudioManager.STREAM_MUSIC,
          AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
        )
      }
    }

    /** After speaking: other apps' sound comes back up. */
    AsyncFunction("unduck") {
      val manager = audio ?: return@AsyncFunction null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focus?.let { manager.abandonAudioFocusRequest(it) }
        focus = null
      } else {
        @Suppress("DEPRECATION")
        manager.abandonAudioFocus(null)
      }
    }

    /**
     * The sound of a tree to check just ahead (useTreePrompts.ts), when it
     * is not spoken: a notification's, so it is silent when the phone is.
     */
    AsyncFunction("playTree") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      val session = audio?.generateAudioSessionId() ?: AudioManager.AUDIO_SESSION_ID_GENERATE
      MediaPlayer.create(context, R.raw.tree_ahead, attributes, session)?.apply {
        setOnCompletionListener { it.release() }
        start()
      }
      null
    }
  }

  private companion object {
    val HEADPHONES = setOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
      AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
      AudioDeviceInfo.TYPE_USB_HEADSET,
      AudioDeviceInfo.TYPE_HEARING_AID,
      AudioDeviceInfo.TYPE_BLE_HEADSET,
    )
  }
}
