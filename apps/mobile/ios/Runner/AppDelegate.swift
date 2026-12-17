import AVFoundation
import CoreImage
import Flutter
import LocalAuthentication
import QuartzCore
import Security
import UIKit
import Vision
import Speech
import CoreLocation
import WebKit

@main
@objc class AppDelegate: FlutterAppDelegate {
  private let vehiclePhoto = VehiclePhotoPicker()

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)
    registrar(forPlugin: "NovaWayWebSurface")?.register(
      NovaWayWebViewFactory(), withId: "novaway/web_app"
    )
    if let controller = window?.rootViewController as? FlutterViewController {
      let channel = FlutterMethodChannel(
        name: "novaway/vehicle_photo", binaryMessenger: controller.binaryMessenger
      )
      channel.setMethodCallHandler { [weak controller, vehiclePhoto = self.vehiclePhoto] call, result in
        switch call.method {
        case "isAvailable":
          result(vehiclePhoto.isAvailable)
        case "capture":
          guard let controller = controller, let type = call.arguments as? String,
            type == "motorbike" || type == "car" else {
            result(FlutterError(code: "invalid_capture", message: nil, details: nil))
            return
          }
          vehiclePhoto.capture(type: type, from: controller, result: result)
        default:
          result(FlutterMethodNotImplemented)
        }
      }
    }
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

private final class NovaWayWebViewFactory: NSObject, FlutterPlatformViewFactory {
  func createArgsCodec() -> FlutterMessageCodec & NSObjectProtocol {
    FlutterStandardMessageCodec.sharedInstance()
  }

  func create(withFrame frame: CGRect, viewIdentifier viewId: Int64,
    arguments args: Any?) -> FlutterPlatformView {
    NovaWayWebView(frame: frame, address: args as? String)
  }
}

private final class NovaWayRouteIntro: UIView {
  static let background = UIColor(red: 0.02, green: 0.03, blue: 0.08, alpha: 1)
  private static let travelDuration: CFTimeInterval = 0.84

  private let atmosphere = CAGradientLayer()
  private let grid = CAShapeLayer()
  private let track = CAShapeLayer()
  private let glow = CAShapeLayer()
  private let line = CAShapeLayer()
  private let destination = CAShapeLayer()
  private let marker = CALayer()
  private let heading = UILabel()
  private let status = UILabel()
  private var drawingSize = CGSize.zero
  private var shouldAnimate = false
  private var requestedAt: CFTimeInterval = 0
  private var startedAt: CFTimeInterval?

