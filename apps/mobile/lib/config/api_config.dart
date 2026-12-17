import 'package:flutter/foundation.dart';

// localhost default. Android emulator needs
// --dart-define=API_BASE_URL=http://10.0.2.2:3000/api instead of localhost.
// R2-4: maplibre_gl only supports android/ios/web (no Windows), so the real
// device/browser verification target for this app is now `flutter run -d
// chrome` — see docs/roadmap/OPEN_ITEMS_AFTER_MVP.md §7.
class ApiConfig {
  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000/api',
  );

  // Socket.IO connects to the bare host, not the REST /api prefix.
  static const String socketBaseUrl = String.fromEnvironment(
    'SOCKET_BASE_URL',
    defaultValue: 'http://localhost:3000',
  );

  // R2-4 — Protomaps remains the default provider for the trip map.
  static const String protomapsApiKey = String.fromEnvironment(
    'PROTOMAPS_API_KEY',
  );
  static const bool _simulatorMapPreview = bool.fromEnvironment(
    'NOVAWAY_SIMULATOR_MAP_PREVIEW',
  );

  static String? get tripMapStyleUrl {
    if (kDebugMode && _simulatorMapPreview) {
      return 'https://tiles.openfreemap.org/styles/liberty';
    }
    if (protomapsApiKey.isEmpty) return null;
    return Uri.https('api.protomaps.com', '/styles/v5/dark/en.json', {
      'key': protomapsApiKey,
    }).toString();
  }
}
