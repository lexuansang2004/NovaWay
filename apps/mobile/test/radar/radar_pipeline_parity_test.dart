import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/radar/forward_radar.dart';
import 'package:mobile/radar/radar_collision_risk.dart';
import 'package:mobile/radar/radar_encounter.dart';

typedef Fields = Map<String, Object?>;

Fields _object(Object? item) => item as Fields;
List<Fields> _rows(Object? item) => (item as List).cast<Fields>();

Fields _fixture() {
  const path = 'test-fixtures/radar/radar-pipeline-v1.json';
  final root = File(path);
  return _object(
    jsonDecode(
      (root.existsSync() ? root : File('../../$path')).readAsStringSync(),
    ),
  );
}

Object? _decode(Object? value) {
  if (value is List) return value.map(_decode).toList();
  if (value is! Fields) return value;
  if (value.length == 1 && value.containsKey(r'$number')) {
    return switch (value[r'$number']) {
      'NaN' => double.nan,
      'Infinity' => double.infinity,
      '-Infinity' => double.negativeInfinity,
      _ => throw const FormatException('Invalid numeric fixture marker'),
    };
  }
  return value.map((key, child) => MapEntry(key, _decode(child)));
}

Object? _freeze(Object? value) {
  if (value is List) return List<Object?>.unmodifiable(value.map(_freeze));
  if (value is Fields) {
    return Map<String, Object?>.unmodifiable(
      value.map((key, child) => MapEntry(key, _freeze(child))),
    );
  }
  return value;
}

Fields _withoutCollision(Fields observation) =>
    {...observation}..remove('collision');

Fields _evaluate(
  Object? previous,
  Fields tick,
  Fields policies, {
  void Function(String stage, double ms)? sample,
}) {
  Fields stage(String label, Fields Function() calculate) {
    if (sample == null) return calculate();
    final timer = Stopwatch()..start();
    final result = calculate();
    timer.stop();
    sample(label, _elapsedMs(timer));
    return result;
  }

  final scope = tick['scope'], now = tick['nowMs'];
  final ego = _object(tick['ego']);
  final body = _object(ego['collision']);
  final movement = body['motion'];
  final speed = ego['speedKmh'];
  final observations = _rows(tick['observations']);
  final radar = stage(
    'forwardRadar',
    () => evaluateForwardRadarFixture(
      SyntheticForwardRadarFixture.fromTestFixture({
        'scope': scope,
        'nowMs': now,
        'policy': policies['radar'],
        'vehicle': _withoutCollision(ego),
        'entities': observations.map(_withoutCollision).toList(),
      }),
    ),
  );
  final collision = stage(
    'collisionRisk',
    () => evaluateCollisionRiskFixture(
      SyntheticCollisionRiskFixture.fromTestFixture({
        'scope': scope, 'nowMs': now, 'policy': policies['collision'],
        'ego': {
          ...body,
          'position': ego['position'],
          'timestamp': ego['timestamp'],
          'motion': movement == null
              ? null
              : {
                  ..._object(movement),
                  'speedMps': speed is num ? speed / 3.6 : speed,
                  'heading': ego['heading'],
                },
        },
        // Use the original measurements. Forward Radar visibility is not a TTC
        // prefilter and stage failures remain visible to Encounter.
        'tracks': observations
            .map(
              (item) => {
                ..._object(item['collision']),
                ..._withoutCollision(item),
              },
            )
            .toList(),
      }),
    ),
  );
  final encounter = stage(
    'encounter',
    () => transitionRadarEncounters(previous, {
      'scope': scope,
      'nowMs': now,
      'runId': tick['runId'],
      if (tick.containsKey('reset')) 'reset': tick['reset'],
      'acknowledgements': tick['acknowledgements'],
      'sources': [
        <String, Object?>{
          'scope': scope,
          'sourceId': tick['sourceId'],
          'motion': tick['motion'],
          'radar': radar,
          'collision': collision,
        },
      ],
    }, policies['encounter']),
  );
  return {'radar': radar, 'collision': collision, 'encounter': encounter};
}