  init() {
    super.init(frame: .zero)
    backgroundColor = Self.background
    clipsToBounds = true

    atmosphere.colors = [Self.background.cgColor, UIColor(red: 0.045, green: 0.13, blue: 0.24, alpha: 1).cgColor,
      Self.background.cgColor]
    atmosphere.locations = [0, 0.52, 1]
    layer.addSublayer(atmosphere)

    let cyan = UIColor(red: 0.25, green: 0.91, blue: 1, alpha: 1)
    for shape in [grid, track, glow, line, destination] {
      shape.fillColor = nil
      shape.lineCap = .round
      layer.addSublayer(shape)
    }
    grid.strokeColor = cyan.withAlphaComponent(0.09).cgColor
    grid.lineWidth = 1
    track.strokeColor = cyan.withAlphaComponent(0.20).cgColor
    track.lineWidth = 1.2
    glow.strokeColor = cyan.withAlphaComponent(0.22).cgColor
    glow.lineWidth = 7
    line.strokeColor = cyan.cgColor
    line.lineWidth = 2.5
    line.shadowColor = cyan.cgColor
    line.shadowOpacity = 0.8
    line.shadowRadius = 7
    line.shadowOffset = .zero
    destination.strokeColor = cyan.withAlphaComponent(0.38).cgColor
    destination.lineWidth = 1

    marker.bounds = CGRect(x: 0, y: 0, width: 8, height: 8)
    marker.cornerRadius = 4
    marker.backgroundColor = UIColor.white.cgColor
    marker.shadowColor = cyan.cgColor
    marker.shadowOpacity = 1
    marker.shadowRadius = 9
    marker.shadowOffset = .zero
    marker.shadowPath = UIBezierPath(ovalIn: marker.bounds).cgPath
    layer.addSublayer(marker)

    heading.text = "NovaWay"
    heading.font = .systemFont(ofSize: 36, weight: .semibold)
    heading.textColor = .white
    heading.textAlignment = .center
    status.text = "Đang mở NovaWay…"
    status.font = .preferredFont(forTextStyle: .subheadline)
    status.adjustsFontForContentSizeCategory = true
    status.numberOfLines = 0
    status.textColor = UIColor(white: 0.86, alpha: 1)
    status.textAlignment = .center
    addSubview(heading)
    addSubview(status)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

  func restart() {
    stop()
    requestedAt = CACurrentMediaTime()
    startedAt = nil
    shouldAnimate = !UIAccessibility.isReduceMotionEnabled
    setNeedsLayout()
  }

  var remainingTime: TimeInterval {
    guard !UIAccessibility.isReduceMotionEnabled else { return 0 }
    return max(0, Self.travelDuration - (CACurrentMediaTime() - (startedAt ?? requestedAt)))
  }

  func stop() {
    shouldAnimate = false
    for animatedLayer in [glow as CALayer, line as CALayer, marker] {
      animatedLayer.removeAllAnimations()
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil { setNeedsLayout() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let w = bounds.width
    let h = bounds.height
    guard w > 1, h > 1 else { return }

    let origin = CGPoint(x: w * 0.055, y: h * 0.63)
    let end = CGPoint(x: w * 0.935, y: h * 0.36)
    let route = UIBezierPath()
    route.move(to: origin)
    route.addCurve(to: end, controlPoint1: CGPoint(x: w * 0.36, y: h * 0.56),
      controlPoint2: CGPoint(x: w * 0.49, y: h * 0.38))

    if drawingSize != bounds.size {
      if startedAt != nil { stop() }
      drawingSize = bounds.size
      let gridPath = UIBezierPath()
      let spacing: CGFloat = 53
      for x in stride(from: w / 2 - ceil(w / (2 * spacing)) * spacing, through: w, by: spacing) {
        gridPath.move(to: CGPoint(x: x, y: 0))
        gridPath.addLine(to: CGPoint(x: x, y: h))
      }
      for y in stride(from: h / 2 - ceil(h / (2 * spacing)) * spacing, through: h, by: spacing) {
        gridPath.move(to: CGPoint(x: 0, y: y))
        gridPath.addLine(to: CGPoint(x: w, y: y))
      }
      let ring = UIBezierPath(ovalIn: CGRect(x: end.x - 12, y: end.y - 12, width: 24, height: 24))

      CATransaction.begin()
      CATransaction.setDisableActions(true)
      atmosphere.frame = bounds
      for shape in [grid, track, glow, line, destination] { shape.frame = bounds }
      grid.path = gridPath.cgPath
      for shape in [track, glow, line] { shape.path = route.cgPath }
      destination.path = ring.cgPath
      marker.position = end
      CATransaction.commit()
    }
    heading.frame = CGRect(x: 16, y: h * 0.27 - 25, width: w - 32, height: 50)
    let statusSize = status.sizeThatFits(CGSize(width: w - 32, height: h))
    status.frame = CGRect(x: 16, y: h * 0.73, width: w - 32, height: statusSize.height)

    guard shouldAnimate, window != nil else { return }
    shouldAnimate = false
    if UIAccessibility.isReduceMotionEnabled { return }
    startedAt = CACurrentMediaTime()
    let trace = CABasicAnimation(keyPath: "strokeEnd")
    trace.fromValue = 0
    trace.toValue = 1
    trace.duration = Self.travelDuration
    trace.timingFunction = CAMediaTimingFunction(name: .linear)
    glow.add(trace, forKey: "route")
    line.add(trace, forKey: "route")

    let travel = CAKeyframeAnimation(keyPath: "position")
    travel.path = route.cgPath
    travel.calculationMode = .paced
    travel.duration = Self.travelDuration
    marker.add(travel, forKey: "route")
  }

}

private final class NovaWayWebView: NSObject, FlutterPlatformView, WKNavigationDelegate,
  WKUIDelegate {
  private let container: UIView
  private let webView: WKWebView
  private let startURL: URL?
  private var locationBridge: AnyObject?
  private var assistantSpeech: AnyObject?
  private let status = UILabel()
  private let retry = UIButton(type: .system)
  private let notice = UIStackView()
  private let intro = NovaWayRouteIntro()
  private var revealWork: DispatchWorkItem?
  private var startupNavigation: WKNavigation?
  private var startupCycle = 0
  private var downloadHandlers: [ObjectIdentifier: AnyObject] = [:]

  init(frame: CGRect, address: String?) {
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .default()
    configuration.allowsInlineMediaPlayback = true
    configuration.mediaTypesRequiringUserActionForPlayback = []
    container = UIView(frame: frame)
    webView = WKWebView(frame: container.bounds, configuration: configuration)
    let url = address.flatMap { URL(string: $0) }
    if let url = url, url.scheme == "https", let host = url.host, !host.isEmpty,
      url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
      url.path.isEmpty || url.path == "/" {
      startURL = url
    } else {
      startURL = nil
    }
    super.init()
    let background = NovaWayRouteIntro.background
    container.backgroundColor = background
    webView.backgroundColor = background
    webView.isOpaque = false
    webView.scrollView.contentInsetAdjustmentBehavior = .never
    webView.allowsBackForwardNavigationGestures = true
    webView.navigationDelegate = self
    webView.uiDelegate = self
    webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    container.addSubview(webView)
    if #available(iOS 14.0, *) { locationBridge = NovaWayLocationBridge.attach(to: webView, address: startURL) }
    if #available(iOS 14.0, *) {
      assistantSpeech = NovaWayAssistantSpeech.attach(to: webView, address: startURL)
    }
    if #available(iOS 14.0, *), let url = startURL, let host = url.host, host == "novaway-4g-production.up.railway.app",
      (url.port ?? 443) == 443 {
      NovaWaySignInVault.attach(to: webView, host: host)
    }
    #if DEBUG
    if #available(iOS 16.4, *) { webView.isInspectable = true }
    #endif

    status.textColor = .white
    status.textAlignment = .center
    status.numberOfLines = 0
    retry.setTitle("Thử lại", for: .normal)
    retry.tintColor = .systemCyan
    retry.addTarget(self, action: #selector(loadApp), for: .touchUpInside)
    notice.axis = .vertical
    notice.alignment = .center
    notice.spacing = 12
    notice.translatesAutoresizingMaskIntoConstraints = false
    notice.addArrangedSubview(status)
    notice.addArrangedSubview(retry)
    container.addSubview(notice)
    intro.frame = container.bounds
    intro.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    intro.isHidden = true
    container.addSubview(intro)
    NSLayoutConstraint.activate([
      notice.centerXAnchor.constraint(equalTo: container.centerXAnchor),
      notice.centerYAnchor.constraint(equalTo: container.centerYAnchor),
      notice.widthAnchor.constraint(lessThanOrEqualTo: container.widthAnchor, constant: -40),
    ])
    loadApp()
  }

  func view() -> UIView { container }

  @objc private func loadApp() {
    finishIntroImmediately()
    notice.isHidden = true
    retry.isHidden = true
    webView.isHidden = true
    guard let startURL = startURL else {
      notice.isHidden = false
      status.text = "Cấu hình NovaWay cần địa chỉ HTTPS của máy chủ."
      return
    }
    intro.isHidden = false
    intro.restart()
    startupNavigation = webView.load(URLRequest(url: startURL, timeoutInterval: 20))
    if startupNavigation == nil { showLoadError() }
  }

  private func finishIntroImmediately() {
    startupCycle += 1
    revealWork?.cancel()
    revealWork = nil
    startupNavigation = nil
    intro.layer.removeAllAnimations()
    intro.stop()
    intro.isHidden = true
    intro.isUserInteractionEnabled = true
    intro.alpha = 1
  }

  private func showLoadError() {
    finishIntroImmediately()
    webView.isHidden = true
    notice.isHidden = false
    status.text = "Không tải được NovaWay. Hãy kiểm tra kết nối và thử lại."
    UIAccessibility.post(notification: .announcement, argument: status.text)
    retry.isHidden = false
  }

  private func isNovaWay(_ url: URL) -> Bool {
    guard let startURL = startURL else { return false }
    return url.scheme == "https" && url.user == nil && url.password == nil
      && url.host?.lowercased() == startURL.host?.lowercased()
      && (url.port ?? 443) == (startURL.port ?? 443)
  }

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    let fromNovaWay = action.sourceFrame.isMainFrame
      && action.sourceFrame.request.url.map(isNovaWay) == true
    if #available(iOS 14.5, *), fromNovaWay, action.shouldPerformDownload {
      let blobOrigin = url.scheme == "blob"
        ? URL(string: String(url.absoluteString.dropFirst(5))) : nil
      if isNovaWay(url) || blobOrigin.map(isNovaWay) == true {
        decisionHandler(.download)
        return
      }
    }
    if isNovaWay(url) {
      if action.targetFrame == nil {
        decisionHandler(.cancel)
        webView.load(action.request)
      } else {
        decisionHandler(.allow)
      }
      return
    }
    decisionHandler(.cancel)
    guard fromNovaWay,
      action.navigationType == .linkActivated || action.targetFrame == nil,
      let scheme = url.scheme, ["https", "tel", "sms", "mailto"].contains(scheme) else {
      return
    }
    UIApplication.shared.open(url)
  }

  @available(iOS 14.5, *)
  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction,
    didBecome download: WKDownload) {
    let id = ObjectIdentifier(download)
    let handler = NovaWayWebDownload(presenter: { [weak self] in
      var responder: UIResponder? = self?.container
      while let candidate = responder {
        if let controller = candidate as? UIViewController { return controller }
        responder = candidate.next
      }
      return nil
    }, finished: { [weak self] in
      self?.downloadHandlers.removeValue(forKey: id)
    })
    downloadHandlers[id] = handler
    download.delegate = handler
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    if #available(iOS 14.0, *) { (locationBridge as? NovaWayLocationBridge)?.resetPage() }
    if #available(iOS 14.0, *) { (assistantSpeech as? NovaWayAssistantSpeech)?.cancel() }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard let startupNavigation = startupNavigation, navigation === startupNavigation else { return }
    self.startupNavigation = nil
    let cycle = startupCycle
    let reveal = DispatchWorkItem { [weak self] in
      guard let self = self, self.startupCycle == cycle else { return }
      self.revealWork = nil
      self.webView.isHidden = false
      guard !UIAccessibility.isReduceMotionEnabled else {
        self.finishIntroImmediately()
        return
      }
      self.intro.isUserInteractionEnabled = false
      UIView.animate(withDuration: 0.16, delay: 0, options: .curveEaseOut, animations: {
        self.intro.alpha = 0
      }, completion: { [weak self] _ in
        guard let self = self, self.startupCycle == cycle else { return }
        self.finishIntroImmediately()
      })
    }
    revealWork = reveal
    DispatchQueue.main.asyncAfter(deadline: .now() + intro.remainingTime, execute: reveal)
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    if (error as NSError).code != NSURLErrorCancelled { showLoadError() }
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error) {
    if (error as NSError).code != NSURLErrorCancelled { showLoadError() }
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    if #available(iOS 14.0, *) { (locationBridge as? NovaWayLocationBridge)?.resetPage() }
    if #available(iOS 14.0, *) { (assistantSpeech as? NovaWayAssistantSpeech)?.cancel() }
    showLoadError()
  }

