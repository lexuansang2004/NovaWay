import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../config/api_config.dart';
import '../repositories/api_exception.dart';

class LanPairing {
  LanPairing(this.origin);

  static const enabled =
      kDebugMode && bool.fromEnvironment('NOVAWAY_LAN_PAIRING');
  static final _configured = _fromConfig();

  static LanPairing get session =>
      _configured ??
      (throw const ApiException(
        statusCode: 0,
        errorCode: 'LAN_CONFIGURATION',
        message: 'Cần URL HTTPS của Lenovo cho cả API và Socket.IO.',
      ));

  final Uri origin;
  String? _cookie;

  static LanPairing? _fromConfig() {
    if (!enabled) return null;
    final api = Uri.tryParse(ApiConfig.baseUrl);
    final socket = Uri.tryParse(ApiConfig.socketBaseUrl);
    if (api == null ||
        socket == null ||
        api.scheme != 'https' ||
        socket.scheme != 'https' ||
        api.host.isEmpty ||
        socket.host.isEmpty ||
        api.userInfo.isNotEmpty ||
        socket.userInfo.isNotEmpty ||
        api.origin != socket.origin) {
      return null;
    }
    return LanPairing(Uri.parse(api.origin));
  }

  static Map<String, String> apiHeaders(Uri uri) =>
      _configured?.headersFor(uri) ?? const {};

  static Map<String, String> socketHeaders(Uri uri) =>
      _configured?.headersFor(uri, socket: true) ?? const {};

  Map<String, String> headersFor(Uri uri, {bool socket = false}) {
    final cookie = _cookie;
    if (cookie == null ||
        uri.scheme != 'https' ||
        uri.host != origin.host ||
        uri.port != origin.port ||
        uri.userInfo.isNotEmpty) {
      return const {};
    }
    return {'Cookie': cookie, if (socket) 'Origin': origin.origin};
  }

  Future<void> pair(String code, {http.Client? client}) async {
    _cookie = null;
    if (origin.scheme != 'https' ||
        origin.host.isEmpty ||
        origin.userInfo.isNotEmpty) {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'LAN_CONFIGURATION',
        message: 'Địa chỉ ghép nối Lenovo phải dùng HTTPS.',
      );
    }
    if (!RegExp(r'^[a-f0-9]{12}$').hasMatch(code)) {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'LAN_CODE_INVALID',
        message: 'Mã ghép nối cần đúng 12 ký tự như trên Lenovo.',
      );
    }
    final transport = client ?? http.Client();
    try {
      final request = http.Request('POST', origin.resolve('/_pair'))
        ..followRedirects = false
        ..bodyFields = {'code': code};
      final response = await transport
          .send(request)
          .timeout(const Duration(seconds: 10));
      await response.stream.drain<void>().timeout(const Duration(seconds: 10));
      final match = RegExp(
        r'^(__Host-novaway-phone=[A-Za-z0-9_-]+)(?:;|$)',
      ).firstMatch(response.headers['set-cookie'] ?? '');
      if (response.statusCode != 303 ||
          response.headers['location'] != '/login' ||
          match == null) {
        final status = response.statusCode;
        throw ApiException(
          statusCode: status,
          errorCode: 'LAN_PAIR_FAILED',
          message: status == 429
              ? 'Phiên ghép nối đã đóng. Lấy mã mới trên Lenovo.'
              : 'Ghép nối bị từ chối. Kiểm tra mã hiện trên Lenovo.',
        );
      }
      _cookie = match.group(1);
    } on TimeoutException {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'LAN_TIMEOUT',
        message:
            'Không nhận được phản hồi từ Lenovo. Kiểm tra Wi-Fi và quyền Mạng cục bộ.',
      );
    } on http.ClientException {
      throw const ApiException(
        statusCode: 0,
        errorCode: 'LAN_UNREACHABLE',
        message:
            'Không kết nối HTTPS với Lenovo. Kiểm tra Wi-Fi, quyền Mạng cục bộ và chứng chỉ.',
      );
    } finally {
      if (client == null) transport.close();
    }
  }
}
