import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile/repositories/api_exception.dart';
import 'package:mobile/services/lan_pairing.dart';

void main() {
  final origin = Uri.parse('https://192.168.1.2:8443');
  const cookie = '__Host-novaway-phone=sample_ticket';
  const code = '0123456789ab';

  test(
    'pairs with the expected gateway and scopes the cookie to its origin',
    () async {
      final pairing = LanPairing(origin);
      expect(pairing.headersFor(origin), isEmpty);
      await pairing.pair(
        code,
        client: MockClient((request) async {
          expect(request.method, 'POST');
          expect(request.url, origin.resolve('/_pair'));
          expect(request.followRedirects, isFalse);
          expect(request.body, 'code=$code');
          return http.Response(
            '',
            303,
            headers: {
              'location': '/login',
              'set-cookie':
                  '$cookie; Secure; HttpOnly; SameSite=Strict; Path=/',
            },
          );
        }),
      );
      expect(pairing.headersFor(origin.resolve('/api/vehicles')), {
        'Cookie': cookie,
      });
      expect(pairing.headersFor(origin, socket: true), {
        'Cookie': cookie,
        'Origin': origin.origin,
      });
      for (final uri in [
        origin.replace(scheme: 'http'),
        origin.replace(host: '192.168.1.3'),
        origin.replace(port: 443),
      ]) {
        expect(pairing.headersFor(uri, socket: true), isEmpty);
      }
    },
  );

  test('rejects a malformed code or HTTP gateway before sending it', () async {
    final client = MockClient(
      (_) async => throw StateError('No request expected'),
    );
    for (final (uri, value) in [
      (origin, 'bad'),
      (origin.replace(scheme: 'http'), code),
    ]) {
      await expectLater(
        LanPairing(uri).pair(value, client: client),
        throwsA(isA<ApiException>()),
      );
    }
  });

  test(
    'does not accept redirects or pair responses without the gateway cookie',
    () async {
      for (final response in [
        http.Response(
          '',
          302,
          headers: {'location': 'https://elsewhere.invalid'},
        ),
        http.Response(
          '',
          303,
          headers: {'location': '/login', 'set-cookie': 'wrong=1'},
        ),
        http.Response('', 403),
      ]) {
        final pairing = LanPairing(origin);
        await expectLater(
          pairing.pair(code, client: MockClient((_) async => response)),
          throwsA(isA<ApiException>()),
        );
        expect(pairing.headersFor(origin), isEmpty);
      }
    },
  );
}
