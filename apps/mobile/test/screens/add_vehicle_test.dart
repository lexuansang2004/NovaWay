import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/selectable_vehicle.dart';
import 'package:mobile/repositories/vehicle_repository.dart';
import 'package:mobile/screens/vehicle_list_screen.dart';
import 'package:mobile/services/vehicle_photo_capture.dart';

final _photo = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQAB'
  'DQottAAAAABJRU5ErkJggg==',
);

class _Camera implements VehiclePhotoCapture {
  PlatformException? error;

  @override
  Future<bool> isAvailable() async => true;

  @override
  Future<Uint8List?> capture(String vehicleType) async {
    if (error != null) throw error!;
    return _photo;
  }
}

class _Vehicles implements VehicleRepository, VehicleCreationRepository {
  SelectableVehicle? created;

  @override
  Future<List<SelectableVehicle>> fetchSelectableVehicles() async => [];

  @override
  Future<SelectableVehicle> createVehicle({
    required String type,
    required String licensePlate,
    required String? brandModel,
    required String photoDataUrl,
  }) async {
    expect(photoDataUrl, 'data:image/jpeg;base64,${base64Encode(_photo)}');
    return created = SelectableVehicle(
      id: 'my-car',
      type: type,
      licensePlate: licensePlate,
      brandModel: brandModel,
      role: VehicleRole.owner,
    );
  }
}

void main() {
  testWidgets('requires a processed photo and shows the saved vehicle', (
    tester,
  ) async {
    final camera = _Camera()..error = PlatformException(code: 'camera_denied');
    final repository = _Vehicles();
    await tester.pumpWidget(
      MaterialApp(
        home: VehicleListScreen(
          vehicleRepository: repository,
          photoCapture: camera,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Bạn chưa có phương tiện nào.'), findsOneWidget);
    await tester.tap(find.text('Thêm phương tiện'));
    await tester.pumpAndSettle();

    final save = find.widgetWithText(FilledButton, 'Lưu phương tiện');
    expect(tester.widget<FilledButton>(save).onPressed, isNull);
    await tester.tap(find.text('Chụp ảnh xe'));
    await tester.pumpAndSettle();
    expect(find.textContaining('cho phép NovaWay dùng camera'), findsOneWidget);
    expect(repository.created, isNull);

    camera.error = null;
    await tester.tap(find.text('Chụp ảnh xe'));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Ảnh xe đã tách nền'), findsOneWidget);

    await tester.tap(find.text('Xe máy'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ô tô').last);
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(save).onPressed, isNull);
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Biển số'),
      '59a-121.93',
    );
    await tester.tap(find.text('Chụp ảnh xe'));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView), const Offset(0, -250));
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(save).onPressed, isNotNull);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(repository.created?.type, 'car');
    expect(find.text('59A-121.93'), findsOneWidget);
  });
}