  @available(iOS 15.0, *)
  func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
    initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
    decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    guard type == .camera && isNovaWay(origin, frame) else {
      decisionHandler(.deny)
      return
    }
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized:
      decisionHandler(.grant)
    case .notDetermined:
      decisionHandler(.prompt)
    case .denied, .restricted:
      decisionHandler(.deny)
    @unknown default:
      decisionHandler(.deny)
    }
  }

  @available(iOS 15.0, *)
  func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin,
    initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    decisionHandler(isNovaWay(origin, frame) ? .prompt : .deny)
  }

  private func isNovaWay(_ origin: WKSecurityOrigin, _ frame: WKFrameInfo) -> Bool {
    guard let startURL = startURL, frame.isMainFrame else { return false }
    return origin.protocol == "https" && origin.host.lowercased() == startURL.host?.lowercased()
      && (origin.port == 0 ? 443 : origin.port) == (startURL.port ?? 443)
  }
}

@available(iOS 14.0, *)
private final class NovaWaySignInVault: NSObject, WKScriptMessageHandlerWithReply {
  private static let channel = "novaWaySignIn"
  private static let emailKey = "NovaWay.savedSignIn.email"
  private static let installedKey = "NovaWay.savedSignIn.installed"
  private static let item: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "app.novaway.railway.signin",
    kSecAttrAccount as String: "remembered",
  ]

  private struct Credentials: Codable {
    let email: String
    let password: String
  }

  private weak var webView: WKWebView?
  private let host: String
  private let defaults = UserDefaults.standard
  private var unlocking = false

  private init(webView: WKWebView, host: String) {
    self.webView = webView
    self.host = host
  }

  static func attach(to webView: WKWebView, host: String) {
    let vault = NovaWaySignInVault(webView: webView, host: host)
    let controller = webView.configuration.userContentController
    controller.addScriptMessageHandler(vault, contentWorld: .page, name: channel)
    let launch = UUID().uuidString
    let setup = """
    if (location.protocol === 'https:' && location.hostname === '\(host)') {
      const launchKey = 'novaway_native_launch';
      if (sessionStorage.getItem(launchKey) !== '\(launch)') {
        sessionStorage.removeItem('novaway_web_token');
        sessionStorage.setItem(launchKey, '\(launch)');
      }
    }
    """
    controller.addUserScript(WKUserScript(source: setup, injectionTime: .atDocumentStart, forMainFrameOnly: true))
  }

  private var loginIsOpen: Bool {
    guard let url = webView?.url else { return false }
    return url.scheme == "https" && url.host == host && (url.port ?? 443) == 443 && url.path == "/login"
  }

  private func faceID() -> LAContext? {
    let context = LAContext()
    context.localizedFallbackTitle = ""
    context.localizedReason = "Mở khóa tài khoản NovaWay đã lưu."
    guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil),
      context.biometryType == .faceID else { return nil }
    return context
  }

  private func remove() -> Bool {
    let status = SecItemDelete(Self.item as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { return false }
    defaults.removeObject(forKey: Self.emailKey)
    return true
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void) {
    let origin = message.frameInfo.securityOrigin
    guard message.name == Self.channel, message.frameInfo.isMainFrame, origin.protocol == "https",
      origin.host == host, origin.port == 0 || origin.port == 443, loginIsOpen,
      let payload = message.body as? [String: Any], let action = payload["action"] as? String else {
      replyHandler(nil, "NovaWay sign-in unavailable")
      return
    }
    if !defaults.bool(forKey: Self.installedKey) {
      guard remove() else { replyHandler(["available": false], nil); return }
      defaults.set(true, forKey: Self.installedKey)
    }
    switch action {
    case "status":
      var status: [String: Any] = ["available": faceID() != nil]
      if let email = defaults.string(forKey: Self.emailKey) { status["email"] = email }
      replyHandler(status, nil)
    case "save":
      guard faceID() != nil, let email = payload["email"] as? String, (3...254).contains(email.utf8.count),
        let password = payload["password"] as? String, (1...512).contains(password.utf8.count),
        let data = try? JSONEncoder().encode(Credentials(email: email, password: password)),
        let control = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly,
          .biometryCurrentSet, nil), remove() else {
        replyHandler(["saved": false], nil)
        return
      }
      var item = Self.item
      item[kSecAttrAccessControl as String] = control
      item[kSecValueData as String] = data
      let saved = SecItemAdd(item as CFDictionary, nil) == errSecSuccess
      if saved { defaults.set(email, forKey: Self.emailKey) }
      replyHandler(["saved": saved], nil)
    case "read":
      guard !unlocking, defaults.string(forKey: Self.emailKey) != nil, let context = faceID() else {
        replyHandler([String: String](), nil)
        return
      }
      unlocking = true
      var match = Self.item
      match[kSecUseAuthenticationContext as String] = context
      match[kSecReturnData as String] = true
      let query = match as CFDictionary
      DispatchQueue.global(qos: .userInitiated).async { [weak self] in
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query, &result)
        let credentials = (result as? Data).flatMap { try? JSONDecoder().decode(Credentials.self, from: $0) }
        DispatchQueue.main.async {
          self?.unlocking = false
          if status == errSecSuccess, self?.loginIsOpen == true, let credentials = credentials {
            replyHandler(["email": credentials.email, "password": credentials.password], nil)
          } else {
            replyHandler([String: String](), nil)
          }
        }
      }
    case "remove":
      if remove() { replyHandler(["saved": false], nil) }
      else { replyHandler(nil, "NovaWay could not remove saved sign-in") }
    default:
      replyHandler(nil, "Unknown NovaWay sign-in action")
    }
  }
}

