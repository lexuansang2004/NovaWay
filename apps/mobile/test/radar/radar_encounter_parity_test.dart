import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/radar/radar_encounter.dart';

EncounterObject _fixture() {
  const filename = 'test-fixtures/radar/radar-encounter-v1.json';
  final root = File(filename);
  final file = root.existsSync() ? root : File('../../$filename');
  return jsonDecode(file.readAsStringSync()) as EncounterObject;
}

Object? _decode(Object? value) {
  if (value is List) return value.map(_decode).toList();
  if (value is! EncounterObject) return value;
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

Object? _immutable(Object? value) {
  if (value is List) return List<Object?>.unmodifiable(value.map(_immutable));
  if (value is EncounterObject) {
    return Map<String, dynamic>.unmodifiable(
      value.map((key, item) => MapEntry(key, _immutable(item))),
    );
  }
  return value;
}

List<EncounterObject> _evaluate(
  EncounterObject sequence,
  EncounterObject base,
) {
  EncounterObject? state = createRadarEncounterState(
    sequence['runId'] as String,
  );
  return (sequence['steps'] as List).cast<EncounterObject>().map((step) {
    final previous = step.containsKey('previous')
        ? _decode(step['previous'])
        : state;
    final input = _decode(step['input']);
    final policy = <String, dynamic>{
      ...base,
      ...?_decode(step['policy']) as EncounterObject?,
    };
    final result = transitionRadarEncounters(
      _immutable(previous),
      _immutable(input),
      _immutable(policy),
    );
    // Intersection of the runtimes is binary64. Snapshots, including every
    // time boundary and upstream number copied into them, compare exactly.
    expect(
      result,
      equals(step['expected']),
      reason: '${sequence['id']}/${step['id']}',
    );
    state = result['nextState'] as EncounterObject?;
    return result;
  }).toList();
}

void main() {
  final fixture = _fixture();
  final sequences = (fixture['sequences'] as List).cast<EncounterObject>();
  final policy = fixture['policy'] as EncounterObject;
  final actual = <String, List<EncounterObject>>{};

  group(
    'RDR-08D synthetic Encounter parity against corrected TypeScript F1',
    () {
      test('uses the versioned synthetic fixture and unique IDs', () {
        expect(fixture['fixtureVersion'], 1);
        expect(fixture['policyVersion'], encounterPolicyVersion);
        expect(fixture['provenance'], 'synthetic-test-fixture');
        expect(
          sequences.map((s) => s['id']).toSet(),
          hasLength(sequences.length),
        );
        for (final sequence in sequences) {
          final steps = (sequence['steps'] as List).cast<EncounterObject>();
          expect(
            steps.map((step) => step['id']).toSet(),
            hasLength(steps.length),
          );
        }
      });

      for (final sequence in sequences) {
        test('${sequence['id']} — ${sequence['description']}', () {
          final first = _evaluate(sequence, policy);
          expect(_evaluate(sequence, policy), equals(first));
          actual[sequence['id'] as String] = first;
        });
      }

      test('outbox and next state have independent snapshots and inputs', () {
        final sequence = sequences.singleWhere((s) => s['id'] == 'T-07');
        final steps = (sequence['steps'] as List).cast<EncounterObject>();
        final output = _evaluate(sequence, policy);
        final previous = output[1]['nextState'] as EncounterObject;
        final repeated = _decode(steps[2]['input']);
        final settings = <String, dynamic>{
          ...policy,
          ...steps[2]['policy'] as EncounterObject,
        };
        final before = jsonEncode(previous);
        final first = transitionRadarEncounters(previous, repeated, settings);
        final outbox = first['alertCandidates'] as List<EncounterObject>;
        final next = first['nextState'] as EncounterObject;
        final entries = next['encounters'] as List<EncounterObject>;
        final candidate = entries.single['normalCandidate'] as EncounterObject;
        outbox.single['status'] = 'EXPIRED';
        expect(candidate['status'], 'ELIGIBLE');
        candidate['reason'] = 'mutated output';
        entries.clear();
        expect(jsonEncode(previous), before);
        expect(
          transitionRadarEncounters(previous, repeated, settings),
          output[2],
        );
      });

      tearDownAll(() {
        final destination =
            Platform.environment['NOVAWAY_ENCOUNTER_DART_ACTUAL'];
        if (destination != null) {
          File(destination).writeAsStringSync(jsonEncode(actual));
        }
      });
    },
  );
}