Fields _policyFor(Fields base, Fields sequence, Fields step) => {
  ...base,
  'encounter': {
    ..._object(base['encounter']),
    ...?_decode(sequence['encounterPolicy']) as Fields?,
    ...?_decode(step['encounterPolicy']) as Fields?,
  },
};

Fields Function(Fields step) _session(Fields sequence, Fields policies) {
  Object? previous = createRadarEncounterState(sequence['runId'] as String);
  return (step) {
    final input = _object(_freeze(_decode(step['input'])));
    final result = _evaluate(
      _freeze(previous),
      input,
      _object(_freeze(_policyFor(policies, sequence, step))),
    );
    final expected = _object(step['expected']);
    final context = '${sequence['id']}/${step['id']}';
    for (final name in ['radar', 'collision', 'encounter']) {
      expect(result[name], equals(expected[name]), reason: '$context $name');
    }
    previous = _object(result['encounter'])['nextState'];
    expect(previous, isNotNull, reason: context);
    return result;
  };
}

double _elapsedMs(Stopwatch timer) =>
    timer.elapsedTicks * 1000 / timer.frequency;

Fields _benchTick(Fields template, int count, int tick) {
  final now = 100000 + tick * 100;
  final baseEgo = _object(template['ego']);
  final baseBody = _object(baseEgo['collision']);
  final baseObservation = _rows(template['observations']).single;
  final baseTrack = _object(baseObservation['collision']);
  final geometry = _object(baseTrack['geometry']);
  return {
    ...template,
    'nowMs': now,
    'runId': 'benchmark',
    'ego': {
      ...baseEgo,
      'timestamp': now,
      'heading': {..._object(baseEgo['heading']), 'timestamp': now},
      'collision': {
        ...baseBody,
        'motion': {..._object(baseBody['motion']), 'timestamp': now},
      },
    },
    'motion': {
      ..._object(template['motion']),
      'timestamp': now,
      'travelledM': tick.toDouble(),
    },
    'observations': <Fields>[
      for (var index = 0; index < count; index++)
        {
          ...baseObservation,
          'id': 'fixture-${(count - index).toString().padLeft(4, '0')}',
          'observedAt': now,
          'position': {
            'latitude': 0,
            'longitude': (35 + index % 10) / 111319.49079327357,
          },
          'collision': {
            ...baseTrack,
            'geometry': geometry,
            'motion': {..._object(baseTrack['motion']), 'timestamp': now},
          },
        },
    ],
  };
}

Object _nextState(Fields output) => _object(output['encounter'])['nextState']!;
int _countState(Fields output) =>
    _rows(_object(_nextState(output))['encounters']).length;

Fields _measure(List<double> values) {
  values.sort();
  final count = values.length;
  return {
    'meanMs': values.reduce((a, b) => a + b) / count,
    'medianMs': (values[count ~/ 2] + values[(count - 1) ~/ 2]) / 2,
    'p95Ms': values[math.max(0, (count * 0.95).ceil() - 1)],
    'maxMs': values.last,
  };
}

Fields _benchmark(Fields template, Fields policies, int size, int ticks) {
  final multi = ticks > 1;
  final warmUp = multi ? 12 : 35, iterations = multi ? 45 : 120;
  final seed = createRadarEncounterState('benchmark');
  final admitted = _nextState(
    _evaluate(seed, _benchTick(template, size, 0), policies),
  );
  final tracking = _nextState(
    _evaluate(admitted, _benchTick(template, size, 1), policies),
  );
  final start = multi ? seed : tracking;
  final workload = [
    for (var i = 0; i < ticks; i++)
      _benchTick(template, size, multi ? i : i + 2),
  ];
  final totals = <String, List<double>>{
    for (final stage in ['forwardRadar', 'collisionRisk', 'encounter', 'total'])
      stage: [],
  };
  var activeCount = 0;
  for (var i = 0; i < warmUp + iterations; i++) {
    final times = <String, double>{};
    void collect(String stage, double ms) =>
        times.update(stage, (total) => total + ms, ifAbsent: () => ms);
    Object current = start;
    Fields? last;
    final timer = Stopwatch()..start();
    for (final tick in workload) {
      last = _evaluate(
        current,
        tick,
        policies,
        sample: i < warmUp ? null : collect,
      );
      current = _nextState(last);
    }
    timer.stop();
    if (i >= warmUp) {
      times['total'] = _elapsedMs(timer);
      for (final entry in times.entries) {
        totals[entry.key]!.add(entry.value);
      }
    }
    activeCount = _countState(last!);
  }
  expect(activeCount, size);
  return {
    'entities': size,
    'ticks': ticks,
    'warmUp': warmUp,
    'iterations': iterations,
    'finalEncounterCount': activeCount,
    'processRssBytes': ProcessInfo.currentRss,
    'processPeakRssBytes': ProcessInfo.maxRss,
    'timings': totals.map(
      (stage, samples) => MapEntry(stage, _measure(samples)),
    ),
  };
}

