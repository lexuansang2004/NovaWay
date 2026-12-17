import 'dart:convert';
import 'dart:math' as math;

import 'forward_radar.dart' show radarDistanceMeters;

const collisionPolicyVersion = 'rdr-03b-simulation-v1';
const _distanceCushionM = 1e-6;
const _timeCushionS = 1e-6;
const _speedResolutionMps = 1e-9;
const _squaredRelativeTolerance = 1e-12;

typedef CollisionFields = Map<String, Object?>;
typedef _Vec2 = ({double east, double north});
typedef _Vec3 = ({double x, double y, double z});
typedef _Frame = ({_Vec3 east, _Vec3 north, _Vec3 up, _Vec3 ecef});
typedef _Issue = ({String status, String reason});

/// Explicit test boundary outside the payload. This envelope grants neither
/// source approval nor permission to dispatch a warning.
final class SyntheticCollisionRiskFixture {
  const SyntheticCollisionRiskFixture.fromTestFixture(this.input);

  final Object? input;
}

const _qualities = {'simulation', 'unknown', 'unavailable'};
const _sources = {'simulation', 'geolocation', 'external', 'unknown'};
const _types = {
  'TRAFFIC_SIGN',
  'ROAD_HAZARD',
  'STATIC_OBSTACLE',
  'DYNAMIC_OBJECT',
};
const _nonnegativeLimits = [
  'maxEgoAgeMs',
  'maxEntityAgeMs',
  'allowedTimestampSkewMs',
  'maxPositionAccuracyM',
  'maxPlanarityErrorM',
];
// ECMAScript trim whitespace for parity with the Web ID validation.
final _nonWhitespace = RegExp(
  r'[^\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]',
);

CollisionFields? _record(Object? value) =>
    value is CollisionFields ? value : null;

double? _finite(Object? value) =>
    value is num && value.isFinite ? value.toDouble() : null;

double? _nonnegative(Object? value) {
  final number = _finite(value);
  return number != null && number >= 0 ? number : null;
}

double? _positive(Object? value) {
  final number = _finite(value);
  return number != null && number > 0 ? number : null;
}

double _number(CollisionFields value, String key) =>
    (value[key] as num).toDouble();

String? _label(Object? value) =>
    value is String && value.length <= 200 && _nonWhitespace.hasMatch(value)
    ? value
    : null;

_Vec2? _vector(Object? value) {
  final fields = _record(value);
  final east = _finite(fields?['east']);
  final north = _finite(fields?['north']);
  return east == null || north == null ? null : (east: east, north: north);
}

CollisionFields _vectorFields(_Vec2 v) => {'east': v.east, 'north': v.north};

double _hypot(double x, double y) {
  final scale = math.max(x.abs(), y.abs());
  if (scale == 0 || !scale.isFinite) return scale;
  final a = x / scale, b = y / scale;
  return math.sqrt(a * a + b * b) * scale;
}

double _dot2(_Vec2 a, _Vec2 b) => a.east * b.east + a.north * b.north;

_Issue _invalid(String reason) => (status: 'INVALID_INPUT', reason: reason);
_Issue _unknown(String reason) => (status: 'UNKNOWN', reason: reason);

CollisionFields _ttc(String status, String reason, [double? seconds]) => {
  'status': status,
  'seconds': seconds,
  'reason': reason,
};

CollisionFields _emptySolution(CollisionFields ttc) => {
  'ttc': ttc,
  'centerDistanceM': null,
  'effectiveDistanceM': null,
  'approaching': null,
  'closestApproachTimeS': null,
  'closestApproachDistanceM': null,
};

/// First contact under constant relative velocity in synthetic ENU coordinates.
CollisionFields solveCollisionContact(
  Object? relativePosition,
  Object? relativeVelocity,
  Object? combinedRadiusM,
  Object? predictionHorizonS,
) {
  final position = _vector(relativePosition);
  final velocity = _vector(relativeVelocity);
  final radius = _positive(combinedRadiusM);
  final horizon = _positive(predictionHorizonS);
  if (position == null ||
      velocity == null ||
      radius == null ||
      horizon == null) {
    return _emptySolution(_ttc('INVALID_INPUT', 'INVALID_COLLISION_GEOMETRY'));
  }
  return _solve(position, velocity, radius, horizon);
}

