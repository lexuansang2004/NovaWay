import 'package:flutter/foundation.dart';

// In-memory only (no shared_preferences yet) — matches the project's
// established "no state management library until genuinely needed"
// restraint (apps/web took the same approach before adding persistence).
// Session does not survive an app restart; step 4.2's acceptance criteria
// don't require that.
class AuthSession {
  static String? _token;
  static String? _userEmail;
  static final _revision = ValueNotifier<int>(0);

  static String? get token => _token;
  static String? get userEmail => _userEmail;
  static ValueListenable<int> get revision => _revision;

  static void set({required String token, required String userEmail}) {
    _token = token;
    _userEmail = userEmail;
    _revision.value++;
  }

  static void clear() {
    _token = null;
    _userEmail = null;
    _revision.value++;
  }
}