@available(iOS 14.5, *)
private final class NovaWayWebDownload: NSObject, WKDownloadDelegate {
  private let presenter: () -> UIViewController?
  private let finished: () -> Void
  private var file: URL?

  init(presenter: @escaping () -> UIViewController?, finished: @escaping () -> Void) {
    self.presenter = presenter
    self.finished = finished
  }

  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
    suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let name = URL(fileURLWithPath: suggestedFilename).lastPathComponent
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
      let target = directory.appendingPathComponent(name.isEmpty || name == "." || name == ".."
        ? "NovaWay" : String(name.prefix(120)))
      file = target
      completionHandler(target)
    } catch {
      completionHandler(nil)
      finished()
    }
  }

  func downloadDidFinish(_ download: WKDownload) {
    guard let file = file, let controller = presenter(), controller.presentedViewController == nil else {
      cleanUp()
      return
    }
    let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
    share.popoverPresentationController?.sourceView = controller.view
    share.popoverPresentationController?.sourceRect = controller.view.bounds
    share.completionWithItemsHandler = { _, _, _, _ in self.cleanUp() }
    controller.present(share, animated: true)
  }

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    cleanUp()
  }

  private func cleanUp() {
    if let file = file { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
    finished()
  }
}

private final class VehiclePhotoPicker: NSObject, UIImagePickerControllerDelegate,
  UINavigationControllerDelegate {
  private var pending: FlutterResult?
  private var vehicleType: String?

  var isAvailable: Bool {
    guard #available(iOS 17.0, *) else { return false }
    return UIImagePickerController.isSourceTypeAvailable(.camera)
      && UIImagePickerController.isCameraDeviceAvailable(.rear)
  }

  func capture(type: String, from controller: UIViewController, result: @escaping FlutterResult) {
    guard isAvailable, pending == nil, controller.presentedViewController == nil else {
      result(error("camera_unavailable"))
      return
    }
    pending = result
    vehicleType = type
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized:
      present(from: controller)
    case .notDetermined:
      AVCaptureDevice.requestAccess(for: .video) { granted in
        DispatchQueue.main.async {
          if granted { self.present(from: controller) }
          else { self.finish(self.error("camera_denied")) }
        }
      }
    default:
      finish(error("camera_denied"))
    }
  }

  private func present(from controller: UIViewController) {
    guard controller.presentedViewController == nil, controller.viewIfLoaded?.window != nil else {
      finish(error("camera_unavailable"))
      return
    }
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.cameraDevice = .rear
    picker.delegate = self
    picker.modalPresentationStyle = .fullScreen
    controller.present(picker, animated: true)
  }

  func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
    picker.dismiss(animated: true) { self.finish(nil) }
  }

  func imagePickerController(
    _ picker: UIImagePickerController,
    didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
  ) {
    guard #available(iOS 17.0, *), let type = vehicleType,
      let image = info[.originalImage] as? UIImage else {
      picker.dismiss(animated: true) { self.finish(self.error("processing_failed")) }
      return
    }
    picker.dismiss(animated: true) {
      DispatchQueue.global(qos: .userInitiated).async {
        let result: Any = autoreleasepool {
          do {
            guard let jpeg = try self.isolate(image, type: type) else {
              return self.error("vehicle_unclear")
            }
            return FlutterStandardTypedData(bytes: jpeg)
          } catch {
            return self.error("processing_failed")
          }
        }
        DispatchQueue.main.async { self.finish(result) }
      }
    }
  }

  @available(iOS 17.0, *)
  private func isolate(_ image: UIImage, type: String) throws -> Data? {
    let inputSize = fitted(image.size, longestSide: 960)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let input = UIGraphicsImageRenderer(size: inputSize, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: inputSize))
    }
    guard let pixels = input.cgImage else { return nil }
    let handler = VNImageRequestHandler(cgImage: pixels, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let observation = request.results?.first, observation.allInstances.count == 1 else {
      return nil
    }
    let masked = try observation.generateMaskedImage(
      ofInstances: observation.allInstances, from: handler, croppedToInstancesExtent: true
    )
    let foreground = CIImage(cvPixelBuffer: masked)
    guard foreground.extent.width >= inputSize.width * 0.17,
      foreground.extent.height >= inputSize.height * 0.17,
      let cut = CIContext().createCGImage(foreground, from: foreground.extent) else {
      return nil
    }
    let size = fitted(foreground.extent.size, longestSide: 460)
    let canvas = CGSize(width: size.width + 24, height: size.height + 24)
    let preview = UIGraphicsImageRenderer(size: canvas, format: format).image { context in
      context.cgContext.setFillColor(UIColor(red: 0.91, green: 0.94, blue: 0.97, alpha: 1).cgColor)
      context.cgContext.fill(CGRect(origin: .zero, size: canvas))
      UIImage(cgImage: cut).draw(in: CGRect(origin: CGPoint(x: 12, y: 12), size: size))
    }
    guard let previewPixels = preview.cgImage else { return nil }
    let classify = VNClassifyImageRequest()
    try VNImageRequestHandler(cgImage: previewPixels, options: [:]).perform([classify])
    let labels: Set<String> = type == "motorbike"
      ? ["motorcycle", "motorbike", "moped", "motor scooter", "motor_scooter", "scooter"]
      : ["car", "automobile", "sedan", "sports car", "sports_car", "suv", "convertible", "minivan"]
    let matches = classify.results?.prefix(5).contains { result in
      result.confidence >= 0.25 && result.identifier.lowercased().split(separator: ",").contains {
        labels.contains($0.trimmingCharacters(in: .whitespaces))
      }
    } ?? false
    guard matches, let jpeg = preview.jpegData(compressionQuality: 0.82),
      jpeg.count <= 179_982 else { return nil }
    return jpeg
  }

  private func fitted(_ size: CGSize, longestSide: CGFloat) -> CGSize {
    let scale = min(1, longestSide / max(size.width, size.height))
    return CGSize(width: max(1, (size.width * scale).rounded()),
                  height: max(1, (size.height * scale).rounded()))
  }

  private func finish(_ result: Any?) {
    let callback = pending
    pending = nil
    vehicleType = nil
    callback?(result)
  }

  private func error(_ code: String) -> FlutterError {
    FlutterError(code: code, message: nil, details: nil)
  }
}