CollisionFields _solve(_Vec2 r, _Vec2 u, double radius, double horizon) {
  CollisionFields overflow() =>
      _emptySolution(_ttc('INVALID_INPUT', 'NUMERICAL_OVERFLOW'));

  final center = _hypot(r.east, r.north);
  final speed = _hypot(u.east, u.north);
  final p = _dot2(r, u);
  final a = _dot2(u, u);
  final c = (center - radius) * (center + radius);
  final radiusSq = radius * radius;
  if (![center, speed, p, a, c, radiusSq].every((value) => value.isFinite)) {
    return overflow();
  }
  final approachTime = a == 0 ? 0.0 : math.max(0.0, math.min(horizon, -p / a));
  final closestDistance = _hypot(
    r.east + u.east * approachTime,
    r.north + u.north * approachTime,
  );
  if (!closestDistance.isFinite) return overflow();

  final result = <String, Object?>{
    'ttc': _ttc('NO_PREDICTED_COLLISION', 'NOT_APPROACHING'),
    'centerDistanceM': center,
    'effectiveDistanceM': math.max(0.0, center - radius),
    'approaching': center > 0 && -p / center > _speedResolutionMps,
    'closestApproachTimeS': approachTime,
    'closestApproachDistanceM': closestDistance,
  };
  if (center <= radius) {
    return result..['ttc'] = _ttc('VALID', 'CURRENT_CONTACT', 0);
  }
  if (speed == 0 || p >= 0) return result;
  if (speed < _speedResolutionMps) {
    return result..['ttc'] = _ttc('UNKNOWN', 'RELATIVE_VELOCITY_UNRESOLVED');
  }

  final cross = r.east * u.north - r.north * u.east;
  final closestLineSquared = cross * cross / a;
  final gap = radiusSq - closestLineSquared;
  if (![cross, closestLineSquared, gap].every((value) => value.isFinite)) {
    return overflow();
  }
  final tolerance =
      _squaredRelativeTolerance *
      math.max(1.0, math.max(radiusSq, closestLineSquared));
  if (gap != 0 && gap.abs() <= tolerance) {
    return result..['ttc'] = _ttc('UNKNOWN', 'TANGENCY_UNRESOLVED');
  }
  if (gap < 0) {
    return result
      ..['ttc'] = _ttc('NO_PREDICTED_COLLISION', 'PATHS_DO_NOT_INTERSECT');
  }

  // Stable roots of a*t² + 2*p*t + c = 0, following RDR-03B.
  final q = -p + speed * math.sqrt(gap);
  if (_positive(q) == null) {
    return result..['ttc'] = _ttc('UNKNOWN', 'CONTACT_TIME_UNRESOLVED');
  }
  final first = math.min(q / a, c / q);
  if (_positive(first) == null) {
    return result..['ttc'] = _ttc('UNKNOWN', 'CONTACT_TIME_UNRESOLVED');
  }
  if (first > horizon) {
    return result
      ..['ttc'] = _ttc('NO_PREDICTED_COLLISION', 'OUTSIDE_PREDICTION_HORIZON');
  }
  return result..['ttc'] = _ttc('VALID', 'FUTURE_CONTACT', first);
}

double? collisionSpeedMpsFromKmh(Object? speedKmh) {
  final speed = _nonnegative(speedKmh);
  return speed == null ? null : speed / 3.6;
}

bool _validPosition(Object? value) {
  final position = _record(value);
  final latitude = _finite(position?['latitude']);
  final longitude = _finite(position?['longitude']);
  return latitude != null &&
      latitude.abs() <= 90 &&
      longitude != null &&
      longitude.abs() <= 180;
}

