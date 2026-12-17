import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/models/selectable_vehicle.dart';
import 'package:mobile/repositories/api_trip_repository.dart';
import 'package:mobile/screens/trip_cockpit_screen.dart';
import 'package:mobile/services/location_source.dart';
import 'package:mobile/session/auth_session.dart';

import 'fakes/fake_location_source.dart';
import 'fakes/fake_realtime_client.dart';

const _vehicle = SelectableVehicle(
  id: 'a1111111-1111-4111-8111-111111111111',
  type: 'motorbike',
  licensePlate: '59A-12345',
  brandModel: 'Honda SH',
  role: VehicleRole.owner,
);
const _tripId = 'b2222222-2222-4222-8222-222222222222';
const _otherId = 'c3333333-3333-4333-8333-333333333333';
final _started = DateTime.utc(2026, 1, 1);

Map<String, Object?> _trip({String id = _tripId, bool ended = false}) => {
  'id': id,
  'vehicle_id': _vehicle.id,
  'status': ended ? 'ended' : 'active',
  'started_at': _started.toIso8601String(),
  'ended_at': ended
      ? _started.add(const Duration(minutes: 5)).toIso8601String()
      : null,
};

http.Response _ok(Object body) => http.Response(jsonEncode(body), 200);

class _Scenario {
  final FakeRealtimeClient socket;
  final FakeLocationSource location;
  final List<String> requests = [];
  bool hasTrip = true;
  int listStatus = 200;
  bool ended = false;
  bool endFails = false;
  bool refreshFails = false;
  bool wrongDetail = false;
  Completer<http.Response>? listResponse;

  _Scenario({FakeRealtimeClient? socket, FakeLocationSource? location})
    : socket = socket ?? FakeRealtimeClient(),
      location = location ?? FakeLocationSource();

  Future<void> open(WidgetTester tester) async {
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    final client = MockClient((request) async {
      expect(request.headers['authorization'], 'Bearer fixture-token');
      requests.add('${request.method} ${request.url.path}');
      if (request.url.path == '/api/trips') {
        expect(request.url.queryParameters, {'vehicle_id': _vehicle.id});
        if (listResponse case final pending?) return pending.future;
        if (listStatus != 200) return http.Response('', listStatus);
        return _ok({
          'trips': hasTrip ? [_trip()] : [_trip(ended: true)],
        });
      }
      if (request.method == 'POST') {
        expect(request.url.path, '/api/trips/$_tripId/end');
        expect(request.body, isEmpty);
        expect(socket.disconnectCalled, isTrue);
        if (endFails) return http.Response('', 503);
        ended = true;
        return _ok(_trip(ended: true));
      }
      expect(request.url.path, '/api/trips/$_tripId');
      if (refreshFails) return http.Response('', 503);
      return _ok(_trip(id: wrongDetail ? _otherId : _tripId, ended: ended));
    });
    addTearDown(client.close);
    await tester.pumpWidget(
      MaterialApp(
        home: TripCockpitScreen(
          vehicle: _vehicle,
          trips: ApiTripRepository(client: client),
          locationSource: location,
          realtimeClient: socket,
        ),
      ),
    );
    if (listResponse == null) await tester.pumpAndSettle();
  }

  Future<void> share(WidgetTester tester) async {
    final button = find.widgetWithText(FilledButton, 'Chia sẻ vị trí');
    expect(tester.widget<FilledButton>(button).onPressed, isNull);
    await tester.tap(find.byType(Checkbox));
    await tester.pumpAndSettle();
    await tester.ensureVisible(button);
    await tester.tap(button);
    await tester.pumpAndSettle();
  }

  Future<void> confirmEnd(WidgetTester tester) async {
    final endButton = find.text('Kết thúc chuyến đi');
    await tester.ensureVisible(endButton);
    await tester.tap(endButton);
    await tester.pumpAndSettle();
    expect(requests.where((r) => r.startsWith('POST')), isEmpty);
    await tester.tap(find.text('Xác nhận kết thúc'));
    await tester.pumpAndSettle();
  }
}

LocationFix _fix({DateTime? time, double? speed = 42.5, double accuracy = 5}) =>
    LocationFix(
      latitude: 10.8,
      longitude: 106.7,
      speedKmh: speed,
      accuracyM: accuracy,
      timestamp: time ?? DateTime.now(),
    );