// BEGIN NovaWay iOS Assistant Speech
@available(iOS 14.0, *)
private final class NovaWayAssistantSpeech: NSObject, WKScriptMessageHandlerWithReply {
  static let channel = "novaWayAssistantSpeech"
  private static let host = "novaway-4g-production.up.railway.app"
  private typealias Reply = (Any?, String?) -> Void

  private final class Recording {
    let id: UUID
    let reply: Reply
    let request = SFSpeechAudioBufferRecognitionRequest()
    let engine = AVAudioEngine()
    var task: SFSpeechRecognitionTask?
    var timeout: DispatchWorkItem?
    var input: AVAudioInputNode?
    var previousAudio: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
    var sessionActive = false
    var stopping = false

    init(id: UUID, reply: @escaping Reply) {
      self.id = id
      self.reply = reply
    }
  }

  private weak var webView: WKWebView?
  private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "vi-VN"))
  private var recording: Recording?
  private var preparing = false

  static func attach(to webView: WKWebView, address: URL?) -> NovaWayAssistantSpeech? {
    guard let address = address, address.scheme == "https", address.host == host,
      (address.port ?? 443) == 443 else { return nil }
    let bridge = NovaWayAssistantSpeech(webView: webView)
    webView.configuration.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: channel)
    return bridge
  }

  private init(webView: WKWebView) {
    self.webView = webView
    super.init()
    NotificationCenter.default.addObserver(self, selector: #selector(backgrounded),
      name: UIApplication.didEnterBackgroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(audioInterrupted(_:)),
      name: AVAudioSession.interruptionNotification, object: nil)
  }

  deinit { NotificationCenter.default.removeObserver(self) }

  private var tripIsOpen: Bool {
    guard let url = webView?.url else { return false }
    return url.scheme == "https" && url.host == Self.host && (url.port ?? 443) == 443 && url.path == "/start-trip"
  }

  private var status: String {
    guard let recognizer = recognizer, recognizer.supportsOnDeviceRecognition,
      recognizer.locale.identifier.replacingOccurrences(of: "_", with: "-").lowercased() == "vi-vn" else {
      return "native-unavailable"
    }
    let speech = SFSpeechRecognizer.authorizationStatus()
    let mic = AVCaptureDevice.authorizationStatus(for: .audio)
    if speech == .denied || speech == .restricted || mic == .denied || mic == .restricted { return "native-denied" }
    if speech == .notDetermined || mic == .notDetermined { return "native-permission" }
    return speech == .authorized && mic == .authorized ? "available" : "native-denied"
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void) {
    let origin = message.frameInfo.securityOrigin
    guard message.name == Self.channel, let webView = webView, message.webView === webView,
      message.frameInfo.isMainFrame, origin.protocol == "https", origin.host == Self.host,
      origin.port == 0 || origin.port == 443,
      let body = message.body as? [String: Any], let action = body["action"] as? String else {
      replyHandler(nil, "NovaWay speech origin unavailable")
      return
    }
    if action == "abort" || action == "stop" {
      if let id = body["id"] as? String, let current = recording, UUID(uuidString: id) == current.id {
        if action == "abort" { finish(current, ["error": "aborted"]) }
        else { stop(current) }
      }
      replyHandler(["ok": true], nil)
      return
    }
    guard tripIsOpen, UIApplication.shared.applicationState == .active else {
      replyHandler(nil, "NovaWay trip speech unavailable")
      return
    }
    switch action {
    case "status":
      replyHandler(["state": status], nil)
    case "prepare":
      prepare(replyHandler)
    case "start":
      guard let rawId = body["id"] as? String, let id = UUID(uuidString: rawId) else {
        replyHandler(nil, "NovaWay speech session unavailable")
        return
      }
      start(id: id, reply: replyHandler)
    default:
      replyHandler(nil, "NovaWay speech action unavailable")
    }
  }

  private func prepare(_ reply: @escaping Reply) {
    guard !preparing, status == "native-permission" else {
      reply(["state": status], nil)
      return
    }
    preparing = true
    if SFSpeechRecognizer.authorizationStatus() == .notDetermined {
      SFSpeechRecognizer.requestAuthorization { [weak self] authorization in
        DispatchQueue.main.async {
          guard let self = self else { reply(nil, "NovaWay speech closed"); return }
          guard authorization == .authorized, self.tripIsOpen,
            UIApplication.shared.applicationState != .background else {
            self.completePreparation(reply)
            return
          }
          self.prepareMicrophone(reply)
        }
      }
    } else {
      prepareMicrophone(reply)
    }
  }

  private func prepareMicrophone(_ reply: @escaping Reply) {
    guard AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined else {
      completePreparation(reply)
      return
    }
    AVCaptureDevice.requestAccess(for: .audio) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self = self else { reply(nil, "NovaWay speech closed"); return }
        self.completePreparation(reply)
      }
    }
  }

  private func completePreparation(_ reply: Reply) {
    preparing = false
    reply(["state": status], nil)
  }

  private func start(id: UUID, reply: @escaping Reply) {
    guard recording == nil, !preparing else { reply(["error": "audio-capture"], nil); return }
    guard status == "available", let recognizer = recognizer, recognizer.supportsOnDeviceRecognition else {
      reply(["error": "not-allowed"], nil)
      return
    }
    guard recognizer.isAvailable else { reply(["error": "recognizer-unavailable"], nil); return }
    let current = Recording(id: id, reply: reply)
    recording = current
    let request = current.request
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = false
    request.taskHint = .search
    request.contextualStrings = ["Còn bao xa", "Còn bao lâu", "Hướng rẽ", "Tốc độ hiện tại",
      "Giới hạn tốc độ", "Xe đang dùng"]
    do {
      let audio = AVAudioSession.sharedInstance()
      current.previousAudio = (audio.category, audio.mode, audio.categoryOptions)
      try audio.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers])
      try audio.setActive(true)
      current.sessionActive = true
      let input = current.engine.inputNode
      let format = input.outputFormat(forBus: 0)
      guard format.sampleRate > 0, format.channelCount > 0 else {
        finish(current, ["error": "audio-capture"])
        return
      }
      input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
        request.append(buffer)
      }
      current.input = input
      current.task = recognizer.recognitionTask(with: request) { [weak self, weak current] result, error in
        let text = result?.isFinal == true ? result?.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines) : nil
        DispatchQueue.main.async {
          guard let self = self, let current = current, self.recording === current else { return }
          if let text = text, !text.isEmpty, self.tripIsOpen, UIApplication.shared.applicationState == .active {
            self.finish(current, ["transcript": String(text.prefix(120))])
          } else if error != nil || result?.isFinal == true {
            self.finish(current, ["error": "no-speech"])
          }
        }
      }
      current.engine.prepare()
      try current.engine.start()
      schedule(current, after: 6) { bridge, session in bridge.stop(session) }
    } catch {
      finish(current, ["error": "audio-capture"])
    }
  }

  private func schedule(_ current: Recording, after delay: Double,
    operation: @escaping (NovaWayAssistantSpeech, Recording) -> Void) {
    current.timeout?.cancel()
    let work = DispatchWorkItem { [weak self, weak current] in
      guard let self = self, let current = current, self.recording === current else { return }
      operation(self, current)
    }
    current.timeout = work
    DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
  }

  private func stopCapture(_ current: Recording) {
    if current.engine.isRunning { current.engine.stop() }
    current.input?.removeTap(onBus: 0)
    current.input = nil
  }

  private func stop(_ current: Recording) {
    guard !current.stopping else { return }
    current.stopping = true
    stopCapture(current)
    current.request.endAudio()
    schedule(current, after: 2) { bridge, session in bridge.finish(session, ["error": "no-speech"]) }
  }

  private func finish(_ current: Recording, _ result: [String: String]) {
    guard recording === current else { return }
    recording = nil
    current.timeout?.cancel()
    stopCapture(current)
    if !current.stopping { current.request.endAudio() }
    current.task?.cancel()
    if let previous = current.previousAudio {
      let audio = AVAudioSession.sharedInstance()
      if current.sessionActive { try? audio.setActive(false, options: .notifyOthersOnDeactivation) }
      try? audio.setCategory(previous.0, mode: previous.1, options: previous.2)
    }
    current.reply(result, nil)
  }

  func cancel() {
    if let current = recording { finish(current, ["error": "interrupted"]) }
  }

  @objc private func backgrounded() { cancel() }

  @objc private func audioInterrupted(_ notification: Notification) {
    guard (notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ==
      AVAudioSession.InterruptionType.began.rawValue else { return }
    cancel()
  }
}
// END NovaWay iOS Assistant Speech