CollisionFields? _policy(Object? value) {
  final policy = _record(value);
  if (policy == null || policy['version'] != collisionPolicyVersion) {
    return null;
  }
  final range = _positive(policy['maxModelRangeM']);
  final latitude = _positive(policy['maxAbsLatitudeDeg']);
  if (range == null ||
      range > 1000 ||
      latitude == null ||
      latitude > 80 ||
      _positive(policy['predictionHorizonS']) == null ||
      _positive(policy['maxSpeedMps']) == null) {
    return null;
  }
  return _nonnegativeLimits.every((key) => _nonnegative(policy[key]) != null)
      ? policy
      : null;
}

double _dot3(_Vec3 a, _Vec3 b) => a.x * b.x + a.y * b.y + a.z * b.z;

_Frame _frame(CollisionFields position) {
  final lat = _number(position, 'latitude') * math.pi / 180;
  final lon = _number(position, 'longitude') * math.pi / 180;
  final s = math.sin(lat),
      c = math.cos(lat),
      sl = math.sin(lon),
      cl = math.cos(lon);
  const eccentricitySquared = (1 / 298.257223563) * (2 - 1 / 298.257223563);
  final n = 6378137 / math.sqrt(1 - eccentricitySquared * s * s);
  return (
    east: (x: -sl, y: cl, z: 0),
    north: (x: -s * cl, y: -s * sl, z: c),
    up: (x: c * cl, y: c * sl, z: s),
    ecef: (x: n * c * cl, y: n * c * sl, z: n * (1 - eccentricitySquared) * s),
  );
}

_Vec3 _project(_Vec3 vector, _Frame origin) => (
  x: _dot3(vector, origin.east),
  y: _dot3(vector, origin.north),
  z: _dot3(vector, origin.up),
);

_Vec3 _localVelocity(CollisionFields body, _Frame basis, _Frame origin) {
  final motion = body['motion'] as CollisionFields;
  if (motion['kind'] == 'confirmed-static') return (x: 0, y: 0, z: 0);
  final heading = motion['heading'] as CollisionFields;
  final angle = _number(heading, 'degrees') * math.pi / 180;
  final speed = _number(motion, 'speedMps');
  final sin = math.sin(angle), cos = math.cos(angle);
  double axis(double east, double north) => speed * (sin * east + cos * north);
  return _project((
    x: axis(basis.east.x, basis.north.x),
    y: axis(basis.east.y, basis.north.y),
    z: axis(basis.east.z, basis.north.z),
  ), origin);
}

