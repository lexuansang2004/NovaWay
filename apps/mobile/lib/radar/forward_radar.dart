import 'dart:convert';
import 'dart:math' as math;

const radarPolicyVersion = 'rdr-03a-simulation-v1';
const radarAngleEpsilonDeg = 1e-9;
const radarDistanceEpsilonM = 1e-6;
const _earthRadiusM = 6371000.0;

typedef RadarFields = Map<String, Object?>;

// Tests supply the synthetic fixture envelope outside the wire data. A scope
// value inside a payload cannot create this envelope. This is a test-only
// boundary and carries no source approval or runtime warning permission.
final class SyntheticForwardRadarFixture {
  const SyntheticForwardRadarFixture.fromTestFixture(this.input);

  final Object? input;
}

const _qualities = {'simulation', 'unknown', 'unavailable'};
const _entityTypes = {
  'TRAFFIC_SIGN',
  'ROAD_HAZARD',
  'STATIC_OBSTACLE',
  'DYNAMIC_OBJECT',
};
// ECMAScript trim whitespace, applied only when checking for a blank ID.
final _nonWhitespace = RegExp(
  r'[^\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]',
);

double? _finite(Object? value) =>
    value is num && value.isFinite ? value.toDouble() : null;

double? _stamp(Object? value) {
  final number = _finite(value);
  return number != null && number >= 0 ? number : null;
}

double? _heading(Object? value) {
  final number = _stamp(value);
  return number != null && number < 360 ? number : null;
}

String? _entityId(Object? value) =>
    value is String && value.length <= 200 && _nonWhitespace.hasMatch(value)
    ? value
    : null;

({double latitude, double longitude})? _position(Object? value) {
  if (value is! Map) return null;
  final latitude = _finite(value['latitude']);
  final longitude = _finite(value['longitude']);
  if (latitude == null ||
      longitude == null ||
      latitude.abs() > 90 ||
      longitude.abs() > 180) {
    return null;
  }
  return (latitude: latitude, longitude: longitude);
}

const _policyLimits = [
  'detectionRangeM',
  'maxPositionAccuracyM',
  'maxSampleAgeMs',
  'maxEntityAgeMs',
  'maxFutureSkewMs',
];

Map<Object?, Object?>? _policy(Object? value) {
  if (value is! Map || value['version'] != radarPolicyVersion) return null;
  final maxSpeed = _stamp(value['maxSpeedKmh']);
  if (maxSpeed == null || maxSpeed == 0) return null;
  return _policyLimits.every((key) => _stamp(value[key]) != null)
      ? value
      : null;
}

double _radians(double degrees) => degrees * math.pi / 180;

double? _distance(
  ({double latitude, double longitude}) a,
  ({double latitude, double longitude}) b,
) {
  final dLat = _radians(b.latitude - a.latitude);
  final dLon = _radians(b.longitude - a.longitude);
  final h =
      math.pow(math.sin(dLat / 2), 2) +
      math.cos(_radians(a.latitude)) *
          math.cos(_radians(b.latitude)) *
          math.pow(math.sin(dLon / 2), 2);
  final distance = 2 * _earthRadiusM * math.asin(math.sqrt(h));
  return distance.isFinite ? distance : null;
}

double? _bearing(
  ({double latitude, double longitude}) a,
  ({double latitude, double longitude}) b,
  double distance,
) {
  if (distance <= radarDistanceEpsilonM ||
      a.latitude.abs() == 90 ||
      (b.latitude == -a.latitude &&
          (a.longitude - b.longitude).abs() % 360 == 180) ||
      (distance - math.pi * _earthRadiusM).abs() <= radarDistanceEpsilonM) {
    return null;
  }
  const rad = math.pi / 180;
  final delta = (b.longitude - a.longitude) * rad;
  final start = a.latitude * rad;
  final end = b.latitude * rad;
  final bearing = math.atan2(
    math.sin(delta) * math.cos(end),
    math.cos(start) * math.sin(end) -
        math.sin(start) * math.cos(end) * math.cos(delta),
  );
  return _heading((bearing / rad + 360) % 360);
}

double? radarDistanceMeters(Object? a, Object? b) {
  final from = _position(a);
  final to = _position(b);
  return from == null || to == null ? null : _distance(from, to);
}

double? radarBearingDegrees(Object? a, Object? b) {
  final from = _position(a);
  final to = _position(b);
  if (from == null || to == null) return null;
  final distance = _distance(from, to);
  return distance == null ? null : _bearing(from, to, distance);
}

double? radarAngleDifference(Object? a, Object? b) {
  final from = _heading(a);
  final to = _heading(b);
  return from == null || to == null
      ? null
      : (((from - to + 540) % 360) - 180).abs();
}