void main() {
  setUp(
    () => AuthSession.set(
      token: 'fixture-token',
      userEmail: 'driver@example.test',
    ),
  );
  tearDown(AuthSession.clear);

  testWidgets('without an active trip only lookup is available', (
    tester,
  ) async {
    final scenario = _Scenario()..hasTrip = false;
    await scenario.open(tester);
    expect(find.text('Xe này chưa có chuyến đang chạy.'), findsOneWidget);
    expect(find.byType(Checkbox), findsNothing);
    expect(scenario.requests, ['GET /api/trips']);
    expect(scenario.socket.connectCalled, isFalse);
  });

  testWidgets('lookup failure and retry are distinct from no trip', (
    tester,
  ) async {
    final scenario = _Scenario()..listStatus = 503;
    await scenario.open(tester);
    expect(find.textContaining('Chưa xác nhận'), findsOneWidget);
    expect(find.text('Xe này chưa có chuyến đang chạy.'), findsNothing);
    scenario.listStatus = 200;
    await tester.tap(find.text('Kiểm tra chuyến đang chạy'));
    await tester.pumpAndSettle();
    expect(find.text('Chuyến đang hoạt động'), findsOneWidget);
    expect(scenario.socket.connectCalled, isFalse);
  });

  testWidgets('401 clears only the current session and offers login', (
    tester,
  ) async {
    final scenario = _Scenario()..listStatus = 401;
    await scenario.open(tester);
    expect(AuthSession.token, isNull);
    expect(find.text('Đăng nhập lại'), findsOneWidget);
  });

  testWidgets('late lookup cannot expose trip after session changes', (
    tester,
  ) async {
    final scenario = _Scenario()..listResponse = Completer<http.Response>();
    await scenario.open(tester);
    AuthSession.set(token: 'new-session', userEmail: 'other@example.test');
    scenario.listResponse!.complete(
      _ok({
        'trips': [_trip()],
      }),
    );
    await tester.pumpAndSettle();
    expect(find.text('Chuyến đang hoạt động'), findsNothing);
    expect(AuthSession.token, 'new-session');
    expect(scenario.socket.connectCalled, isFalse);
  });

  for (final permission in [
    LocationPermissionResult.denied,
    LocationPermissionResult.serviceDisabled,
  ]) {
    testWidgets('$permission prevents connection', (tester) async {
      final scenario = _Scenario(
        location: FakeLocationSource(permissionResult: permission),
      );
      await scenario.open(tester);
      await scenario.share(tester);
      expect(
        find.text(
          permission == LocationPermissionResult.denied
              ? 'Chưa có quyền vị trí.'
              : 'Dịch vụ định vị đang tắt.',
        ),
        findsOneWidget,
      );
      expect(scenario.requests, ['GET /api/trips']);
      expect(scenario.socket.connectCalled, isFalse);
    });
  }

  testWidgets('wrong or ended trip detail cannot start a location stream', (
    tester,
  ) async {
    final scenario = _Scenario()..wrongDetail = true;
    await scenario.open(tester);
    await scenario.share(tester);
    expect(find.textContaining('Chưa xác nhận'), findsOneWidget);
    expect(scenario.socket.connectCalled, isFalse);
    scenario.wrongDetail = false;
    scenario.ended = true;
    await scenario.share(tester);
    expect(find.text('Chuyến đã kết thúc'), findsOneWidget);
    expect(scenario.socket.connectCalled, isFalse);
  });

  testWidgets('fresh sample uses the confirmed id and original timestamp', (
    tester,
  ) async {
    final scenario = _Scenario();
    await scenario.open(tester);
    expect(scenario.socket.connectCalled, isFalse);
    await scenario.share(tester);
    expect(scenario.requests, ['GET /api/trips', 'GET /api/trips/$_tripId']);
    expect(scenario.socket.lastToken, 'fixture-token');
    expect(find.text('Đang theo dõi vị trí'), findsOneWidget);
    scenario.socket.simulateReconnect();
    await tester.pumpAndSettle();
    final fix = _fix();
    scenario.location.emit(fix);
    scenario.location.emit(fix);
    scenario.location.emit(
      _fix(time: fix.timestamp.add(const Duration(milliseconds: 1))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Tốc độ mẫu gần nhất: 42.5 km/h'), findsOneWidget);
    final sent = scenario.socket.sentLocations.single;
    expect(sent.tripId, _tripId);
    expect(sent.timestamp, fix.timestamp.toUtc().toIso8601String());
    expect(sent.speedKmh, 42.5);
  });

  testWidgets('stale, imprecise and unknown-speed samples are not sent', (
    tester,
  ) async {
    final scenario = _Scenario();
    await scenario.open(tester);
    await scenario.share(tester);
    final now = DateTime.now();
    scenario.location.emit(
      _fix(time: now.subtract(const Duration(seconds: 30))),
    );
    scenario.location.emit(_fix(time: now, accuracy: 69));
    scenario.location.emit(
      _fix(time: now.add(const Duration(milliseconds: 1)), speed: null),
    );
    await tester.pumpAndSettle();
    expect(scenario.socket.sentLocations, isEmpty);
    expect(find.text('Tốc độ: Chưa xác định'), findsOneWidget);
  });

  testWidgets('pause and background stop sharing until renewed consent', (
    tester,
  ) async {
    final scenario = _Scenario();
    await scenario.open(tester);
    await scenario.share(tester);
    await tester.tap(find.text('Tạm dừng chia sẻ'));
    await tester.pumpAndSettle();
    expect(scenario.socket.disconnectCalled, isTrue);
    await scenario.share(tester);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    scenario.location.emit(_fix());
    await tester.pumpAndSettle();
    expect(scenario.socket.sentLocations, isEmpty);
    expect(find.text('Đã tạm dừng chia sẻ khi rời ứng dụng.'), findsOneWidget);
    expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isFalse);
  });

  testWidgets(
    'disconnect or rejection does not resume location automatically',
    (tester) async {
      final scenario = _Scenario(
        socket: FakeRealtimeClient(autoConnectSucceeds: false),
      );
      await scenario.open(tester);
      await scenario.share(tester);
      expect(find.text('Đang kết nối máy chủ…'), findsOneWidget);
      scenario.location.emit(_fix());
      scenario.socket.simulateConnectionRejected();
      await tester.pumpAndSettle();
      expect(scenario.socket.sentLocations, isEmpty);
      expect(
        find.text('Kết nối bị từ chối. Vui lòng đăng nhập lại.'),
        findsOneWidget,
      );
      await scenario.share(tester);
      scenario.socket.simulateReconnect();
      await tester.pumpAndSettle();
      scenario.socket.simulateServerDisconnect();
      await tester.pumpAndSettle();
      scenario.socket.simulateReconnect();
      scenario.location.emit(_fix());
      await tester.pumpAndSettle();
      expect(scenario.socket.sentLocations, isEmpty);
      expect(find.text('Mất kết nối tới máy chủ.'), findsOneWidget);
    },
  );

  testWidgets('end requires confirmation and stops the active stream', (
    tester,
  ) async {
    final scenario = _Scenario();
    await scenario.open(tester);
    await scenario.share(tester);
    await scenario.confirmEnd(tester);
    scenario.location.emit(_fix());
    await tester.pumpAndSettle();
    expect(scenario.socket.sentLocations, isEmpty);
    expect(scenario.requests.last, 'POST /api/trips/$_tripId/end');
    expect(find.text('Đã kết thúc chuyến đi.'), findsOneWidget);
    expect(find.byType(Checkbox), findsNothing);
  });

  testWidgets(
    'uncertain end allows exact GET and never automatically retries POST',
    (tester) async {
      final scenario = _Scenario()
        ..endFails = true
        ..refreshFails = true;
      await scenario.open(tester);
      await scenario.confirmEnd(tester);
      expect(find.text('Đã kết thúc chuyến đi.'), findsNothing);
      expect(find.byType(Checkbox), findsNothing);
      scenario.refreshFails = false;
      scenario.ended = true;
      await tester.tap(find.text('Kiểm tra kết quả kết thúc'));
      await tester.pumpAndSettle();
      expect(find.text('Đã kết thúc chuyến đi.'), findsOneWidget);
      expect(scenario.requests, [
        'GET /api/trips',
        'POST /api/trips/$_tripId/end',
        'GET /api/trips/$_tripId',
        'GET /api/trips/$_tripId',
      ]);
    },
  );
}