_Issue? _validateBody(
  CollisionFields? body,
  Object? timestampValue,
  double now,
  CollisionFields policy,
  bool isStatic,
  double maxAge,
) {
  if (body == null) return _unknown('MISSING_BODY');
  if (!_validPosition(body['position'])) return _invalid('INVALID_POSITION');
  if (timestampValue == null) return _unknown('MISSING_TIMESTAMP');
  final timestamp = _nonnegative(timestampValue);
  if (timestamp == null || timestamp > now) {
    return _invalid('INVALID_OR_FUTURE_TIMESTAMP');
  }
  if (now - timestamp > maxAge) return _unknown('STALE_SAMPLE');

  final source = body['source'], quality = body['quality'];
  if (source == null || quality == null) return _unknown('MISSING_QUALITY');
  if (!_sources.contains(source) || !_qualities.contains(quality)) {
    return _invalid('INVALID_QUALITY');
  }
  if (source != 'simulation' || quality != 'simulation') {
    return _unknown('SYNTHETIC_QUALITY_REQUIRED');
  }
  final accuracyValue = body['positionAccuracyM'];
  if (accuracyValue == null) return _unknown('MISSING_ACCURACY');
  final accuracy = _nonnegative(accuracyValue);
  if (accuracy == null) return _invalid('INVALID_ACCURACY');
  if (accuracy > _number(policy, 'maxPositionAccuracyM')) {
    return _unknown('POSITION_ACCURACY_INSUFFICIENT');
  }
  if (body['surface'] != 'synthetic-common-surface' ||
      _label(body['surfaceId']) == null) {
    return _unknown('COMMON_SURFACE_UNCONFIRMED');
  }
  final geometry = _record(body['geometry']);
  if (geometry == null) return _unknown('MISSING_COLLISION_GEOMETRY');
  if (_nonnegative(geometry['radiusM']) == null ||
      !_sources.contains(geometry['source']) ||
      !_qualities.contains(geometry['quality'])) {
    return _invalid('INVALID_COLLISION_GEOMETRY');
  }
  if (geometry['source'] != 'simulation' ||
      geometry['quality'] != 'simulation') {
    return _unknown('GEOMETRY_QUALITY_INSUFFICIENT');
  }

  final motion = _record(body['motion']);
  if (motion == null) return _unknown('MISSING_MOTION');
  final kind = motion['kind'], validity = motion['validity'];
  if (!const {'velocity', 'confirmed-static'}.contains(kind) ||
      !const {'valid', 'unknown'}.contains(validity)) {
    return _invalid('INVALID_MOTION');
  }
  if (validity != 'valid') return _unknown('MOTION_QUALITY_INSUFFICIENT');
  final motionTimeValue = motion['timestamp'];
  if (motionTimeValue == null) return _unknown('MISSING_MOTION_TIMESTAMP');
  final motionTime = _nonnegative(motionTimeValue);
  if (motionTime == null || motionTime > now) {
    return _invalid('INVALID_MOTION_TIMESTAMP');
  }
  if (motionTime != timestamp) return _unknown('MOTION_SAMPLE_MISMATCH');
  final speedValue = motion['speedMps'];
  if (kind == 'confirmed-static') {
    return !isStatic || (speedValue != null && speedValue != 0)
        ? _invalid('STATIC_MOTION_CONTRADICTION')
        : null;
  }
  if (speedValue == null) return _unknown('MISSING_VELOCITY');
  final speed = _nonnegative(speedValue);
  if (speed == null || speed > _number(policy, 'maxSpeedMps')) {
    return _invalid('INVALID_SPEED');
  }
  final heading = _record(motion['heading']);
  if (heading == null || heading['degrees'] == null) {
    return _unknown('HEADING_UNAVAILABLE');
  }
  final degrees = _nonnegative(heading['degrees']);
  if (degrees == null || degrees >= 360) return _invalid('INVALID_HEADING');
  final headingTime = _nonnegative(heading['timestamp']);
  if (!const {'simulation', 'geolocation'}.contains(heading['source']) ||
      !_qualities.contains(heading['quality']) ||
      headingTime == null ||
      headingTime > now) {
    return _invalid('INVALID_HEADING_METADATA');
  }
  if (headingTime != timestamp) return _unknown('HEADING_SAMPLE_MISMATCH');
  if (heading['source'] != 'simulation' || heading['quality'] != 'simulation') {
    return _unknown('HEADING_QUALITY_INSUFFICIENT');
  }
  return null;
}

CollisionFields _unevaluated(CollisionFields? track, _Issue issue) {
  final type = track?['type'];
  return {
    ..._emptySolution(_ttc(issue.status, issue.reason)),
    'entityId': _label(track?['id']),
    'type': _types.contains(type) ? type : null,
    'observedGeographicDistanceM': null,
    'relativePositionM': null,
    'relativeVelocityMps': null,
    'combinedRadiusM': null,
    'alignmentS': null,
    'projectionLossM': null,
    'emergencyEligible': false,
    'eligibilityReasons': <String>[],
    'risk': issue.status,
  };
}

_Vec3 _aligned(_Vec3 from, _Vec3 velocity, double age) => (
  x: from.x + velocity.x * age,
  y: from.y + velocity.y * age,
  z: from.z + velocity.z * age,
);