RadarFields? radarSpeedPolicy(Object? speedKmh, Object? maxSpeedKmh) {
  final speed = _stamp(speedKmh);
  final maxSpeed = _stamp(maxSpeedKmh);
  if (speed == null || maxSpeed == null || maxSpeed == 0 || speed > maxSpeed) {
    return null;
  }
  final (visual, voice) = switch (speed) {
    < 40 => (100, 50),
    < 60 => (150, 80),
    <= 80 => (250, 120),
    _ => (450, 200),
  };
  return {
    'effectiveSpeedKmh': speed,
    'totalFovDeg': speed <= 60 ? 30 : (speed <= 80 ? 20 : 15),
    'visualThresholdM': visual,
    'voiceThresholdM': voice,
  };
}

bool _within(double distance, num limit) =>
    distance <= limit + radarDistanceEpsilonM;

RadarFields _unevaluated(Object? value, String reason) {
  final entity = value is Map ? value : null;
  final type = entity?['type'];
  return {
    'entityId': _entityId(entity?['id']),
    'type': _entityTypes.contains(type) ? type : null,
    'geographicDistanceM': null,
    'bearingDeg': null,
    'angularDifferenceDeg': null,
    'insideFov': null,
    'insideDetectionRange': null,
    'visualEligible': false,
    'voiceEligible': false,
    'warning': 'NONE',
    'reason': reason,
  };
}

String? _entityIssue(
  Object? value,
  Map<Object?, Object?> policy,
  double now,
  Set<String> duplicates,
) {
  if (value is! Map) return 'INVALID_ENTITY_METADATA';
  final id = _entityId(value['id']);
  final source = value['source'];
  final observedAt = _stamp(value['observedAt']);
  if (id == null ||
      !_entityTypes.contains(value['type']) ||
      !const {'simulation', 'external', 'unknown'}.contains(source) ||
      !_qualities.contains(value['quality']) ||
      observedAt == null ||
      observedAt - now > _stamp(policy['maxFutureSkewMs'])!) {
    return 'INVALID_ENTITY_METADATA';
  }
  if (_position(value['position']) == null) return 'INVALID_ENTITY_POSITION';
  if (duplicates.contains(id)) return 'DUPLICATE_ENTITY_ID';
  if (now - observedAt > _stamp(policy['maxEntityAgeMs'])!) {
    return 'STALE_ENTITY';
  }
  if (source != 'simulation' || value['quality'] != 'simulation') {
    return 'ENTITY_QUALITY_INSUFFICIENT';
  }
  return null;
}