void main() {
  final fixture = _fixture();
  final policies = _object(fixture['policies']);
  final sequences = _rows(fixture['sequences']);
  Fields sequence(String id) =>
      sequences.singleWhere((item) => item['id'] == id);
  final actual = <String, List<Fields>>{};

  group('RDR-08E offline pipeline synthetic replay', () {
    test('shares the versioned synthetic cases and units', () {
      expect(fixture['version'], 1);
      expect(fixture['provenance'], 'synthetic-test-fixture');
      expect(fixture['coordinateSystem'], 'WGS84');
      expect(_object(fixture['units']), {
        'position': 'degrees',
        'heading': 'compass-degrees',
        'speed': 'km/h',
        'velocity': 'm/s',
        'distance': 'm',
        'ttc': 's',
        'clock': 'ms',
      });
      expect(sequences.map((s) => s['id']).toSet(), hasLength(20));
    });

    for (final sequence in sequences) {
      test('${sequence['id']} — ${sequence['title']}', () {
        final steps = _rows(sequence['steps']);
        final outputs = steps.map(_session(sequence, policies)).toList();
        expect(
          steps.map(_session(sequence, policies)).toList(),
          equals(outputs),
        );
        actual[sequence['id'] as String] = outputs;
      });
    }

    test('isolates interleaved sessions and mutated outputs', () {
      final a = sequence('P-01'), b = sequence('P-20');
      final sessionA = _session(a, policies), sessionB = _session(b, policies);
      final left = _rows(a['steps']), right = _rows(b['steps']);
      for (var i = 0; i < math.max(left.length, right.length); i++) {
        if (i < left.length) {
          final output = sessionA(left[i]);
          final radar = _object(output['radar']);
          final collision = _object(output['collision']);
          (radar['entities'] as List).clear();
          (collision['tracks'] as List).clear();
          (_object(output['encounter'])['candidateUpdates'] as List).clear();
        }
        if (i < right.length) sessionB(right[i]);
      }
    });

    tearDownAll(() {
      final destination = Platform.environment['NOVAWAY_PIPELINE_DART_ACTUAL'];
      if (destination != null) {
        File(destination).writeAsStringSync(jsonEncode(actual));
      }
    });
  });

  final benchmark = Platform.environment['NOVAWAY_PIPELINE_BENCHMARK'];
  if (benchmark != null) {
    test(
      'offline pipeline performance sample',
      () {
        final template = _object(
          _rows(sequence('P-05')['steps']).first['input'],
        );
        final data = {
          'runtime': Platform.version,
          'os': Platform.operatingSystemVersion,
          'hardware': Platform.environment['NOVAWAY_PIPELINE_HARDWARE'],
          'workload':
              'WGS84 simulation, one source, ego 35 km/h, 35–44 m static obstacles, 1 m radii, unique descending IDs, no network. Three ticks admit then track all observations.',
          'method':
              'Stage and total clocks measured directly. Input creation excluded. Default VM GC. RSS is process-wide. Timing includes stage instrumentation.',
          'results': [
            for (final size in [10, 100, 500, 1000])
              for (final ticks in [1, 3])
                _benchmark(template, policies, size, ticks),
          ],
        };
        File(
          benchmark,
        ).writeAsStringSync(const JsonEncoder.withIndent('  ').convert(data));
      },
      timeout: const Timeout(Duration(minutes: 3)),
    );
  }
}