// BEGIN NovaWay iOS Location
private let novaWayLocationScript = #"""
(() => {
  const channel = globalThis.webkit?.messageHandlers?.novaWayLocation;
  if (!channel || globalThis.novaWayLocationResult) return;

  const pageId = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
  const requests = new Map();
  const statusRequests = new Map();
  const permissionStates = new Map(["geolocation", "camera"].map(name => {
    const entry = { state: "prompt", status: new EventTarget() };
    Object.defineProperty(entry.status, "state", { get: () => entry.state });
    return [name, entry];
  }));
  let nextId = 1;

  const send = (action, fields = {}) => channel.postMessage({ action, pageId, ...fields });
  const locationError = (code, message) => ({ code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });

  function finish(id, request) {
    requests.delete(id);
    clearTimeout(request.timer);
    send("stop", { id });
  }

  function locate(watch, success, error, options) {
    if (typeof success !== "function") throw new TypeError("A location callback is required");
    const id = nextId++;
    const request = {
      watch, success, error, startedAt: Date.now(),
      maximumAge: Math.max(Number(options?.maximumAge) || 0, 0)
    };
    requests.set(id, request);
    if (options?.timeout !== undefined && Number.isFinite(Number(options.timeout))) {
      request.timer = setTimeout(() => {
        if (!requests.has(id)) return;
        finish(id, request);
        request.error?.(locationError(3, "Đã hết thời gian chờ vị trí."));
      }, Math.max(0, Math.min(Number(options.timeout), 2147483647)));
    }
    send("start", { id, highAccuracy: Boolean(options?.enableHighAccuracy) });
    return id;
  }

  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
    getCurrentPosition: (success, error, options) => { locate(false, success, error, options); },
    watchPosition: (success, error, options) => locate(true, success, error, options),
    clearWatch: id => {
      const request = requests.get(id);
      if (request) finish(id, request);
    }
  } });

  const permissions = navigator.permissions;
  const queryOriginal = permissions?.query.bind(permissions);
  const query = descriptor => {
    const name = descriptor?.name;
    const permission = permissionStates.get(name);
    if (!permission) {
      return queryOriginal ? queryOriginal(descriptor) : Promise.reject(new TypeError("Permission state unavailable"));
    }
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        statusRequests.delete(id);
        reject(new Error("Chưa đọc được quyền trên iOS."));
      }, 2000);
      statusRequests.set(id, {
        name,
        done: () => { clearTimeout(timer); resolve(permission.status); }
      });
      send("status", { id, name });
    });
  };
  if (permissions) Object.defineProperty(permissions, "query", { configurable: true, value: query });
  else Object.defineProperty(navigator, "permissions", { configurable: true, value: { query } });

  globalThis.novaWayLocationResult = payload => {
    if (!payload || payload.pageId !== pageId) return;
    const { type, id } = payload;
    if (type === "status") {
      const permission = permissionStates.get(payload.name);
      if (!permission || !["granted", "denied", "prompt"].includes(payload.state)) return;
      const pending = statusRequests.get(id);
      if (pending && pending.name !== payload.name) return;
      const changed = permission.state !== payload.state;
      permission.state = payload.state;
      if (pending) {
        statusRequests.delete(id);
        pending.done();
      }
      if (changed) {
        const event = new Event("change");
        permission.status.dispatchEvent(event);
        if (typeof permission.status.onchange === "function") permission.status.onchange(event);
      }
      return;
    }
    const request = requests.get(id);
    if (!request) return;
    if (type === "error") {
      finish(id, request);
      request.error?.(locationError(payload.code, payload.message));
    } else if (type === "position") {
      const position = payload.position;
      if (!position || position.timestamp < request.startedAt - request.maximumAge) return;
      clearTimeout(request.timer);
      if (!request.watch) finish(id, request);
      request.success(position);
    }
  };

  send("hello");
  window.addEventListener("pageshow", event => { if (event.persisted) send("hello"); });
  window.addEventListener("pagehide", () => {
    for (const [id, request] of requests) finish(id, request);
    send("close");
  });
})();
"""#

@available(iOS 14.0, *)
private final class NovaWayLocationBridge: NSObject, WKScriptMessageHandler, CLLocationManagerDelegate {
  private static let channel = "novaWayLocation"
  private weak var webView: WKWebView?
  private let address: URL
  private let manager = CLLocationManager()
  private var pageId: String?
  private var requests: [Int: Bool] = [:]
  private var requestingPermission = false
  private var updating = false

  static func attach(to webView: WKWebView, address: URL?) -> NovaWayLocationBridge? {
    guard let address = address, address.scheme == "https",
          var origin = URLComponents(url: address, resolvingAgainstBaseURL: false) else { return nil }
    origin.path = ""
    if origin.port == 443 { origin.port = nil }
    guard let originString = origin.string,
          let json = try? JSONEncoder().encode(originString) else { return nil }

    let bridge = NovaWayLocationBridge(webView: webView, address: address)
    let trustedOrigin = String(decoding: json, as: UTF8.self)
    let script = "if (location.origin === \(trustedOrigin)) {\n\(novaWayLocationScript)\n}"
    let content = webView.configuration.userContentController
    content.add(bridge, name: channel)
    content.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    return bridge
  }

  private init(webView: WKWebView, address: URL) {
    self.webView = webView
    self.address = address
    super.init()
    manager.delegate = self
    NotificationCenter.default.addObserver(self, selector: #selector(enteredBackground),
      name: UIApplication.didEnterBackgroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(becameActive),
      name: UIApplication.didBecomeActiveNotification, object: nil)
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  func resetPage() {
    requests.removeAll()
    stopUpdates()
    pageId = nil
  }

  private var state: String {
    switch manager.authorizationStatus {
    case .authorizedAlways, .authorizedWhenInUse: return "granted"
    case .denied, .restricted: return "denied"
    case .notDetermined: return "prompt"
    @unknown default: return "prompt"
    }
  }

  private var cameraState: String {
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: return "granted"
    case .denied, .restricted: return "denied"
    case .notDetermined: return "prompt"
    @unknown default: return "prompt"
    }
  }

  private func sendPermission(_ name: String, id: Int? = nil) {
    let status: String
    switch name {
    case "camera": status = cameraState
    case "geolocation": status = state
    default: return
    }
    var payload: [String: Any] = ["type": "status", "name": name, "state": status]
    if let id = id { payload["id"] = id }
    send(payload)
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
    let origin = message.frameInfo.securityOrigin
    guard message.name == Self.channel, message.frameInfo.isMainFrame,
      origin.protocol == "https", origin.host.lowercased() == address.host?.lowercased(),
      (origin.port == 0 ? 443 : origin.port) == (address.port ?? 443),
      let data = message.body as? [String: Any], let action = data["action"] as? String,
      let page = data["pageId"] as? String, page.count == 32,
      page.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }) else { return }

    if action == "hello" {
      if pageId != page { resetPage() }
      pageId = page
      return
    }
    guard pageId == page else { return }
    if action == "close" {
      resetPage()
      return
    }
    guard let id = data["id"] as? Int, id > 0 else { return }
    switch action {
    case "status":
      if let name = data["name"] as? String { sendPermission(name, id: id) }
    case "start":
      guard UIApplication.shared.applicationState != .background else {
        sendError(id, code: 2, message: "Hãy mở lại NovaWay để dùng vị trí.")
        return
      }
      if state == "denied" {
        sendDenied(id)
        return
      }
      requests[id] = data["highAccuracy"] as? Bool ?? false
      updateLocation()
    case "stop":
      requests.removeValue(forKey: id)
      updateLocation(allowPermissionPrompt: false)
    default: break
    }
  }

  private func updateLocation(allowPermissionPrompt: Bool = true) {
    guard !requests.isEmpty, UIApplication.shared.applicationState != .background else {
      stopUpdates()
      return
    }
    if state == "granted" {
      manager.desiredAccuracy = requests.values.contains(true) ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
      if !updating {
        updating = true
        manager.startUpdatingLocation()
      }
    } else {
      stopUpdates()
      if state == "prompt", allowPermissionPrompt, !requestingPermission {
        requestingPermission = true
        manager.requestWhenInUseAuthorization()
      }
    }
  }

  private func stopUpdates() {
    guard updating else { return }
    manager.stopUpdatingLocation()
    updating = false
  }

  @objc private func enteredBackground() {
    requestingPermission = false
    let ids = Array(requests.keys)
    requests.removeAll()
    stopUpdates()
    for id in ids { sendError(id, code: 2, message: "Đã tạm dừng vị trí khi rời NovaWay.") }
  }

  @objc private func becameActive() {
    sendPermission("geolocation")
    sendPermission("camera")
    updateLocation(allowPermissionPrompt: false)
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if state != "prompt" { requestingPermission = false }
    sendPermission("geolocation")
    if state == "denied" {
      let ids = Array(requests.keys)
      requests.removeAll()
      for id in ids { sendDenied(id) }
    }
    updateLocation(allowPermissionPrompt: false)
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard updating, state == "granted", UIApplication.shared.applicationState != .background,
      let location = locations.last, location.horizontalAccuracy >= 0 else { return }
    let coords: [String: Any] = [
      "latitude": location.coordinate.latitude, "longitude": location.coordinate.longitude,
      "accuracy": location.horizontalAccuracy,
      "altitude": location.verticalAccuracy >= 0 ? location.altitude as Any : NSNull(),
      "altitudeAccuracy": location.verticalAccuracy >= 0 ? location.verticalAccuracy as Any : NSNull(),
      "heading": location.course >= 0 ? location.course as Any : NSNull(),
      "speed": location.speed >= 0 ? location.speed as Any : NSNull(),
    ]
    let position: [String: Any] = ["coords": coords, "timestamp": location.timestamp.timeIntervalSince1970 * 1000]
    for id in requests.keys { send(["type": "position", "id": id, "position": position]) }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    let code = (error as? CLError)?.code
    guard code != .locationUnknown else { return }
    let ids = Array(requests.keys)
    requests.removeAll()
    stopUpdates()
    for id in ids {
      if code == .denied { sendDenied(id) }
      else { sendError(id, code: 2, message: "Thiết bị chưa lấy được vị trí.") }
    }
  }

  private func sendDenied(_ id: Int) {
    sendError(id, code: 1, message: "Hãy cho phép NovaWay dùng vị trí trong Cài đặt iPhone.")
  }

  private func sendError(_ id: Int, code: Int, message: String) {
    send(["type": "error", "id": id, "code": code, "message": message])
  }

  private func send(_ fields: [String: Any]) {
    guard let pageId = pageId else { return }
    var payload = fields
    payload["pageId"] = pageId
    guard let data = try? JSONSerialization.data(withJSONObject: payload) else { return }
    let value = String(decoding: data, as: UTF8.self)
    webView?.evaluateJavaScript("window.novaWayLocationResult?.(\(value));", completionHandler: nil)
  }
}
// END NovaWay iOS Location
