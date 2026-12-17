import 'dart:async';

import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import 'package:uuid/uuid.dart';

import '../config/api_config.dart';
import '../models/selectable_vehicle.dart';
import '../repositories/api_exception.dart';
import '../repositories/api_trip_repository.dart';
import '../services/geolocator_location_source.dart';
import '../services/location_source.dart';
import '../services/realtime_client.dart';
import '../services/socket_io_realtime_client.dart';
import '../session/auth_session.dart';
import '../theme/app_theme.dart';

enum _Tracking { paused, checking, connecting, sharing }

class TripCockpitScreen extends StatefulWidget {
  final SelectableVehicle vehicle;
  final ApiTripRepository trips;
  final LocationSource locationSource;
  final RealtimeClient realtimeClient;

  TripCockpitScreen({
    super.key,
    required this.vehicle,
    this.trips = const ApiTripRepository(),
    LocationSource? locationSource,
    RealtimeClient? realtimeClient,
  }) : locationSource = locationSource ?? GeolocatorLocationSource(),
       realtimeClient = realtimeClient ?? SocketIoRealtimeClient();

  @override
  State<TripCockpitScreen> createState() => _TripCockpitScreenState();
}

class _TripCockpitScreenState extends State<TripCockpitScreen>
    with WidgetsBindingObserver {
  static const _uuid = Uuid();
  static const _maxTrailPoints = 500;
  final _clock = Stopwatch()..start();
  final _sessionRevision = AuthSession.revision.value;
  final _token = AuthSession.token;

  ConfirmedTrip? _trip;
  _Tracking _tracking = _Tracking.paused;
  bool _busy = false;
  bool _consent = false;
  bool _foreground = true;
  bool _endUncertain = false;
  bool _confirmingEnd = false;
  int _shareAttempt = 0;
  String? _message;

  LocationFix? _lastFix;
  DateTime? _lastMeasurement;
  Duration? _lastSent;
  final List<LatLng> _trail = [];
  StreamSubscription<LocationFix>? _positions;
  StreamSubscription<RealtimeConnectionState>? _connection;
  StreamSubscription<String>? _rejections;
  Timer? _connectionDeadline;

  MapLibreMapController? _mapController;
  Circle? _marker;
  Line? _trailLine;
  bool _mapReady = false;
  bool _drawing = false;
  bool _drawPending = false;

  bool get _currentSession =>
      mounted &&
      _token != null &&
      AuthSession.revision.value == _sessionRevision;

  @override
  void initState() {
    super.initState();
    final lifecycle = WidgetsBinding.instance.lifecycleState;
    _foreground =
        lifecycle == null ||
        lifecycle == AppLifecycleState.resumed ||
        lifecycle == AppLifecycleState.inactive;
    WidgetsBinding.instance.addObserver(this);
    AuthSession.revision.addListener(_onSessionChange);
    _connection = widget.realtimeClient.connectionState.listen(_onConnection);
    _rejections = widget.realtimeClient.rejections.listen((_) {
      if (_tracking == _Tracking.sharing) {
        _pause(
          'Máy chủ từ chối mẫu vị trí. Kiểm tra lại chuyến trước khi chia sẻ.',
        );
      }
    });
    unawaited(_loadTrip());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    AuthSession.revision.removeListener(_onSessionChange);
    _connection?.cancel();
    _rejections?.cancel();
    _stopTracking();
    _clock.stop();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _foreground = true;
    } else if (state != AppLifecycleState.inactive) {
      _foreground = false;
      if (_tracking != _Tracking.paused || _consent) {
        _pause('Đã tạm dừng chia sẻ khi rời ứng dụng.');
      }
    }
  }

  void _onSessionChange() {
    _stopTracking();
    setState(() {
      _trip = null;
      _lastFix = null;
      _trail.clear();
      _busy = false;
      _endUncertain = false;
      _message = 'Phiên đã thay đổi. Vui lòng đăng nhập lại.';
    });
  }

  Future<void> _loadTrip() async {
    if (!_currentSession || _busy || _endUncertain) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final trip = await widget.trips.findActive(widget.vehicle.id, _token!);
      if (!_currentSession) return;
      setState(() {
        _trip = trip;
        _lastFix = null;
        _lastMeasurement = null;
        _lastSent = null;
        _trail.clear();
        _resetMap();
      });
    } catch (error) {
      if (_currentSession) _showRequestError(error);
    } finally {
      if (_currentSession) setState(() => _busy = false);
    }
  }

  Future<void> _startSharing() async {
    final trip = _trip;
    if (!_currentSession ||
        !_foreground ||
        !_consent ||
        _busy ||
        _endUncertain ||
        _tracking != _Tracking.paused ||
        trip == null ||
        !trip.isActive) {
      return;
    }
    final attempt = ++_shareAttempt;
    setState(() {
      _tracking = _Tracking.checking;
      _message = null;
    });

    try {
      final permission = await widget.locationSource.requestPermission();
      if (!_canContinueSharing(attempt)) return;
      if (permission != LocationPermissionResult.granted) {
        _pause(
          permission == LocationPermissionResult.serviceDisabled
              ? 'Dịch vụ định vị đang tắt.'
              : 'Chưa có quyền vị trí.',
        );
        return;
      }

      final current = await widget.trips.refresh(trip, _token!);
      if (!_canContinueSharing(attempt)) return;
      if (!current.isActive) {
        _applyTripStatus(current);
        return;
      }
      setState(() => _tracking = _Tracking.connecting);
      _connectionDeadline = Timer(const Duration(seconds: 15), () {
        if (_canContinueSharing(attempt)) {
          _pause('Kết nối vị trí quá thời gian chờ.');
        }
      });
      widget.realtimeClient.connect(_token);
    } catch (error) {
      if (!_canContinueSharing(attempt)) return;
      _stopTracking();
      _showRequestError(error);
    }
  }

  bool _canContinueSharing(int attempt) =>
      _currentSession && _foreground && _shareAttempt == attempt;

  void _onConnection(RealtimeConnectionState state) {
    if (!_currentSession || !_foreground) return;
    switch (state) {
      case RealtimeConnectionState.connecting:
        break;
      case RealtimeConnectionState.connected:
        if (_tracking != _Tracking.connecting) return;
        _connectionDeadline?.cancel();
        final attempt = _shareAttempt;
        setState(() => _tracking = _Tracking.sharing);
        try {
          _positions = widget.locationSource.positionStream().listen(
            (fix) {
              if (_canContinueSharing(attempt)) _onFix(fix);
            },
            onError: (Object _) {
              if (_canContinueSharing(attempt)) {
                _pause('Không lấy được vị trí thiết bị.');
              }
            },
            onDone: () {
              if (_canContinueSharing(attempt)) _pause('Nguồn vị trí đã dừng.');
            },
          );
        } catch (_) {
          _pause('Không lấy được vị trí thiết bị.');
        }
      case RealtimeConnectionState.disconnected:
        if (_tracking == _Tracking.connecting ||
            _tracking == _Tracking.sharing) {
          _pause('Mất kết nối tới máy chủ.');
        }
      case RealtimeConnectionState.rejected:
        if (_tracking == _Tracking.connecting ||
            _tracking == _Tracking.sharing) {
          _pause('Kết nối bị từ chối. Vui lòng đăng nhập lại.');
        }
    }
  }

  void _onFix(LocationFix fix) {
    final trip = _trip;
    if (_tracking != _Tracking.sharing || trip == null || !trip.isActive) {
      return;
    }
    final age = DateTime.now().difference(fix.timestamp);
    if (age > const Duration(seconds: 15) ||
        age < const Duration(seconds: -1) ||
        fix.timestamp.isBefore(trip.startedAt) ||
        (_lastMeasurement != null &&
            !fix.timestamp.isAfter(_lastMeasurement!)) ||
        !fix.latitude.isFinite ||
        fix.latitude.abs() > 90 ||
        !fix.longitude.isFinite ||
        fix.longitude.abs() > 180 ||
        !fix.accuracyM.isFinite ||
        fix.accuracyM < 0) {
      return;
    }
    _lastMeasurement = fix.timestamp;
    setState(() => _lastFix = fix);
    if (fix.accuracyM > 50) return;

    _trail.add(LatLng(fix.latitude, fix.longitude));
    if (_trail.length > _maxTrailPoints) _trail.removeAt(0);
    unawaited(_drawMap());

    final speed = fix.speedKmh;
    final now = _clock.elapsed;
    if (speed == null ||
        !speed.isFinite ||
        speed < 0 ||
        speed > 360 ||
        (_lastSent != null && now - _lastSent! < const Duration(seconds: 2))) {
      return;
    }
    _lastSent = now;
    widget.realtimeClient.sendLocation(
      LocationUpdatePayload(
        tripId: trip.id,
        clientEventId: _uuid.v4(),
        latitude: fix.latitude,
        longitude: fix.longitude,
        speedKmh: speed,
        accuracyM: fix.accuracyM,
        timestamp: fix.timestamp.toUtc().toIso8601String(),
      ),
    );
  }

  void _stopTracking() {
    _shareAttempt++;
    _tracking = _Tracking.paused;
    _consent = false;
    _connectionDeadline?.cancel();
    final positions = _positions;
    _positions = null;
    unawaited(positions?.cancel());
    widget.realtimeClient.disconnect();
  }

  void _pause(String message) {
    _stopTracking();
    setState(() => _message = message);
  }

  Future<void> _confirmEnd() async {
    final trip = _trip;
    if (!_currentSession ||
        _busy ||
        _confirmingEnd ||
        _endUncertain ||
        trip == null ||
        !trip.isActive) {
      return;
    }
    _confirmingEnd = true;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Kết thúc chuyến đi?'),
        content: const Text(
          'Ứng dụng sẽ dừng chia sẻ vị trí và gửi yêu cầu kết thúc.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Giữ chuyến đi'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Xác nhận kết thúc'),
          ),
        ],
      ),
    );
    _confirmingEnd = false;
    if (confirmed != true ||
        !_currentSession ||
        _busy ||
        !identical(trip, _trip)) {
      return;
    }
    await _checkEnd(trip, sendEnd: true);
  }

  Future<void> _checkEnd(ConfirmedTrip trip, {required bool sendEnd}) async {
    if (!_currentSession || _busy) return;
    _stopTracking();
    setState(() {
      _busy = true;
      _message = sendEnd
          ? 'Đang gửi yêu cầu kết thúc…'
          : 'Đang kiểm tra trạng thái chuyến…';
    });
    try {
      if (sendEnd) {
        try {
          final ended = await widget.trips.end(trip, _token!);
          if (_currentSession) _applyTripStatus(ended);
          return;
        } on ApiException catch (error) {
          if (!_currentSession) return;
          if (error.statusCode == 401) {
            _showRequestError(error);
            return;
          }
        } catch (_) {
          if (!_currentSession) return;
        }
      }
      final current = await widget.trips.refresh(trip, _token!);
      if (_currentSession) _applyTripStatus(current);
    } catch (error) {
      if (!_currentSession) return;
      setState(() => _endUncertain = true);
      _showRequestError(error);
    } finally {
      if (_currentSession) setState(() => _busy = false);
    }
  }

  void _applyTripStatus(ConfirmedTrip trip) {
    _stopTracking();
    setState(() {
      _trip = trip;
      _endUncertain = false;
      _message = trip.isActive
          ? 'Chuyến vẫn đang hoạt động.'
          : 'Đã kết thúc chuyến đi.';
      if (!trip.isActive) {
        _lastFix = null;
        _trail.clear();
        _resetMap();
      }
    });
  }

  void _showRequestError(Object error) {
    if (error is ApiException && error.statusCode == 401) {
      if (_currentSession) AuthSession.clear();
      return;
    }
    setState(
      () => _message =
          'Chưa xác nhận được trạng thái chuyến đi. Vui lòng thử lại.',
    );
  }

  void _resetMap() {
    _mapReady = false;
    _mapController = null;
    _marker = null;
    _trailLine = null;
  }

  Future<void> _drawMap() async {
    final map = _mapController;
    if (!_mapReady || map == null || _trail.isEmpty) return;
    if (_drawing) {
      _drawPending = true;
      return;
    }
    _drawing = true;
    final route = List<LatLng>.of(_trail);
    final point = route.last;
    try {
      final marker = _marker;
      if (marker == null) {
        final created = await map.addCircle(
          CircleOptions(
            geometry: point,
            circleRadius: 10,
            circleColor: '#0f172a',
            circleStrokeColor: '#22d3ee',
            circleStrokeWidth: 3,
          ),
        );
        if (!mounted || !identical(map, _mapController)) return;
        _marker = created;
        await map.moveCamera(CameraUpdate.newLatLngZoom(point, 16));
      } else {
        await map.updateCircle(marker, CircleOptions(geometry: point));
      }
      if (!mounted || !identical(map, _mapController) || route.length < 2) {
        return;
      }
      final line = _trailLine;
      if (line == null) {
        final created = await map.addLine(
          LineOptions(
            geometry: route,
            lineColor: '#22d3ee',
            lineWidth: 4,
            lineOpacity: 0.8,
          ),
        );
        if (mounted && identical(map, _mapController)) _trailLine = created;
      } else {
        await map.updateLine(line, LineOptions(geometry: route));
      }
    } catch (_) {
      // The platform map can be removed while an annotation is in flight.
    } finally {
      _drawing = false;
      if (_drawPending && mounted) {
        _drawPending = false;
        unawaited(_drawMap());
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final trip = _trip;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(title: Text(widget.vehicle.licensePlate)),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (_busy) const LinearProgressIndicator(),
            Text(
              trip?.isActive == true
                  ? 'Chuyến đang hoạt động'
                  : trip != null
                  ? 'Chuyến đã kết thúc'
                  : _busy
                  ? 'Đang tìm chuyến…'
                  : _message == null
                  ? 'Xe này chưa có chuyến đang chạy.'
                  : 'Trạng thái chuyến đi',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            if (_message != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Semantics(liveRegion: true, child: Text(_message!)),
              ),
            if (!_currentSession)
              TextButton(
                onPressed: () => Navigator.of(
                  context,
                ).pushNamedAndRemoveUntil('/login', (route) => false),
                child: const Text('Đăng nhập lại'),
              )
            else if (trip == null || !trip.isActive)
              TextButton(
                onPressed: _busy ? null : _loadTrip,
                child: const Text('Kiểm tra chuyến đang chạy'),
              )
            else
              ..._tripControls(trip),
          ],
        ),
      ),
    );
  }

  List<Widget> _tripControls(ConfirmedTrip trip) {
    final paused = _tracking == _Tracking.paused;
    final fix = _lastFix;
    final speed = fix?.speedKmh;
    final styleUrl = ApiConfig.tripMapStyleUrl;
    return [
      const SizedBox(height: 12),
      if (styleUrl == null)
        const Text('Bản đồ chưa được cấu hình.')
      else
        SizedBox(
          height: 230,
          child: MapLibreMap(
            key: const Key('trip-map'),
            styleString: styleUrl,
            initialCameraPosition: const CameraPosition(
              target: LatLng(10.7769, 106.7009),
              zoom: 12,
            ),
            onMapCreated: (map) => _mapController = map,
            onStyleLoadedCallback: () {
              _mapReady = true;
              _marker = null;
              _trailLine = null;
              unawaited(_drawMap());
            },
          ),
        ),
      const SizedBox(height: 16),
      Text(switch (_tracking) {
        _Tracking.paused => 'Đang tạm dừng chia sẻ',
        _Tracking.checking => 'Đang kiểm tra quyền và chuyến đi…',
        _Tracking.connecting => 'Đang kết nối máy chủ…',
        _Tracking.sharing => 'Đang theo dõi vị trí',
      }),
      if (fix != null) ...[
        Text('Sai số mẫu gần nhất: ${fix.accuracyM.toStringAsFixed(0)} m'),
        Text(
          speed == null ||
                  !speed.isFinite ||
                  speed < 0 ||
                  speed > 360 ||
                  fix.accuracyM > 50
              ? 'Tốc độ: Chưa xác định'
              : 'Tốc độ mẫu gần nhất: ${speed.toStringAsFixed(1)} km/h',
        ),
      ],
      if (_endUncertain)
        TextButton(
          onPressed: _busy ? null : () => _checkEnd(trip, sendEnd: false),
          child: const Text('Kiểm tra kết quả kết thúc'),
        )
      else ...[
        if (paused)
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            value: _consent,
            onChanged: _busy
                ? null
                : (value) => setState(() => _consent = value == true),
            title: const Text('Tôi đồng ý chia sẻ vị trí trong chuyến này'),
            subtitle: const Text(
              'Vị trí được gửi lên máy chủ và có thể xuất hiện trong lịch sử chuyến.',
            ),
          ),
        FilledButton(
          onPressed: _busy
              ? null
              : paused
              ? _consent
                    ? _startSharing
                    : null
              : () => _pause('Đã tạm dừng chia sẻ vị trí.'),
          child: Text(paused ? 'Chia sẻ vị trí' : 'Tạm dừng chia sẻ'),
        ),
        OutlinedButton(
          onPressed: _busy ? null : _confirmEnd,
          child: const Text('Kết thúc chuyến đi'),
        ),
      ],
    ];
  }
}
