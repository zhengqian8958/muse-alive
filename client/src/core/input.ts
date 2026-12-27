// Whether the microphone can be used on this screen.
//
// On Muse, the Android app opens the space in a WebView, where the microphone
// works. The desktop app and the web open it inside an iframe that is given no
// microphone, so getUserMedia fails with "Invalid security origin" and no
// permission dialog appears. Nothing inside the space can change that, so on
// such a screen the skin offers only the text field: the user types, and the
// character still answers aloud.

export type MicSupport = { usable: boolean; reason: string | null };

export function micSupport(): MicSupport {
  if (!window.isSecureContext) return { usable: false, reason: "当前页面不是安全连接" };
  if (!navigator.mediaDevices?.getUserMedia) return { usable: false, reason: "当前页面没有麦克风功能" };
  const policy = (document as unknown as { featurePolicy?: { allowsFeature?: (n: string) => boolean } }).featurePolicy;
  if (policy?.allowsFeature) {
    return policy.allowsFeature("microphone")
      ? { usable: true, reason: null }
      : { usable: false, reason: "当前页面没有麦克风权限" };
  }
  // Without featurePolicy (Safari), an iframe is taken as one without a microphone.
  if (window.self !== window.top) return { usable: false, reason: "页面在框架中打开" };
  return { usable: true, reason: null };
}