CollisionFields _evaluateTrack(
  CollisionFields track,
  CollisionFields ego,
  double now,
  CollisionFields policy,
) {
  final type = track['type'];
  if (type == 'TRAFFIC_SIGN' || type == 'ROAD_HAZARD') {
    return _unevaluated(track, _unknown('ENTITY_TYPE_EXCLUDED'))
      ..['risk'] = 'NOT_APPLICABLE';
  }
  final staticTrack = type == 'STATIC_OBSTACLE';
  final problem = _validateBody(
    track,
    track['observedAt'],
    now,
    policy,
    staticTrack,
    _number(policy, 'maxEntityAgeMs'),
  );
  if (problem != null) return _unevaluated(track, problem);
  if (staticTrack &&
      (track['motion'] as CollisionFields)['kind'] != 'confirmed-static') {
    return _unevaluated(track, _unknown('STATIC_STATE_UNCONFIRMED'));
  }
  if (track['surfaceId'] != ego['surfaceId']) {
    return _unevaluated(track, _unknown('SURFACE_MISMATCH'));
  }
  final egoTime = _number(ego, 'timestamp'),
      trackTime = _number(track, 'observedAt');
  if ((egoTime - trackTime).abs() > _number(policy, 'allowedTimestampSkewMs')) {
    return _unevaluated(track, _unknown('TRACK_TIMESTAMP_SKEW'));
  }

  CollisionFields outsideModel() =>
      _unevaluated(track, _unknown('OUTSIDE_LOCAL_MODEL'));
  final egoPosition = ego['position'] as CollisionFields;
  final trackPosition = track['position'] as CollisionFields;
  final latitudeLimit = _number(policy, 'maxAbsLatitudeDeg');
  if (_number(egoPosition, 'latitude').abs() > latitudeLimit ||
      _number(trackPosition, 'latitude').abs() > latitudeLimit) {
    return outsideModel();
  }
  final range = _number(policy, 'maxModelRangeM');
  final observed = radarDistanceMeters(egoPosition, trackPosition);
  if (observed == null || observed > range) return outsideModel();

  final origin = _frame(egoPosition), target = _frame(trackPosition);
  final objectPosition = _project((
    x: target.ecef.x - origin.ecef.x,
    y: target.ecef.y - origin.ecef.y,
    z: target.ecef.z - origin.ecef.z,
  ), origin);
  final ev = _localVelocity(ego, origin, origin);
  final ov = _localVelocity(track, target, origin);
  final egoAge = (now - egoTime) / 1000, trackAge = (now - trackTime) / 1000;
  final ep = _aligned((x: 0, y: 0, z: 0), ev, egoAge);
  final op = _aligned(objectPosition, ov, trackAge);
  final horizon = _number(policy, 'predictionHorizonS');
  var projectionLoss = 0.0;
  for (final point in [
    ep,
    op,
    _aligned(ep, ev, horizon),
    _aligned(op, ov, horizon),
  ]) {
    if (!point.x.isFinite ||
        !point.y.isFinite ||
        !point.z.isFinite ||
        _hypot(point.x, point.y) > range) {
      return outsideModel();
    }
    projectionLoss = math.max(projectionLoss, point.z.abs());
  }
  if (projectionLoss > _number(policy, 'maxPlanarityErrorM')) {
    return outsideModel();
  }

  final r = (east: op.x - ep.x, north: op.y - ep.y);
  final u = (east: ov.x - ev.x, north: ov.y - ev.y);
  final combined =
      _number(ego['geometry'] as CollisionFields, 'radiusM') +
      _number(track['geometry'] as CollisionFields, 'radiusM');
  if (_positive(combined) == null || combined > range) {
    return _unevaluated(track, _invalid('INVALID_COMBINED_RADIUS'));
  }
  final solution = _solve(r, u, combined, horizon);
  final ttc = solution['ttc'] as CollisionFields;
  final result = <String, Object?>{
    ..._unevaluated(track, _unknown('UNEVALUATED')),
    ...solution,
    'observedGeographicDistanceM': observed,
    'relativePositionM': _vectorFields(r),
    'relativeVelocityMps': _vectorFields(u),
    'combinedRadiusM': combined,
    'alignmentS': {'ego': egoAge, 'entity': trackAge},
    'projectionLossM': projectionLoss,
  };
  if (ttc['status'] != 'VALID') return result..['risk'] = ttc['status'];
  if (solution['approaching'] != true) {
    return result
      ..['risk'] = ttc['reason'] == 'CURRENT_CONTACT'
          ? 'CURRENT_CONTACT_NOT_APPROACHING'
          : 'PREDICTED_COLLISION';
  }
  final reasons = <String>[
    if (_number(solution, 'effectiveDistanceM') < 30 - _distanceCushionM)
      'EFFECTIVE_DISTANCE_LT_30M',
    if (_number(ttc, 'seconds') < 2.5 - _timeCushionS) 'TTC_LT_2_5S',
  ];
  return result
    ..['eligibilityReasons'] = reasons
    ..['emergencyEligible'] = reasons.isNotEmpty
    ..['risk'] = reasons.isNotEmpty
        ? 'EMERGENCY_ELIGIBLE'
        : 'PREDICTED_COLLISION';
}

