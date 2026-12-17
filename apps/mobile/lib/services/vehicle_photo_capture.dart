import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

abstract interface class VehiclePhotoCapture {
  Future<bool> isAvailable();
  Future<Uint8List?> capture(String vehicleType);
}

class IosVehiclePhotoCapture implements VehiclePhotoCapture {
  const IosVehiclePhotoCapture();

  static const _channel = MethodChannel('novaway/vehicle_photo');

  @override
  Future<bool> isAvailable() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.iOS) return false;
    try {
      return await _channel.invokeMethod<bool>('isAvailable') ?? false;
    } on MissingPluginException {
      return false;
    } on PlatformException {
      return false;
    }
  }

  @override
  Future<Uint8List?> capture(String vehicleType) =>
      _channel.invokeMethod<Uint8List>('capture', vehicleType);
}
