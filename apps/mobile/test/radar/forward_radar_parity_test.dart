import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/radar/forward_radar.dart';

Object? _decode(Object? value) {
  if (value is List) return value.map(_decode).toList();
  if (value is! Map<String, Object?>) return value;
  if (value.length == 1 && value.containsKey(r'$number')) {
    return switch (value[r'$number']) {
      'NaN' => double.nan,
      'Infinity' => double.infinity,
      '-Infinity' => double.negativeInfinity,
      _ => throw const FormatException('Unknown nonfinite number token'),
    };
  }
  return value.map((key, child) => MapEntry(key, _decode(child)));
}

Object? _evaluate(Map<String, Object?> item) {
  final args = (item['args'] as List).map(_decode).toList();
  return switch (item['operation']) {
    'evaluate' => evaluateForwardRadarFixture(
      SyntheticForwardRadarFixture.fromTestFixture(args.single),
    ),
    'distance' => radarDistanceMeters(args[0], args[1]),
    'bearing' => radarBearingDegrees(args[0], args[1]),
    'angle' => radarAngleDifference(args[0], args[1]),
    'speedPolicy' => radarSpeedPolicy(args[0], args[1]),
    _ => throw const FormatException('Unknown Forward Radar operation'),
  };
}

// Output-only comparison tolerances. The discrete threshold decisions and
// all reported policy values must match exactly.
const _geometryTolerance = {
  'distance': 1e-7,
  'geographicDistanceM': 1e-7,
  'bearing': 1e-10,
  'bearingDeg': 1e-10,
  'angle': 1e-10,
  'angularDifferenceDeg': 1e-10,
};

void _expectSnapshot(
  Object? actual,
  Object? expected,
  String key,
  String path,
) {
  final tolerance = _geometryTolerance[key];
  if (expected is num && tolerance != null) {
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
  const relative = 'test-fixtures/radar/forward-radar-v1.json';
  final rootRelative = File(relative);
  return rootRelative.existsSync() ? rootRelative : File('../../$relative');
}

void main() {
  final fixture =
      jsonDecode(_fixtureFile().readAsStringSync()) as Map<String, Object?>;
  final cases = (fixture['cases'] as List).cast<Map<String, Object?>>();
  final byId = {for (final item in cases) item['id']: item};

  test(
    'uses the versioned simulation fixture with unique case identifiers',
    () {
      expect(fixture['fixtureVersion'], 1);
      expect(fixture['policyVersion'], radarPolicyVersion);
      expect(fixture['provenance'], 'synthetic-test-fixture');
      expect(byId.length, cases.length);
    },
  );

  for (final item in cases) {
    final id = item['id'] as String;
    test(id, () {
      _expectSnapshot(
        _evaluate(item),
        item['expected'],
        item['operation'] as String,
        id,
      );
    });
  }

  test('replays and permutes duplicates without changing any result field', () {
    final initial = byId['duplicate-order-and-mixed-quality']!;
    final permuted = byId['duplicate-order-permutation']!;
    final input = (initial['args'] as List).single;
    final before = jsonEncode(input);
    final envelope = SyntheticForwardRadarFixture.fromTestFixture(input);
    final result = evaluateForwardRadarFixture(envelope);
    expect(evaluateForwardRadarFixture(envelope), result);
    expect(_evaluate(permuted), result);
    expect(jsonEncode(input), before);
  });

  test('geometric classifications grant no source or runtime permission', () {
    final output = _evaluate(byId['geometry-only-and-types']!) as RadarFields;
    final entity = (output['entities'] as List).cast<RadarFields>().firstWhere(
      (record) => record['entityId'] == 'a-static',
    );
    expect(entity['warning'], 'VOICE');
    expect(entity['voiceEligible'], isTrue);
    for (final record in [output, entity]) {
      expect(
        record.keys,
        isNot(
          anyElement(
            isIn([
              'sourceApproval',
              'liveSafetyEligible',
              'emergencyEligible',
              'voiceCandidate',
            ]),
          ),
        ),
      );
    }
    for (final id in [
      'scope-non-simulation',
      'position-unknown-source',
      'entity-external-source-claims-quality',
      'entity-unknown-source-claims-quality',
    ]) {
      final rejected = _evaluate(byId[id]!) as RadarFields;
      final observation = (rejected['entities'] as List).single as RadarFields;
      expect(observation['warning'], 'NONE', reason: id);
      expect(observation['voiceEligible'], isFalse, reason: id);
      expect(observation['visualEligible'], isFalse, reason: id);
    }
  });
}