/// Evaluates RDR-03A geometry for synthetic test data. The visual and voice
/// fields reproduce geometric threshold classifications for parity snapshots.
/// The evaluator has no actuator, source trust verdict, or runtime integration.
RadarFields evaluateForwardRadarFixture(SyntheticForwardRadarFixture fixture) {
  final raw = fixture.input;
  final input = raw is Map ? raw : null;
  final policy = _policy(input?['policy']);
  final now = _stamp(input?['nowMs']);
  final rawVehicle = input?['vehicle'];
  final vehicle = rawVehicle is Map ? rawVehicle : null;
  final position = _position(vehicle?['position']);
  final rawEntities = input?['entities'];
  final entities = rawEntities is List ? rawEntities : const [];
  final issues = <RadarFields>[];
  void add(String code, [String severity = 'invalid']) {
    issues.add({'code': code, 'severity': severity});
  }

  if (input == null) add('INVALID_INPUT');
  if (input?['scope'] != 'simulation') add('UNSUPPORTED_SCOPE');
  if (policy == null) add('INVALID_POLICY');
  if (now == null) add('INVALID_TIME');
  if (rawEntities is! List) add('INVALID_ENTITIES');
  if (position == null) add('INVALID_VEHICLE_POSITION');

  RadarFields? configuration;
  final rawHeading = vehicle?['heading'];
  final heading = rawHeading is Map ? rawHeading : null;
  final headingDegrees = _heading(heading?['degrees']);
  if (policy != null && now != null) {
    final futureSkew = _stamp(policy['maxFutureSkewMs'])!;
    final maxSampleAge = _stamp(policy['maxSampleAgeMs'])!;
    final timestamp = _stamp(vehicle?['timestamp']);
    if (timestamp == null || timestamp - now > futureSkew) {
      add('INVALID_VEHICLE_TIMESTAMP');
    } else if (now - timestamp > maxSampleAge) {
      add('STALE_POSITION', 'insufficient');
    }

    final q = vehicle?['positionQuality'];
    final accuracy = q is Map ? _stamp(q['accuracyM']) : null;
    if (q is! Map ||
        !const {'simulation', 'geolocation', 'unknown'}.contains(q['source']) ||
        !_qualities.contains(q['status']) ||
        accuracy == null) {
      add('INVALID_POSITION_QUALITY');
    } else if (q['source'] != 'simulation' ||
        q['status'] != 'simulation' ||
        accuracy > _stamp(policy['maxPositionAccuracyM'])!) {
      add('POSITION_QUALITY_INSUFFICIENT', 'insufficient');
    }

    if (heading == null ||
        heading['degrees'] == null ||
        heading['quality'] == 'unavailable') {
      add('HEADING_UNAVAILABLE', 'insufficient');
    } else {
      if (headingDegrees == null) add('INVALID_HEADING');
      final headingTime = _stamp(heading['timestamp']);
      if (!const {'simulation', 'geolocation'}.contains(heading['source']) ||
          !_qualities.contains(heading['quality']) ||
          headingTime == null ||
          headingTime - now > futureSkew) {
        add('INVALID_HEADING_METADATA');
      } else {
        if (now - headingTime > maxSampleAge) {
          add('STALE_HEADING', 'insufficient');
        }
        if (headingTime != timestamp) {
          add('HEADING_SAMPLE_MISMATCH', 'insufficient');
        }
        if (heading['source'] != 'simulation' ||
            heading['quality'] != 'simulation') {
          add('HEADING_QUALITY_INSUFFICIENT', 'insufficient');
        }
      }
    }

    final speed = _stamp(vehicle?['speedKmh']);
    final maxSpeed = _stamp(policy['maxSpeedKmh'])!;
    if (speed == null) {
      add('INVALID_SPEED');
    } else if (speed > maxSpeed) {
      add('SPEED_OUT_OF_POLICY_RANGE');
    } else {
      final band = radarSpeedPolicy(speed, maxSpeed)!;
      configuration = {
        ...band,
        'halfFovDeg': (band['totalFovDeg'] as num) / 2,
        'detectionRangeM': _stamp(policy['detectionRangeM']),
        'angleToleranceDeg': radarAngleEpsilonDeg,
        'distanceToleranceM': radarDistanceEpsilonM,
      };
    }
  }

  final seen = <String>{};
  final duplicates = <String>{};
  for (final entity in entities) {
    final id = entity is Map ? _entityId(entity['id']) : null;
    if (id != null && !seen.add(id)) duplicates.add(id);
  }
  var rejected = false;
  final evaluated = <RadarFields>[];
  for (final entity in entities) {
    if (issues.isNotEmpty) {
      evaluated.add(_unevaluated(entity, issues.first['code'] as String));
      continue;
    }
    final problem = _entityIssue(entity, policy!, now!, duplicates);
    if (problem != null) {
      rejected = true;
      evaluated.add(_unevaluated(entity, problem));
      continue;
    }

    final target = _position((entity as Map)['position'])!;
    final distance = _distance(position!, target);
    if (distance == null) {
      rejected = true;
      evaluated.add(_unevaluated(entity, 'GEOMETRY_UNAVAILABLE'));
      continue;
    }
    final bearing = _bearing(position, target, distance);
    final difference = radarAngleDifference(headingDegrees, bearing);
    final limits = configuration!;
    final insideRange = _within(distance, limits['detectionRangeM'] as num);
    final insideFov = difference == null
        ? null
        : difference <= (limits['halfFovDeg'] as num) + radarAngleEpsilonDeg;
    final result = _unevaluated(entity, 'OUTSIDE_WARNING_THRESHOLD')
      ..['geographicDistanceM'] = distance
      ..['bearingDeg'] = bearing
      ..['angularDifferenceDeg'] = difference
      ..['insideFov'] = insideFov
      ..['insideDetectionRange'] = insideRange;
    if (bearing == null) {
      rejected = true;
      result['reason'] = 'BEARING_UNDEFINED';
    } else if (!insideRange) {
      result['reason'] = 'OUTSIDE_DETECTION_RANGE';
    } else if (insideFov != true) {
      result['reason'] = 'OUTSIDE_FOV';
    } else if (entity['type'] == 'TRAFFIC_SIGN') {
      result['reason'] = 'TRAFFIC_SIGN_GEOMETRY_ONLY';
    } else {
      final visual = _within(distance, limits['visualThresholdM'] as num);
      final voice = _within(distance, limits['voiceThresholdM'] as num);
      result['visualEligible'] = visual;
      result['voiceEligible'] = voice;
      result['warning'] = voice ? 'VOICE' : (visual ? 'VISUAL' : 'NONE');
      if (visual) result['reason'] = null;
    }
    evaluated.add(result);
  }

  evaluated.sort((a, b) {
    final idOrder = ((a['entityId'] as String?) ?? '').compareTo(
      (b['entityId'] as String?) ?? '',
    );
    // Same-ID and missing-ID evaluations only have null geometry.
    return idOrder == 0 ? jsonEncode(a).compareTo(jsonEncode(b)) : idOrder;
  });
  final invalid = issues.any((issue) => issue['severity'] == 'invalid');
  final degraded = issues.isNotEmpty || rejected;
  return {
    'status': invalid ? 'UNAVAILABLE' : (degraded ? 'DEGRADED' : 'AVAILABLE'),
    'policyVersion': policy == null ? null : radarPolicyVersion,
    'evaluatedAtMs': now,
    'configuration': configuration,
    'inputValidation': {'valid': issues.isEmpty, 'issues': issues},
    'quality': invalid ? 'invalid' : (degraded ? 'insufficient' : 'simulation'),
    'entities': evaluated,
  };
}
