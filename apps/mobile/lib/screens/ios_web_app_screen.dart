import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class IosWebAppScreen extends StatelessWidget {
  final String address;

  const IosWebAppScreen({super.key, required this.address});

  @override
  Widget build(BuildContext context) {
    final url = Uri.tryParse(address);
    final valid =
        url != null &&
        url.scheme == 'https' &&
        url.hasAuthority &&
        url.host.isNotEmpty &&
        url.userInfo.isEmpty &&
        (url.path.isEmpty || url.path == '/') &&
        !url.hasQuery &&
        !url.hasFragment;
    return Scaffold(
      backgroundColor: const Color.fromRGBO(5, 8, 20, 1),
      resizeToAvoidBottomInset: false,
      body: SafeArea(
        child: valid
            ? UiKitView(
                viewType: 'novaway/web_app',
                creationParams: url.toString(),
                creationParamsCodec: const StandardMessageCodec(),
              )
            : const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Text(
                    'Cấu hình NovaWay cần địa chỉ HTTPS của máy chủ.',
                    style: TextStyle(color: Colors.white),
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
      ),
    );
  }
}
