import 'dart:async';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../config/api_config.dart';
import 'lan_pairing.dart';
import 'realtime_client.dart';

class SocketIoRealtimeClient implements RealtimeClient {
  io.Socket? _socket;
  bool _authenticated = false;
  final _stateController =
      StreamController<RealtimeConnectionState>.broadcast();
  final _rejectionController = StreamController<String>.broadcast();

  @override
  Stream<RealtimeConnectionState> get connectionState =>
      _stateController.stream;

  @override
  Stream<String> get rejections => _rejectionController.stream;

  @override
  void connect(String token) {
    if (_socket != null) disconnect();
    _stateController.add(RealtimeConnectionState.connecting);

    final options = io.OptionBuilder()
        .setTransports(['websocket'])
        .setAuth({'token': token})
        .disableAutoConnect()
        .disableReconnection()
        .enableForceNew()
        .setTimeout(10000);
    final headers = LanPairing.socketHeaders(
      Uri.parse(ApiConfig.socketBaseUrl),
    );
    if (headers.isNotEmpty) options.setExtraHeaders(headers);
    final socket = io.io(
      '${ApiConfig.socketBaseUrl}/realtime',
      options.build(),
    );
    _socket = socket;

    socket.on('connection:ready', (data) {
      if (!identical(_socket, socket) || !socket.connected) return;
      if (data is Map && data['authenticated'] == true && !_authenticated) {
        _authenticated = true;
        _stateController.add(RealtimeConnectionState.connected);
      }
    });
    void reportLoss(RealtimeConnectionState state) {
      if (!identical(_socket, socket)) return;
      _authenticated = false;
      _stateController.add(state);
    }

    socket.onDisconnect(
      (_) => reportLoss(RealtimeConnectionState.disconnected),
    );
    socket.onConnectError(
      (_) => reportLoss(RealtimeConnectionState.disconnected),
    );
    socket.on(
      'connection:rejected',
      (_) => reportLoss(RealtimeConnectionState.rejected),
    );
    socket.on('location:rejected', (data) {
      if (!identical(_socket, socket) || !_authenticated) return;
      final errorCode = (data is Map)
          ? (data['error_code']?.toString() ?? 'UNKNOWN')
          : 'UNKNOWN';
      _rejectionController.add(errorCode);
    });

    socket.connect();
  }

  @override
  void sendLocation(LocationUpdatePayload payload) {
    final socket = _socket;
    if (!_authenticated || socket == null || !socket.connected) return;
    socket.volatile.emit('location:update', {
      'trip_id': payload.tripId,
      'client_event_id': payload.clientEventId,
      'latitude': payload.latitude,
      'longitude': payload.longitude,
      'speed_kmh': payload.speedKmh,
      'accuracy_m': payload.accuracyM,
      'timestamp': payload.timestamp,
    });
  }

  @override
  void disconnect() {
    final socket = _socket;
    _socket = null;
    _authenticated = false;
    socket?.dispose();
    _stateController.add(RealtimeConnectionState.disconnected);
  }
}
