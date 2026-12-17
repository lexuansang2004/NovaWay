import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../repositories/api_exception.dart';
import '../repositories/vehicle_repository.dart';
import '../services/vehicle_photo_capture.dart';

class AddVehicleScreen extends StatefulWidget {
  final VehicleCreationRepository repository;
  final VehiclePhotoCapture photoCapture;

  const AddVehicleScreen({
    super.key,
    required this.repository,
    required this.photoCapture,
  });

  @override
  State<AddVehicleScreen> createState() => _AddVehicleScreenState();
}

class _AddVehicleScreenState extends State<AddVehicleScreen> {
  final _formKey = GlobalKey<FormState>();
  final _plate = TextEditingController();
  final _model = TextEditingController();
  String _type = 'motorbike';
  Uint8List? _photo;
  String? _error;
  bool _capturing = false;
  bool _saving = false;
  bool _outcomeUnknown = false;
  bool get _busy => _capturing || _saving;

  @override
  void dispose() {
    _plate.dispose();
    _model.dispose();
    super.dispose();
  }

  Future<void> _capture() async {
    if (_busy) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _capturing = true;
      _error = null;
    });
    try {
      final photo = await widget.photoCapture.capture(_type);
      if (mounted && photo != null) {
        setState(() => _photo = photo);
      }
    } on PlatformException catch (error) {
      if (!mounted) return;
      setState(
        () => _error = switch (error.code) {
          'camera_denied' =>
            'Mở Cài đặt iPhone và cho phép NovaWay dùng camera.',
          'vehicle_unclear' =>
            'Chụp lại một xe đúng loại đã chọn, thấy rõ toàn bộ xe trong khung.',
          _ => 'Chưa xử lý được ảnh. Hãy thử chụp lại.',
        },
      );
    } catch (_) {
      if (mounted) setState(() => _error = 'Chưa mở được camera.');
    } finally {
      if (mounted) setState(() => _capturing = false);
    }
  }

  Future<void> _save() async {
    final photo = _photo;
    if (_busy ||
        _outcomeUnknown ||
        photo == null ||
        !_formKey.currentState!.validate()) {
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final brandModel = _model.text.trim();
      final created = await widget.repository.createVehicle(
        type: _type,
        licensePlate: _plate.text.trim().toUpperCase(),
        brandModel: brandModel.isEmpty ? null : brandModel,
        photoDataUrl: 'data:image/jpeg;base64,${base64Encode(photo)}',
      );
      if (!mounted) return;
      Navigator.of(context).pop(created);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (_) {
      if (mounted) {
        setState(() {
          _outcomeUnknown = true;
          _error =
              'Chưa xác nhận được kết quả lưu. '
              'Quay lại để kiểm tra danh sách xe trước khi thử lại.';
        });
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final photo = _photo;
    return PopScope(
      canPop: !_saving,
      child: Scaffold(
        appBar: AppBar(title: const Text('Thêm phương tiện')),
        body: SafeArea(
          child: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                DropdownButtonFormField<String>(
                  value: _type,
                  decoration: const InputDecoration(labelText: 'Loại xe'),
                  items: const [
                    DropdownMenuItem(value: 'motorbike', child: Text('Xe máy')),
                    DropdownMenuItem(value: 'car', child: Text('Ô tô')),
                  ],
                  onChanged: _busy
                      ? null
                      : (type) {
                          if (type == null || type == _type) return;
                          setState(() {
                            _type = type;
                            _photo = null;
                            _error = null;
                          });
                        },
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _plate,
                  enabled: !_busy,
                  decoration: const InputDecoration(labelText: 'Biển số'),
                  textCapitalization: TextCapitalization.characters,
                  maxLength: 20,
                  validator: (value) {
                    final plate = value?.trim() ?? '';
                    return RegExp(
                              r'^[a-zA-Z0-9][a-zA-Z0-9 .-]*$',
                            ).hasMatch(plate) &&
                            RegExp(r'[0-9]').hasMatch(plate)
                        ? null
                        : 'Nhập biển số hợp lệ.';
                  },
                ),
                TextFormField(
                  controller: _model,
                  enabled: !_busy,
                  decoration: const InputDecoration(
                    labelText: 'Hãng và mẫu xe (không bắt buộc)',
                  ),
                  maxLength: 100,
                ),
                const SizedBox(height: 8),
                if (photo != null) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.memory(
                      photo,
                      height: 180,
                      fit: BoxFit.contain,
                      semanticLabel: 'Ảnh xe đã tách nền',
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text('Kiểm tra ảnh trước khi lưu.'),
                ] else
                  const Text(
                    'Chụp toàn bộ một xe, tránh người và xe khác trong khung.',
                  ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _busy ? null : _capture,
                  icon: const Icon(Icons.photo_camera_outlined),
                  label: Text(
                    _capturing
                        ? 'Đang xử lý ảnh…'
                        : photo == null
                        ? 'Chụp ảnh xe'
                        : 'Chụp lại',
                  ),
                ),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Semantics(
                      liveRegion: true,
                      child: Text(
                        _error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _busy || _outcomeUnknown || photo == null
                      ? null
                      : _save,
                  child: Text(_saving ? 'Đang lưu…' : 'Lưu phương tiện'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
