import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/radar/radar_collision_risk.dart';

Object? _decode(Object? value) {
  if (value is List) return value.map(_decode).toList();
  if (value is! Map<String, Object?>) return value;
  if (value.length == 1 && value.containsKey(r'$number')) {
    return switch (value[r'$number']) {
      'NaN' => double.nan,
      'Infinity' => double.infinity,
      '-Infinity' => double.negativeInfinity,
      _ => throw const FormatException('Unknown nonfinite fixture number'),
    };
  }
  return value.map((key, child) => MapEntry(key, _decode(child)));
}

Object? _evaluate(Map<String, Object?> item) {
  final args = (item['args'] as List).map(_decode).toList();
  return switch (item['operation']) {
    'evaluate' => evaluateCollisionRiskFixture(
      SyntheticCollisionRiskFixture.fromTestFixture(args.single),
    ),
    'solve' => solveCollisionContact(args[0], args[1], args[2], args[3]),
    'speed' => collisionSpeedMpsFromKmh(args.single),
    _ => throw const FormatException('Unknown Collision Risk operation'),
  };
}

// Output roundoff budgets only. Decisions, diagnostics, flags, identity,
// policy and ordering are compared exactly. Zero TTC has zero tolerance.
const _measuredTolerance = {
  'centerDistanceM': 2e-8,
  'effectiveDistanceM': 2e-8,
  'closestApproachDistanceM': 2e-8,
  'observedGeographicDistanceM': 2e-8,
  'east': 2e-8,
  'north': 2e-8,
  'projectionLossM': 2e-8,
  'closestApproachTimeS': 1e-8,
  'seconds': 1e-8,
};

void _expectSnapshot(
  Object? actual,
  Object? expected,
  String key,
  String path,
) {
  final numericTolerance = _measuredTolerance[key];
  if (expected is num && numericTolerance != null) {
    final tolerance = key == 'seconds'
        ? math.min(numericTolerance, expected.abs() * 5e-8)
        : numericTolerance;
    expect(actual, closeTo(expected, tolerance), reason: path);
  } else if (expected is List) {
    expect(actual, isA<List>(), reason: path);
    final values = actual as List;
    expect(values.length, expected.length, reason: path);
    for (var index = 0; index < expected.length; index++) {
      _expectSnapshot(values[index], expected[index], '', '$path[$index]');
    }
  } else if (expected is Map<String, Object?>) {
    expect(actual, isA<Map<String, Object?>>(), reason: path);
    final fields = actual as Map<String, Object?>;
    expect(fields.keys, unorderedEquals(expected.keys), reason: path);
    for (final entry in expected.entries) {
      _expectSnapshot(
        fields[entry.key],
        entry.value,
        entry.key,
        '$path.${entry.key}',
      );
    }
  } else {
    expect(actual, expected, reason: path);
  }
}

File _fixtureFile() {
  const relative = 'test-fixtures/radar/radar-collision-risk-v1.json';
  final rootRelative = File(relative);
  return rootRelative.existsSync() ? rootRelative : File('../../$relative');
}

void main() {
  final fixture =
      jsonDecode(_fixtureFile().readAsStringSync()) as CollisionFields;
  final cases = (fixture['cases'] as List).cast<CollisionFields>();
  final byId = {for (final item in cases) item['id']: item};

  test('uses the versioned fixture and unique case IDs', () {
    expect(fixture['fixtureVersion'], 1);
    expect(fixture['policyVersion'], collisionPolicyVersion);
    expect(fixture['provenance'], 'synthetic-test-fixture');
    expect(byId.length, cases.length);
  });

  for (final item in cases) {
    final id = item['id'] as String;
    test(id, () => _expectSnapshot(_evaluate(item), item['expected'], '', id));
  }

  test(
    'replays and reorders independently of input and prior output changes',
    () {
      final original = byId['mixed-duplicate-order']!;
      final input = (original['args'] as List).single;
      final before = jsonEncode(input);
      final envelope = SyntheticCollisionRiskFixture.fromTestFixture(input);
      final first = evaluateCollisionRiskFixture(envelope);
      final replay = evaluateCollisionRiskFixture(envelope);
      expect(first, replay);
      (first['tracks'] as List).clear();
      expect(evaluateCollisionRiskFixture(envelope), replay);
      expect(_evaluate(byId['mixed-duplicate-permuted']!), replay);
      expect(jsonEncode(input), before);
    },
  );

  test('invalid and unknown source data grant no simulated eligibility', () {
    for (final id in [
      'scope-live',
      'unknown-source',
      'gps-only-ego',
      'external-track-claims-quality',
      'dynamic-missing-velocity',
      'heading-unknown',
      'track-stale',
    ]) {
      final output = _evaluate(byId[id]!) as CollisionFields;
      final track = (output['tracks'] as List).single as CollisionFields;
      expect(track['emergencyEligible'], false, reason: id);
      expect((track['ttc'] as CollisionFields)['seconds'], isNull, reason: id);
    }
  });

  test(
    'synthetic geometry reports eligibility without runtime approval or dispatch',
    () {
      final output =
          _evaluate(byId['both-eligible-reasons']!) as CollisionFields;
      final track = (output['tracks'] as List).single as CollisionFields;
      expect(track['risk'], 'EMERGENCY_ELIGIBLE');
      expect(track['eligibilityReasons'], [
        'EFFECTIVE_DISTANCE_LT_30M',
        'TTC_LT_2_5S',
      ]);
      for (final record in [output, track]) {
        expect(
          record.keys,
          isNot(
            anyElement(
              isIn([
                'sourceApproval',
                'liveSafetyEligible',
                'voiceEligible',
                'voiceCandidate',
                'emergencyEvent',
                'encounterId',
              ]),
            ),
          ),
        );
      }
    },
  );
}
