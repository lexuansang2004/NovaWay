import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/api_config.dart';
import '../services/lan_pairing.dart';
import 'api_exception.dart';

class ConfirmedTrip {
  final String id;
  final String vehicleId;
  final DateTime startedAt;
  final DateTime? endedAt;

  const ConfirmedTrip({
    required this.id,
    required this.vehicleId,
    required this.startedAt,
    this.endedAt,
  });

  bool get isActive => endedAt == null;

  factory ConfirmedTrip.fromJson(Object? json) {
    if (json is! Map<String, dynamic>) {
      throw const FormatException('Invalid trip');
    }
    final id = json['id'];
    final vehicle = json['vehicle_id'];
    final started = _instant(json['started_at']);
    final ended = _instant(json['ended_at']);
    final status = json['status'];
    if (id is! String ||
        !_uuid.hasMatch(id) ||
        vehicle is! String ||
        !_uuid.hasMatch(vehicle) ||
        started == null ||
        (status != 'active' && status != 'ended') ||
        (status == 'active' && json['ended_at'] != null) ||
        (status == 'ended' && (ended == null || ended.isBefore(started)))) {
      throw const FormatException('Invalid trip');
    }
    return ConfirmedTrip(
      id: id,
      vehicleId: vehicle,
      startedAt: started,
      endedAt: ended,
    );
  }

  static final _uuid = RegExp(r'^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$');

  static DateTime? _instant(Object? value) {
    final parsed = value is String ? DateTime.tryParse(value) : null;
    return parsed?.isUtc == true ? parsed : null;
  }
}

class ApiTripRepository {
  final http.Client? client;

  const ApiTripRepository({this.client});

  Future<ConfirmedTrip?> findActive(String vehicleId, String token) async {
    final uri = Uri.parse(
      '${ApiConfig.baseUrl}/trips',
    ).replace(queryParameters: {'vehicle_id': vehicleId});
    final body = await _request('GET', uri, token);
    final entries = body is Map<String, dynamic> ? body['trips'] : null;
    if (entries is! List) throw const FormatException('Invalid trip list');
    ConfirmedTrip? active;
    for (final entry in entries) {
      final trip = ConfirmedTrip.fromJson(entry);
      if (trip.vehicleId != vehicleId) {
        throw const FormatException('Unexpected vehicle');
      }
      if (trip.isActive) {
        if (active != null) {
          throw const FormatException('Multiple active trips');
        }
        active = trip;
      }
    }
    return active;
  }

  Future<ConfirmedTrip> refresh(ConfirmedTrip trip, String token) =>
      _matchingTrip('GET', '', trip, token);

  Future<ConfirmedTrip> end(ConfirmedTrip trip, String token) async {
    final ended = await _matchingTrip('POST', '/end', trip, token);
    if (ended.isActive) {
      throw const FormatException('Trip end was not confirmed');
    }
    return ended;
  }

  Future<ConfirmedTrip> _matchingTrip(
    String method,
    String suffix,
    ConfirmedTrip expected,
    String token,
  ) async {
    final uri = Uri.parse('${ApiConfig.baseUrl}/trips/${expected.id}$suffix');
    final trip = ConfirmedTrip.fromJson(await _request(method, uri, token));
    if (trip.id != expected.id ||
        trip.vehicleId != expected.vehicleId ||
        !trip.startedAt.isAtSameMomentAs(expected.startedAt)) {
      throw const FormatException('Unexpected trip');
    }
    return trip;
  }

  Future<Object?> _request(String method, Uri uri, String token) async {
    final connection = client ?? http.Client();
    try {
      final request = http.Request(method, uri)
        ..followRedirects = false
        ..headers['Authorization'] = 'Bearer $token'
        ..headers.addAll(LanPairing.apiHeaders(uri));
      final response = await connection
          .send(request)
          .then(http.Response.fromStream)
          .timeout(const Duration(seconds: 15));
      if (response.statusCode != 200) {
        throw ApiException(
          statusCode: response.statusCode,
          errorCode: 'TRIP_REQUEST_FAILED',
          message: 'Không xác nhận được trạng thái chuyến đi.',
        );
      }
      return jsonDecode(response.body);
    } finally {
      if (client == null) connection.close();
    }
  }
}