/// Stateless simulation evaluation. Eligibility is a geometric classification
/// for parity with RDR-03B. This module owns no Encounter or alert lifecycle.
CollisionFields evaluateCollisionRiskFixture(
  SyntheticCollisionRiskFixture fixture,
) {
  final input = _record(fixture.input);
  final now = _nonnegative(input?['nowMs']);
  final policy = _policy(input?['policy']);
  final ego = _record(input?['ego']);
  final candidates = input?['tracks'];
  final tracks = candidates is List ? candidates : const [];
  final issues = <_Issue>[
    if (input?['scope'] != 'simulation') _invalid('SIMULATION_SCOPE_REQUIRED'),
    if (now == null) _invalid('INVALID_EVALUATION_TIME'),
    if (policy == null) _invalid('INVALID_POLICY'),
    if (candidates is! List) _invalid('INVALID_TRACKS'),
  ];
  if (policy != null && now != null) {
    final problem = _validateBody(
      ego,
      ego?['timestamp'],
      now,
      policy,
      false,
      _number(policy, 'maxEgoAgeMs'),
    );
    if (problem != null) issues.add(problem);
  }
  final seen = <String>{};
  final duplicates = <String>{};
  for (final value in tracks) {
    final id = _label(_record(value)?['id']);
    if (id != null && !seen.add(id)) duplicates.add(id);
  }
  final evaluated = <CollisionFields>[];
  for (final value in tracks) {
    final track = _record(value);
    if (issues.isNotEmpty) {
      evaluated.add(_unevaluated(track, issues.first));
    } else if (track == null ||
        _label(track['id']) == null ||
        !_types.contains(track['type'])) {
      evaluated.add(_unevaluated(track, _invalid('INVALID_ENTITY_METADATA')));
    } else if (duplicates.contains(track['id'])) {
      evaluated.add(_unevaluated(track, _invalid('DUPLICATE_ENTITY_ID')));
    } else {
      evaluated.add(_evaluateTrack(track, ego!, now!, policy!));
    }
  }
  evaluated.sort((a, b) {
    final byId = ((a['entityId'] as String?) ?? '').compareTo(
      (b['entityId'] as String?) ?? '',
    );
    // Duplicate or missing IDs only have unevaluated geometry.
    return byId == 0 ? jsonEncode(a).compareTo(jsonEncode(b)) : byId;
  });
  final invalid = issues.any((issue) => issue.status == 'INVALID_INPUT');
  final degraded =
      issues.isNotEmpty ||
      evaluated.any(
        (track) => const {'UNKNOWN', 'INVALID_INPUT'}.contains(track['risk']),
      );
  return {
    'status': invalid ? 'UNAVAILABLE' : (degraded ? 'DEGRADED' : 'AVAILABLE'),
    'evaluatedAtMs': now,
    'policyVersion': policy?['version'],
    'issues': [
      for (final issue in issues)
        {'status': issue.status, 'reason': issue.reason},
    ],
    'tracks': evaluated,
  };
}
