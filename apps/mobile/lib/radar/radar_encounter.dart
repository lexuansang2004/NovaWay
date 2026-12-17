import 'dart:convert';
import 'dart:math' as math;

const encounterPolicyVersion = 'rdr-03c-simulation-v1';
const _radarPolicyVersion = 'rdr-03a-simulation-v1';
const _collisionPolicyVersion = 'rdr-03b-simulation-v1';
const _maxSafeInteger = 9007199254740991;

/// JSON-shaped simulation contract. Validation happens at the boundary so
/// malformed input fails closed and the state can be replayed across runtimes.
typedef EncounterObject = Map<String, dynamic>;

const _policyFields = <String>[
  'exitMarginM',
  'levelHoldMs',
  'missingGraceMs',
  'encounterTtlMs',
  'closedRetentionMs',
  'candidateTtlMs',
  'emergencyValidityMs',
  'admissionAfterMs',
  'resolveAfterMs',
  'passAfterMs',
  'reentryAfterMs',
  'evidenceGapMs',
  'confirmationSamples',
  'reentryDistanceM',
  'minReentryTravelM',
  'minPassTravelM',
  'minApproachDistanceM',
  'maxEncounters',
  'maxEntitiesPerTick',
];
const _durationFields = <String>[
  'levelHoldMs',
  'missingGraceMs',
  'encounterTtlMs',
  'closedRetentionMs',
  'candidateTtlMs',
  'emergencyValidityMs',
  'admissionAfterMs',
  'resolveAfterMs',
  'passAfterMs',
  'reentryAfterMs',
  'evidenceGapMs',
];

const _hazards = {'DYNAMIC_OBJECT', 'STATIC_OBSTACLE', 'ROAD_HAZARD'};
const _terminalStatuses = {'DELIVERED', 'CANCELLED', 'EXPIRED'};
const _candidateStatuses = {'ELIGIBLE', 'PENDING', ..._terminalStatuses};
const _closedLifecycles = {'PASSED', 'EXPIRED'};
const _ackStatuses = {
  'accepted': 'PENDING',
  'delivered': 'DELIVERED',
  'cancelled': 'CANCELLED',
};
final _nonWhitespace = RegExp(
  r'[^\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]',
);

bool _finite(Object? value) => value is num && value.isFinite;
bool _number(Object? value) =>
    value is num && value.isFinite && value >= 0 && value <= _maxSafeInteger;
bool _positive(Object? value) => _number(value) && (value as num) > 0;
bool _count(Object? value) =>
    _positive(value) && (value as num).truncateToDouble() == value;
bool _label(Object? value) =>
    value is String && value.length <= 200 && _nonWhitespace.hasMatch(value);
bool _closed(EncounterObject encounter) =>
    _closedLifecycles.contains(encounter['lifecycle']);
bool _terminal(EncounterObject candidate) =>
    _terminalStatuses.contains(candidate['status']);

bool _nullable(
  EncounterObject object,
  String key,
  bool Function(Object?) valid,
) => object.containsKey(key) && (object[key] == null || valid(object[key]));
num _n(EncounterObject object, String key) => object[key] as num;
String _s(EncounterObject object, String key) => object[key] as String;
EncounterObject? _object(Object? value) =>
    value is EncounterObject ? value : null;
int _length(Object? value) => value is List ? value.length : 0;

// JSON.stringify's Number spelling is part of IDs and policy fingerprints.
String _numberKey(num value) {
  final number = value.toDouble();
  if (number == number.truncateToDouble()) return number.toInt().toString();
  final text = number.toString();
  if (!text.contains('e')) return text;
  final parts = text.split('e');
  final exponent = int.parse(parts[1]);
  if (exponent == -6) return '0.00000${parts[0].replaceFirst('.', '')}';
  return '${parts[0]}e$exponent';
}

String _identity(List<Object> parts) =>
    '[${parts.map((value) => value is num ? _numberKey(value) : jsonEncode(value)).join(',')}]';

Object? _copyValue(Object? value) {
  if (value is EncounterObject) return _copy(value);
  if (value is List) return value.map(_copyValue).toList();
  return value;
}

EncounterObject _copy(EncounterObject value) =>
    value.map((key, item) => MapEntry(key, _copyValue(item)));

EncounterObject createRadarEncounterState(String runId) => {
  'version': encounterPolicyVersion,
  'runId': runId,
  'lastNowMs': null,
  'policyKey': null,
  'encounters': <EncounterObject>[],
};

bool _validPolicy(EncounterObject? p) {
  if (p == null ||
      p['version'] != encounterPolicyVersion ||
      !_policyFields.every(
        (key) => switch (key) {
          'exitMarginM' || 'admissionAfterMs' => _number(p[key]),
          'confirmationSamples' ||
          'maxEncounters' ||
          'maxEntitiesPerTick' => _count(p[key]),
          _ => _positive(p[key]),
        },
      )) {
    return false;
  }
  return _n(p, 'confirmationSamples') >= 2 &&
      _n(p, 'candidateTtlMs') <= _n(p, 'encounterTtlMs') &&
      _n(p, 'emergencyValidityMs') <= _n(p, 'encounterTtlMs') &&
      _n(p, 'resolveAfterMs') < _n(p, 'emergencyValidityMs');
}

bool _validProof(Object? proof) =>
    proof is EncounterObject &&
    [
      'since',
      'at',
      'distanceM',
      'travelledM',
    ].every((key) => _number(proof[key])) &&
    _count(proof['count']) &&
    _n(proof, 'at') >= _n(proof, 'since');

bool _validCandidate(Object? candidate, String encounterId) =>
    candidate is EncounterObject &&
    candidate['id'] is String &&
    candidate['encounterId'] == encounterId &&
    _nullable(candidate, 'episodeId', (value) => value is String) &&
    {'HAZARD', 'EMERGENCY'}.contains(candidate['kind']) &&
    _candidateStatuses.contains(candidate['status']) &&
    [
      'createdAtMs',
      'expiresAtMs',
      'updatedAtMs',
    ].every((key) => _number(candidate[key])) &&
    _n(candidate, 'expiresAtMs') >= _n(candidate, 'createdAtMs') &&
    candidate['reason'] is String &&
    _nullable(
      candidate,
      'deliveryEvidence',
      (value) => value == 'consumer-ack',
    );

bool _validEpisode(Object? value, String encounterId, num lastNow) {
  if (value is! EncounterObject ||
      value['id'] is! String ||
      !{'ACTIVE', 'RESOLVING', 'RESOLVED'}.contains(value['phase']) ||
      !{
        'confirmed',
        'clear',
        'unknown',
        'missing',
      }.contains(value['evidence']) ||
      !_number(value['startedAtMs']) ||
      !_number(value['lastConfirmedAtMs']) ||
      !_nullable(value, 'endedAtMs', _number) ||
      !_nullable(value, 'clearProof', _validProof) ||
      !_validCandidate(value['candidate'], encounterId)) {
    return false;
  }
  final id = _s(value, 'id');
  final candidate = value['candidate'] as EncounterObject;
  return id == _identity([encounterId, 'episode', _n(value, 'startedAtMs')]) &&
      candidate['kind'] == 'EMERGENCY' &&
      candidate['episodeId'] == id &&
      candidate['id'] == _identity([encounterId, 'EMERGENCY', id]) &&
      _n(value, 'lastConfirmedAtMs') <= lastNow &&
      (value['phase'] == 'RESOLVED') == (value['endedAtMs'] != null);
}

bool _validState(EncounterObject? state) {
  if (state == null ||
      state['version'] != encounterPolicyVersion ||
      !_label(state['runId']) ||
      !_nullable(state, 'lastNowMs', _number) ||
      !_nullable(state, 'policyKey', (v) => v is String) ||
      state['encounters'] is! List) {
    return false;
  }
  final encounters = state['encounters'] as List;
  final lastNow = state['lastNowMs'] as num?;
  if (lastNow == null) return encounters.isEmpty && state['policyKey'] == null;
  final keys = <String>{};
  for (final e in encounters) {
    if (e is! EncounterObject ||
        !_label(e['sourceId']) ||
        !_label(e['entityId']) ||
        !_hazards.contains(e['type']) ||
        !{'NEW', 'TRACKING', ..._closedLifecycles}.contains(e['lifecycle']) ||
        !{'SAFE', 'VISUAL', 'VOICE'}.contains(e['level']) ||
        !{'CONFIRMED', 'UNKNOWN'}.contains(e['quality']) ||
        ![
          'createdAtMs',
          'lastSeenAtMs',
          'lastDistanceM',
          'lastTravelledM',
        ].every((key) => _number(e[key])) ||
        ![
          'closedAtMs',
          'passedTravelledM',
          'lastVisualAtMs',
          'lastVoiceAtMs',
          'visualEntryThresholdM',
          'voiceEntryThresholdM',
          'ttcS',
        ].every((key) => _nullable(e, key, _number)) ||
        !_nullable(e, 'lastTurnId', _label) ||
        !_nullable(e, 'passedTurnId', _label) ||
        e['farArmed'] is! bool ||
        ![
          'admissionProof',
          'passProof',
          'departureProof',
          'returnProof',
        ].every((key) => _nullable(e, key, _validProof))) {
      return false;
    }
    final sourceId = _s(e, 'sourceId');
    final entityId = _s(e, 'entityId');
    final key = _identity([sourceId, entityId]);
    final id = _identity([
      _s(state, 'runId'),
      sourceId,
      entityId,
      _n(e, 'createdAtMs'),
    ]);
    if (e['key'] != key ||
        e['id'] != id ||
        !keys.add(key) ||
        _n(e, 'lastSeenAtMs') > lastNow ||
        [
          'createdAtMs',
          'lastVisualAtMs',
          'lastVoiceAtMs',
          'closedAtMs',
        ].any((key) => e[key] is num && _n(e, key) > lastNow) ||
        !_nullable(
          e,
          'episode',
          (value) => _validEpisode(value, id, lastNow),
        ) ||
        !_nullable(
          e,
          'normalCandidate',
          (value) => _validCandidate(value, id),
        )) {
      return false;
    }
    final normal = _object(e['normalCandidate']);
    if (normal != null &&
        (normal['kind'] != 'HAZARD' ||
            normal['episodeId'] != null ||
            normal['id'] != _identity([id, 'HAZARD']))) {
      return false;
    }
  }
  return true;
}

typedef _Assessment = ({bool known, bool? emergency, num? ttc});
typedef _Observation = ({
  String key,
  String sourceId,
  String entityId,
  String type,
  EncounterObject radar,
  EncounterObject? motion,
  bool trusted,
  bool? emergency,
  num? ttc,
  num visualThreshold,
  num voiceThreshold,
});

bool _validMotion(EncounterObject? motion, double now) =>
    motion != null &&
    motion['timestamp'] == now &&
    motion['quality'] == 'simulation' &&
    {'moving', 'stopped'}.contains(motion['movement']) &&
    motion['positionJump'] == false &&
    _number(motion['travelledM']) &&
    _nullable(motion, 'turnId', _label) &&
    {'synthetic-straight', 'unknown'}.contains(motion['pathModel']);

bool _validRadarEntry(EncounterObject entry) {
  final reason = entry['reason'];
  final visual = entry['visualEligible'], voice = entry['voiceEligible'];
  return entry.containsKey('reason') &&
      (reason == null ||
          {
            'OUTSIDE_FOV',
            'OUTSIDE_DETECTION_RANGE',
            'OUTSIDE_WARNING_THRESHOLD',
            'BEARING_UNDEFINED',
          }.contains(reason)) &&
      _number(entry['geographicDistanceM']) &&
      visual is bool &&
      voice is bool &&
      entry['insideDetectionRange'] is bool &&
      _nullable(entry, 'insideFov', (v) => v is bool) &&
      _nullable(
        entry,
        'angularDifferenceDeg',
        (v) => _number(v) && (v as num) <= 180,
      ) &&
      _nullable(entry, 'bearingDeg', (v) => _number(v) && (v as num) < 360) &&
      (reason == null) == visual &&
      (!voice || visual) &&
      (!(visual || voice) || _inCone(entry)) &&
      entry['warning'] ==
          (voice
              ? 'VOICE'
              : visual
              ? 'VISUAL'
              : 'NONE');
}

bool _inCone(EncounterObject radar) =>
    radar['insideFov'] == true && radar['insideDetectionRange'] == true;

_Assessment _collisionEvidence(EncounterObject? track, String type) {
  const unknown = (known: false, emergency: null, ttc: null);
  if (type == 'ROAD_HAZARD') return (known: true, emergency: false, ttc: null);
  bool vector(Object? value) =>
      value is EncounterObject &&
      _finite(value['east']) &&
      _finite(value['north']);
  final ttc = _object(track?['ttc']);
  final reasons = track?['eligibilityReasons'];
  if (track == null ||
      track['type'] != type ||
      ttc == null ||
      !_number(track['centerDistanceM']) ||
      !_number(track['effectiveDistanceM']) ||
      !_positive(track['combinedRadiusM']) ||
      !_number(track['projectionLossM']) ||
      !vector(track['relativePositionM']) ||
      !vector(track['relativeVelocityMps']) ||
      track['approaching'] is! bool ||
      reasons is! List ||
      reasons.any(
        (reason) =>
            reason != 'EFFECTIVE_DISTANCE_LT_30M' && reason != 'TTC_LT_2_5S',
      )) {
    return unknown;
  }
  if (ttc['status'] == 'NO_PREDICTED_COLLISION' &&
      ttc.containsKey('seconds') &&
      ttc['seconds'] == null &&
      track['risk'] == 'NO_PREDICTED_COLLISION' &&
      track['emergencyEligible'] == false &&
      reasons.isEmpty) {
    return (known: true, emergency: false, ttc: null);
  }
  final seconds = ttc['seconds'];
  if (ttc['status'] != 'VALID' || !_number(seconds)) return unknown;
  if (track['emergencyEligible'] == true &&
      track['risk'] == 'EMERGENCY_ELIGIBLE' &&
      track['approaching'] == true &&
      reasons.isNotEmpty) {
    return (known: true, emergency: true, ttc: seconds as num);
  }
  if (track['emergencyEligible'] == false &&
      reasons.isEmpty &&
      {
        'PREDICTED_COLLISION',
        'CURRENT_CONTACT_NOT_APPROACHING',
      }.contains(track['risk'])) {
    return (known: true, emergency: false, ttc: seconds as num);
  }
  return unknown;
}

bool _emptyList(Object? value) => value is List && value.isEmpty;

Map<String, _Observation> _observations(
  List sources,
  double now,
  List<EncounterObject> diagnostics,
) {
  final result = <String, _Observation>{};
  final sourceCounts = <Object?, int>{};
  for (final source in sources.whereType<EncounterObject>()) {
    final id = source['sourceId'];
    if (_label(id)) {
      sourceCounts.update(id, (count) => count + 1, ifAbsent: () => 1);
    }
  }
  for (final rawSource in sources) {
    final source = _object(rawSource);
    final id = source?['sourceId'];
    if (source == null || !_label(id) || sourceCounts[id]! > 1) {
      diagnostics.add({'code': 'INVALID_OR_DUPLICATE_SOURCE'});
      continue;
    }
    final sourceId = id as String;
    final radar = _object(source['radar']);
    final entities = radar?['entities'];
    if (source['scope'] != 'simulation' || radar == null || entities is! List) {
      diagnostics.add({'code': 'INVALID_RADAR_BATCH', 'sourceId': sourceId});
      continue;
    }
    final entityCounts = <Object?, int>{};
    for (final entity in entities.whereType<EncounterObject>()) {
      final id = entity['entityId'];
      if (_label(id)) {
        entityCounts.update(id, (count) => count + 1, ifAbsent: () => 1);
      }
    }
    final collision = _object(source['collision']);
    final tracks = <Object?, List<EncounterObject>>{};
    final collisionTracks = collision?['tracks'];
    if (collisionTracks is List) {
      for (final track in collisionTracks.whereType<EncounterObject>()) {
        final id = track['entityId'];
        if (_label(id)) tracks.putIfAbsent(id, () => []).add(track);
      }
    }
    final configuration = _object(radar['configuration']);
    final validation = _object(radar['inputValidation']);
    final visual = configuration?['visualThresholdM'],
        voice = configuration?['voiceThresholdM'];
    final radarGood =
        radar['evaluatedAtMs'] == now &&
        radar['policyVersion'] == _radarPolicyVersion &&
        (radar['status'] == 'AVAILABLE' && radar['quality'] == 'simulation' ||
            radar['status'] == 'DEGRADED' &&
                radar['quality'] == 'insufficient') &&
        validation?['valid'] == true &&
        _emptyList(validation?['issues']) &&
        _positive(visual) &&
        _positive(voice) &&
        (voice as num) <= (visual as num) &&
        _number(configuration?['effectiveSpeedKmh']);
    final collisionGood =
        source.containsKey('collision') && source['collision'] == null ||
        collision != null &&
            collision['evaluatedAtMs'] == now &&
            collision['policyVersion'] == _collisionPolicyVersion &&
            {'AVAILABLE', 'DEGRADED'}.contains(collision['status']) &&
            _emptyList(collision['issues']);
    final motion = _object(source['motion']);
    final baseGood = radarGood && collisionGood && _validMotion(motion, now);
    if (!baseGood) {
      diagnostics.add({
        'code': 'UNTRUSTED_OR_UNSYNCHRONIZED_BATCH',
        'sourceId': sourceId,
      });
    }
    for (final raw in entities) {
      final entry = _object(raw);
      final id = entry?['entityId'], type = entry?['type'];
      if (entry == null ||
          !_label(id) ||
          !_hazards.contains(type) ||
          entityCounts[id]! > 1) {
        if (type != 'TRAFFIC_SIGN') {
          diagnostics.add({
            'code': 'INVALID_OR_DUPLICATE_ENTITY',
            'sourceId': sourceId,
          });
        }
        continue;
      }
      final entityId = id as String;
      final hazardType = type as String;
      final items = tracks[entityId];
      final assessment = _collisionEvidence(
        items?.length == 1 ? items!.first : null,
        hazardType,
      );
      final trusted =
          baseGood &&
          _validRadarEntry(entry) &&
          assessment.known &&
          (items == null || items.length == 1);
      final key = _identity([sourceId, entityId]);
      result[key] = (
        key: key,
        sourceId: sourceId,
        entityId: entityId,
        type: hazardType,
        radar: entry,
        motion: motion,
        trusted: trusted,
        emergency: trusted ? assessment.emergency : null,
        ttc: trusted ? assessment.ttc : null,
        visualThreshold: visual is num ? visual : 0,
        voiceThreshold: voice is num ? voice : 0,
      );
      if (!trusted) {
        diagnostics.add({
          'code': 'UNKNOWN_ENTITY_EVIDENCE',
          'sourceId': sourceId,
          'entityId': entityId,
        });
      }
    }
  }
  return result;
}

EncounterObject _newEncounter(String runId, _Observation item, double now) => {
  'id': _identity([runId, item.sourceId, item.entityId, now]),
  'key': item.key,
  'sourceId': item.sourceId,
  'entityId': item.entityId,
  'type': item.type,
  'lifecycle': 'NEW',
  'level': 'SAFE',
  'quality': 'CONFIRMED',
  'createdAtMs': now,
  'lastSeenAtMs': now,
  'closedAtMs': null,
  'lastDistanceM': item.radar['geographicDistanceM'],
  'lastTravelledM': item.motion!['travelledM'],
  'lastTurnId': item.motion!['turnId'],
  'passedTravelledM': null,
  'passedTurnId': null,
  'farArmed': false,
  'lastVisualAtMs': null,
  'lastVoiceAtMs': null,
  'visualEntryThresholdM': null,
  'voiceEntryThresholdM': null,
  'ttcS': null,
  'normalCandidate': null,
  'episode': null,
  'admissionProof': null,
  'passProof': null,
  'departureProof': null,
  'returnProof': null,
};

int _rank(String type, bool emergency) => emergency
    ? 0
    : switch (type) {
        'DYNAMIC_OBJECT' => 1,
        'STATIC_OBSTACLE' => 2,
        _ => 3,
      };
int _numericCompare(num a, num b) => a == b ? 0 : a.compareTo(b);
int _optionalCompare(num? a, num? b) =>
    a == null ? (b == null ? 0 : 1) : (b == null ? -1 : _numericCompare(a, b));

int _priority(
  String typeA,
  bool emergencyA,
  num? ttcA,
  num distanceA,
  String keyA,
  String typeB,
  bool emergencyB,
  num? ttcB,
  num distanceB,
  String keyB,
) {
  final ranks = _rank(typeA, emergencyA).compareTo(_rank(typeB, emergencyB));
  if (ranks != 0) return ranks;
  final ttc = _optionalCompare(ttcA, ttcB);
  if (ttc != 0) return ttc;
  final distance = _numericCompare(distanceA, distanceB);
  return distance != 0 ? distance : keyA.compareTo(keyB);
}

int _keyOrder(EncounterObject a, EncounterObject b) =>
    _s(a, 'key').compareTo(_s(b, 'key'));

// JS sorts stably. Same-ID records must retain the sequence of transitions.
void _stableSortBy(List<EncounterObject> values, String key) {
  final indexed = values.indexed.toList();
  indexed.sort((a, b) {
    final order = _s(a.$2, key).compareTo(_s(b.$2, key));
    return order == 0 ? a.$1.compareTo(b.$1) : order;
  });
  values.setAll(0, indexed.map((entry) => entry.$2));
}

Iterable<EncounterObject> _candidates(EncounterObject encounter) sync* {
  final normal = _object(encounter['normalCandidate']);
  final emergency = _object(_object(encounter['episode'])?['candidate']);
  if (normal != null) yield normal;
  if (emergency != null) yield emergency;
}

EncounterObject _result({
  String status = 'AVAILABLE',
  EncounterObject? nextState,
  List<EncounterObject>? diagnostics,
}) => {
  'status': status,
  'nextState': nextState,
  'activeAlerts': <EncounterObject>[],
  'alertCandidates': <EncounterObject>[],
  'candidateUpdates': <EncounterObject>[],
  'transitions': <EncounterObject>[],
  'expiredEncounters': <String>[],
  'removedEncounters': <String>[],
  'capacitySignals': <EncounterObject>[],
  'diagnostics': diagnostics ?? <EncounterObject>[],
};

/// Reduces one synthetic tick with the caller's clock and snapshot.
/// Returned state and outbox records are detached from both inputs.
EncounterObject transitionRadarEncounters(
  Object? previous,
  Object? input,
  Object? policy,
) {
  final state = _object(previous);
  if (!_validState(state)) {
    return _result(
      status: 'REJECTED',
      diagnostics: [
        {'code': 'INVALID_PREVIOUS_STATE'},
      ],
    );
  }
  EncounterObject reject(String code) => _result(
    status: 'REJECTED',
    nextState: _copy(state!),
    diagnostics: [
      {'code': code},
    ],
  );
  final settings = _object(policy);
  if (!_validPolicy(settings)) return reject('INVALID_POLICY');
  final tick = _object(input);
  if (tick == null ||
      tick['scope'] != 'simulation' ||
      !_label(tick['runId']) ||
      !_number(tick['nowMs']) ||
      tick['sources'] is! List ||
      tick['acknowledgements'] is! List ||
      (tick.containsKey('reset') && tick['reset'] is! bool)) {
    return reject('INVALID_INPUT');
  }

  final now = _n(tick, 'nowMs').toDouble();
  final p = settings!;
  final runId = _s(tick, 'runId');
  final previousRun = _s(state!, 'runId');
  final longest = _durationFields.map((key) => _n(p, key)).reduce(math.max);
  if (now + longest > _maxSafeInteger) return reject('TIME_RANGE_EXCEEDED');
  final policyKey = _identity([
    encounterPolicyVersion,
    ..._policyFields.map((key) => _n(p, key)),
  ]);
  final past = (state['encounters'] as List).cast<EncounterObject>();
  final lastNow = state['lastNowMs'] as num?;
  final result = _result();
  final turn = _EncounterTick(runId, now, p, result);
  if (tick['reset'] == true) {
    if (runId == previousRun) return reject('RESET_REQUIRES_NEW_RUN');
    final cancelAt = math.max(now, lastNow ?? now);
    final sorted = [...past]..sort(_keyOrder);
    for (final e in sorted) {
      for (final candidate in _candidates(e).where((c) => !_terminal(c))) {
        turn.updates.add({
          ..._copy(candidate),
          'status': 'CANCELLED',
          'updatedAtMs': cancelAt,
          'reason': 'SIMULATION_RESET',
        });
        turn.transition(
          e,
          'CANDIDATE',
          _s(candidate, 'status'),
          'CANCELLED',
          'SIMULATION_RESET',
          at: cancelAt,
        );
      }
    }
    result['nextState'] = createRadarEncounterState(runId);
    return result;
  }
  if (runId != previousRun) return reject('RUN_MISMATCH');
  if (state['policyKey'] != null && state['policyKey'] != policyKey) {
    return reject('POLICY_CHANGED_RESET_REQUIRED');
  }
  if (lastNow != null && now < lastNow) return reject('TIME_REVERSED');

  final sources = tick['sources'] as List;
  final acks = tick['acknowledgements'] as List;
  final maxEntities = _n(p, 'maxEntitiesPerTick'),
      maxEncounters = _n(p, 'maxEncounters');
  final total = sources.fold<int>(0, (count, source) {
    final batch = _object(source);
    return count +
        math.max(
          _length(_object(batch?['radar'])?['entities']),
          _length(_object(batch?['collision'])?['tracks']),
        );
  });
  if (sources.length > maxEntities ||
      total > maxEntities ||
      acks.length > maxEncounters * 2 ||
      past.length > maxEncounters) {
    return reject('CAPACITY_INPUT_LIMIT');
  }

  final entries = past.map(_copy).toList()..sort(_keyOrder);
  final repeated = lastNow == now;
  if (!repeated) turn.expireCandidates(entries);
  turn.applyAcknowledgements(entries, acks);
  if (repeated) {
    turn.diagnostics.add({'code': 'CLOCK_REPEATED_ACK_ONLY'});
  } else {
    turn.advanceEncounters(entries, sources);
  }
  if (turn.unrepresentableDeadline) return reject('TIME_RANGE_EXCEEDED');
  turn.finish(entries, policyKey);
  return result;
}

/// Work in progress for a single evaluation. A failed candidate creation
/// discards this entire object and returns a copy of the previous snapshot.
class _EncounterTick {
  _EncounterTick(this.runId, this.now, this.policy, this.result)
    : candidateDeadline = now + _n(policy, 'candidateTtlMs');

  final String runId;
  final double now;
  final EncounterObject policy;
  final EncounterObject result;
  final double candidateDeadline;
  bool unrepresentableDeadline = false;

  List<EncounterObject> _rows(String key) =>
      result[key] as List<EncounterObject>;
  List<EncounterObject> get updates => _rows('candidateUpdates');
  List<EncounterObject> get diagnostics => _rows('diagnostics');

  num _p(String name) => _n(policy, name);

  void transition(
    EncounterObject e,
    String kind,
    String? from,
    String to,
    String reason, {
    num? at,
  }) {
    _rows('transitions').add({
      'encounterId': e['id'],
      'atMs': at ?? now,
      'kind': kind,
      'from': from,
      'to': to,
      'reason': reason,
    });
  }

  void _changeField(
    EncounterObject e,
    String field,
    String kind,
    String to,
    String reason,
  ) {
    final before = _s(e, field);
    if (before == to) return;
    transition(e, kind, before, to, reason);
    e[field] = to;
  }

  void _changeCandidate(
    EncounterObject e,
    EncounterObject c,
    String status,
    String reason,
  ) {
    if (_terminal(c) || c['status'] == status) return;
    final old = _s(c, 'status');
    c.addAll({'status': status, 'updatedAtMs': now, 'reason': reason});
    if (status == 'DELIVERED') c['deliveryEvidence'] = 'consumer-ack';
    updates.add(_copy(c));
    transition(e, 'CANDIDATE', old, status, reason);
  }

  EncounterObject? _createCandidate(
    EncounterObject e,
    String kind,
    String? episodeId,
  ) {
    if (candidateDeadline <= now) {
      unrepresentableDeadline = true;
      return null;
    }
    final id = _s(e, 'id');
    final value = <String, dynamic>{
      'id': _identity([id, kind, if (episodeId != null) episodeId]),
      'encounterId': id,
      'episodeId': episodeId,
      'kind': kind,
      'status': 'ELIGIBLE',
      'createdAtMs': now,
      'expiresAtMs': candidateDeadline,
      'updatedAtMs': now,
      'reason': 'NEW_ELIGIBILITY',
      'deliveryEvidence': null,
    };
    updates.add({...value});
    transition(e, 'CANDIDATE', null, 'ELIGIBLE', 'NEW_ELIGIBILITY');
    return value;
  }

  void expireCandidates(List<EncounterObject> entries) {
    for (final e in entries) {
      for (final c in _candidates(e)) {
        if (now >= _n(c, 'expiresAtMs')) {
          _changeCandidate(e, c, 'EXPIRED', 'CANDIDATE_TIMEOUT');
        }
      }
    }
  }

  void applyAcknowledgements(List<EncounterObject> entries, List acks) {
    final received = <String, Set<String>>{};
    for (final raw in acks) {
      final ack = _object(raw);
      final id = ack?['eventId'];
      final disposition = _ackStatuses[ack?['disposition']];
      if (id is! String || disposition == null) {
        diagnostics.add({'code': 'INVALID_ACK'});
        continue;
      }
      received.putIfAbsent(id, () => {}).add(disposition);
    }
    if (received.isEmpty) return;
    final byId = <String, List<(EncounterObject, EncounterObject)>>{};
    for (final e in entries) {
      for (final c in _candidates(e)) {
        byId.putIfAbsent(_s(c, 'id'), () => []).add((e, c));
      }
    }
    for (final id in received.keys.toList()..sort()) {
      final statuses = received[id]!;
      final matches = byId[id];
      if (statuses.length != 1) {
        diagnostics.add({'code': 'ACK_CONFLICT', 'eventId': id});
      } else if (matches == null) {
        diagnostics.add({'code': 'ACK_UNKNOWN', 'eventId': id});
      } else {
        for (final (e, c) in matches) {
          if (_terminal(c)) {
            diagnostics.add({'code': 'ACK_TERMINAL', 'eventId': id});
          } else {
            _changeCandidate(e, c, statuses.single, 'CONSUMER_ACK');
          }
        }
      }
    }
  }

  EncounterObject _advanceProof(
    EncounterObject? proof,
    num distance,
    num travelled,
  ) {
    if (proof == null || now - _n(proof, 'at') > _p('evidenceGapMs')) {
      return {
        'since': now,
        'at': now,
        'count': 1,
        'distanceM': distance,
        'travelledM': travelled,
      };
    }
    if (now == proof['at']) return proof;
    return {
      ...proof,
      'at': now,
      'count': math.min(_p('confirmationSamples'), _n(proof, 'count') + 1),
    };
  }

  bool _ready(EncounterObject proof, String delayField) =>
      _n(proof, 'count') >= _p('confirmationSamples') &&
      now - _n(proof, 'since') >= _p(delayField);

  void _resolveEpisode(
    EncounterObject e,
    EncounterObject episode,
    String reason,
  ) {
    if (episode['phase'] == 'RESOLVED') return;
    transition(e, 'EPISODE', _s(episode, 'phase'), 'RESOLVED', reason);
    episode.addAll({
      'phase': 'RESOLVED',
      'reason': reason,
      'endedAtMs': now,
      'clearProof': null,
    });
    _changeCandidate(
      e,
      episode['candidate'] as EncounterObject,
      'CANCELLED',
      'EPISODE_ENDED',
    );
  }

  void _updateEpisode(
    EncounterObject e,
    _Observation? observation,
    bool trusted,
  ) {
    final episode = _object(e['episode']);
    if (episode != null &&
        episode['phase'] != 'RESOLVED' &&
        now - _n(episode, 'lastConfirmedAtMs') >= _p('emergencyValidityMs')) {
      _resolveEpisode(e, episode, 'EXPIRED_UNCONFIRMED');
    }

    final eligible = trusted ? observation!.emergency : null;
    if (eligible == true) {
      if (episode == null || episode['phase'] == 'RESOLVED') {
        final id = _identity([_s(e, 'id'), 'episode', now]);
        final job = _createCandidate(e, 'EMERGENCY', id);
        if (job == null) return;
        e['episode'] = <String, dynamic>{
          'id': id,
          'phase': 'ACTIVE',
          'startedAtMs': now,
          'lastConfirmedAtMs': now,
          'endedAtMs': null,
          'evidence': 'confirmed',
          'reason': 'COLLISION_ELIGIBLE',
          'clearProof': null,
          'candidate': job,
        };
        transition(e, 'EPISODE', null, 'ACTIVE', 'NEW_EMERGENCY');
      } else {
        if (episode['phase'] != 'ACTIVE') {
          transition(
            e,
            'EPISODE',
            _s(episode, 'phase'),
            'ACTIVE',
            'COLLISION_RECONFIRMED',
          );
        }
        episode.addAll({
          'phase': 'ACTIVE',
          'lastConfirmedAtMs': now,
          'evidence': 'confirmed',
          'reason': 'COLLISION_ELIGIBLE',
          'clearProof': null,
        });
      }
      if (e['lifecycle'] != 'TRACKING') {
        _changeField(
          e,
          'lifecycle',
          'LIFECYCLE',
          'TRACKING',
          'EMERGENCY_REACTIVATION',
        );
        e.addAll({
          'closedAtMs': null,
          'farArmed': false,
          'passedTravelledM': null,
          'passedTurnId': null,
          'passProof': null,
          'returnProof': null,
          'departureProof': null,
          'admissionProof': null,
        });
      }
    } else if (episode != null && episode['phase'] != 'RESOLVED') {
      final clear = eligible == false;
      final reason = clear
          ? 'CLEAR_CONFIRMATION_PENDING'
          : 'EVIDENCE_UNAVAILABLE';
      if (episode['phase'] != 'RESOLVING') {
        transition(e, 'EPISODE', _s(episode, 'phase'), 'RESOLVING', reason);
      }
      episode.addAll({
        'phase': 'RESOLVING',
        'evidence': clear
            ? 'clear'
            : observation == null
            ? 'missing'
            : 'unknown',
        'reason': reason,
      });
      if (clear) {
        final proof = _advanceProof(
          _object(episode['clearProof']),
          _n(e, 'lastDistanceM'),
          _n(e, 'lastTravelledM'),
        );
        episode['clearProof'] = proof;
        if (_ready(proof, 'resolveAfterMs')) {
          _resolveEpisode(e, episode, 'CONFIRMED_CLEAR');
        }
      } else {
        episode['clearProof'] = null;
      }
    }
  }

  EncounterObject _observeClosed(
    EncounterObject e,
    _Observation observation,
    num distance,
    num travelled,
    bool progressing,
  ) {
    final motion = observation.motion!;
    if (progressing && distance >= _p('reentryDistanceM')) {
      final departure = _advanceProof(
        _object(e['departureProof']),
        distance,
        travelled,
      );
      e['departureProof'] = departure;
      if (_ready(departure, 'reentryAfterMs') &&
          travelled - _n(departure, 'travelledM') >= _p('minPassTravelM')) {
        e['farArmed'] = true;
      }
    } else {
      e['departureProof'] = null;
    }

    final sincePassed =
        travelled - ((e['passedTravelledM'] ?? e['lastTravelledM']) as num);
    final turned =
        motion['turnId'] != null && motion['turnId'] != e['passedTurnId'];
    if (progressing &&
        _inCone(observation.radar) &&
        (e['farArmed'] == true || turned) &&
        sincePassed >= _p('minReentryTravelM')) {
      final returning = _advanceProof(
        _object(e['returnProof']),
        distance,
        travelled,
      );
      e['returnProof'] = returning;
      if (_ready(returning, 'reentryAfterMs') &&
          _n(returning, 'distanceM') - distance >= _p('minApproachDistanceM')) {
        transition(
          e,
          'LIFECYCLE',
          _s(e, 'lifecycle'),
          'CLOSED',
          'CONFIRMED_REENTRY',
        );
        final next = _newEncounter(runId, observation, now)
          ..['lifecycle'] = 'TRACKING';
        transition(next, 'LIFECYCLE', null, 'TRACKING', 'CONFIRMED_REENTRY');
        return next;
      }
    } else {
      e['returnProof'] = null;
    }
    return e;
  }

  void _observeTracked(
    EncounterObject e,
    _Observation observation,
    num distance,
    num travelled,
    bool progressing,
  ) {
    final radar = observation.radar;
    final angle = radar['angularDifferenceDeg'];
    final behind =
        radar['insideFov'] == false && _number(angle) && (angle as num) > 90;
    final episode = _object(e['episode']);
    if (progressing &&
        behind &&
        observation.emergency != true &&
        (episode == null || episode['phase'] == 'RESOLVED')) {
      final pass = _advanceProof(_object(e['passProof']), distance, travelled);
      e['passProof'] = pass;
      if (_ready(pass, 'passAfterMs') &&
          distance - _n(pass, 'distanceM') >= _p('minApproachDistanceM') &&
          travelled - _n(pass, 'travelledM') >= _p('minPassTravelM')) {
        _changeField(e, 'lifecycle', 'LIFECYCLE', 'PASSED', 'STABLE_PASSAGE');
        e.addAll({
          'closedAtMs': now,
          'passedTravelledM': travelled,
          'passedTurnId': observation.motion!['turnId'],
          'passProof': null,
        });
      }
    } else {
      e['passProof'] = null;
    }
    if (_closed(e)) return;

    final visual = radar['visualEligible'] as bool,
        voice = radar['voiceEligible'] as bool;
    if (visual) {
      e.addAll({
        'lastVisualAtMs': now,
        'visualEntryThresholdM': observation.visualThreshold,
      });
    }
    if (voice) {
      e.addAll({
        'lastVoiceAtMs': now,
        'voiceEntryThresholdM': observation.voiceThreshold,
      });
    }
    bool holds(String timeField, String thresholdField) {
      final last = e[timeField] as num?;
      // The validated persisted schema permits a null threshold. Number(null)
      // contributes zero to the oracle's addition in that legacy case.
      final threshold = (e[thresholdField] as num?) ?? 0;
      return _inCone(radar) &&
          last != null &&
          now - last <= _p('levelHoldMs') &&
          distance <= threshold.toDouble() + _p('exitMarginM');
    }

    final heldVoice =
        e['level'] == 'VOICE' && holds('lastVoiceAtMs', 'voiceEntryThresholdM');
    final heldVisual =
        e['level'] != 'SAFE' &&
        holds('lastVisualAtMs', 'visualEntryThresholdM');
    final level = voice || heldVoice
        ? 'VOICE'
        : visual || heldVisual
        ? 'VISUAL'
        : 'SAFE';
    _changeField(
      e,
      'level',
      'LEVEL',
      level,
      'RADAR_ELIGIBILITY_OR_BOUNDED_HOLD',
    );
  }

  EncounterObject _process(EncounterObject e, _Observation? observation) {
    final trusted =
        observation != null &&
        observation.trusted &&
        observation.type == e['type'] &&
        _n(observation.motion!, 'travelledM') >= _n(e, 'lastTravelledM');
    if (observation?.trusted == true && !trusted) {
      diagnostics.add({
        'code': 'TYPE_OR_ODOMETER_MISMATCH',
        'sourceId': e['sourceId'],
        'entityId': e['entityId'],
      });
    }
    _updateEpisode(e, observation, trusted);

    if (!trusted) {
      if (observation == null) {
        diagnostics.add({
          'code': 'MISSING_ENTITY_EVIDENCE',
          'sourceId': e['sourceId'],
          'entityId': e['entityId'],
        });
      }
      e.addAll({
        'quality': 'UNKNOWN',
        'ttcS': null,
        'admissionProof': null,
        'passProof': null,
        'departureProof': null,
        'returnProof': null,
      });
      final absentFor = now - _n(e, 'lastSeenAtMs');
      if (absentFor >= _p('missingGraceMs')) {
        _changeField(e, 'level', 'LEVEL', 'SAFE', 'UNCONFIRMED_HOLD_EXPIRED');
      }
      if (!_closed(e) && absentFor >= _p('encounterTtlMs')) {
        _changeField(
          e,
          'lifecycle',
          'LIFECYCLE',
          'EXPIRED',
          'ENCOUNTER_TIMEOUT',
        );
        e.addAll({
          'closedAtMs': now,
          'passedTravelledM': e['lastTravelledM'],
          'passedTurnId': e['lastTurnId'],
        });
        _changeField(e, 'level', 'LEVEL', 'SAFE', 'ENCOUNTER_TIMEOUT');
        (result['expiredEncounters'] as List<String>).add(_s(e, 'id'));
      }
      return e;
    }

    final o = observation;
    final motion = o.motion!;
    final distance = _n(o.radar, 'geographicDistanceM'),
        travelled = _n(motion, 'travelledM');
    final progressing =
        motion['movement'] == 'moving' &&
        motion['pathModel'] == 'synthetic-straight';
    e.addAll({'quality': 'CONFIRMED', 'ttcS': o.ttc});
    if (_closed(e) && o.emergency != true) {
      e = _observeClosed(e, o, distance, travelled, progressing);
    }
    if (e['lifecycle'] == 'NEW') {
      final admission = _advanceProof(
        _object(e['admissionProof']),
        distance,
        travelled,
      );
      e['admissionProof'] = admission;
      if (_ready(admission, 'admissionAfterMs')) {
        _changeField(
          e,
          'lifecycle',
          'LIFECYCLE',
          'TRACKING',
          'STABLE_ADMISSION',
        );
        e['admissionProof'] = null;
      }
    }
    if (e['lifecycle'] == 'TRACKING') {
      _observeTracked(e, o, distance, travelled, progressing);
    }
    e.addAll({
      'lastSeenAtMs': now,
      'lastDistanceM': distance,
      'lastTravelledM': travelled,
      'lastTurnId': motion['turnId'],
      'ttcS': o.ttc,
    });
    if (_closed(e)) {
      _changeField(e, 'level', 'LEVEL', 'SAFE', 'ENCOUNTER_TERMINAL');
    }
    final normal = _object(e['normalCandidate']);
    if (e['level'] != 'VOICE' && normal != null) {
      _changeCandidate(
        e,
        normal,
        'CANCELLED',
        _closed(e) ? 'ENCOUNTER_TERMINAL' : 'LEFT_VOICE_REGION',
      );
    }
    final episode = _object(e['episode']);
    if (e['lifecycle'] == 'TRACKING' &&
        e['level'] == 'VOICE' &&
        normal == null &&
        (episode == null || episode['phase'] == 'RESOLVED')) {
      e['normalCandidate'] = _createCandidate(e, 'HAZARD', null);
    }
    return e;
  }

  void advanceEncounters(List<EncounterObject> entries, List sources) {
    final observed = _observations(sources, now, diagnostics);
    for (var index = 0; index < entries.length; index++) {
      final entry = entries[index];
      entries[index] = _process(entry, observed[_s(entry, 'key')]);
    }
    for (var index = entries.length - 1; index >= 0; index--) {
      final e = entries[index];
      final closedAt = e['closedAtMs'] as num?;
      final episode = _object(e['episode']);
      if (_closed(e) &&
          closedAt != null &&
          now - math.max(closedAt, _n(e, 'lastSeenAtMs')) >=
              _p('closedRetentionMs') &&
          !_candidates(e).any((c) => !_terminal(c)) &&
          (episode == null || episode['phase'] == 'RESOLVED')) {
        entries.removeAt(index);
        (result['removedEncounters'] as List<String>).add(_s(e, 'id'));
        transition(
          e,
          'CLEANUP',
          _s(e, 'lifecycle'),
          'REMOVED',
          'RETENTION_ENDED',
        );
      }
    }

    final keys = entries.map((entry) => _s(entry, 'key')).toSet();
    final fresh =
        observed.values
            .where(
              (o) =>
                  o.trusted &&
                  !keys.contains(o.key) &&
                  (o.emergency == true || _inCone(o.radar)),
            )
            .toList()
          ..sort(
            (a, b) => _priority(
              a.type,
              a.emergency == true,
              a.ttc,
              _n(a.radar, 'geographicDistanceM'),
              a.key,
              b.type,
              b.emergency == true,
              b.ttc,
              _n(b.radar, 'geographicDistanceM'),
              b.key,
            ),
          );
    for (final o in fresh) {
      if (entries.length >= _p('maxEncounters')) {
        diagnostics.add({
          'code': 'CAPACITY_BLOCKED',
          'sourceId': o.sourceId,
          'entityId': o.entityId,
        });
        _rows('capacitySignals').add({
          'sourceId': o.sourceId,
          'entityId': o.entityId,
          'type': o.type,
          'emergency': o.emergency == true,
        });
      } else {
        final e = _newEncounter(runId, o, now);
        transition(e, 'LIFECYCLE', null, 'NEW', 'ENTITY_ADMITTED');
        entries.add(_process(e, o));
      }
    }
  }

  void finish(List<EncounterObject> entries, String policyKey) {
    final alerts = _rows('activeAlerts'), outbox = _rows('alertCandidates');
    for (final e in entries) {
      final episode = _object(e['episode']);
      final common = <String, dynamic>{
        'encounterId': e['id'],
        'sourceId': e['sourceId'],
        'entityId': e['entityId'],
        'type': e['type'],
        'distanceM': e['lastDistanceM'],
        'ttcS': e['ttcS'],
      };
      if (episode != null &&
          episode['phase'] != 'RESOLVED' &&
          now <
              _n(episode, 'lastConfirmedAtMs').toDouble() +
                  _p('emergencyValidityMs')) {
        final active = episode['phase'] == 'ACTIVE';
        final last = _n(episode, 'lastConfirmedAtMs');
        alerts.add({
          ...common,
          'level': 'EMERGENCY',
          'confirmation': active
              ? 'confirmed'
              : episode['evidence'] == 'clear'
              ? 'resolving'
              : 'unconfirmed',
          'observedAtMs': last,
          'validUntilMs': last.toDouble() + _p('emergencyValidityMs'),
        });
        final candidate = episode['candidate'] as EncounterObject;
        if (active && !_terminal(candidate)) outbox.add(_copy(candidate));
      } else {
        final confirmed = e['quality'] == 'CONFIRMED';
        final last = _n(e, 'lastSeenAtMs');
        if (_closed(e) ||
            e['level'] == 'SAFE' ||
            (!confirmed && now - last >= _p('missingGraceMs'))) {
          continue;
        }
        alerts.add({
          ...common,
          'level': e['level'],
          'confirmation': confirmed ? 'confirmed' : 'unconfirmed',
          'observedAtMs': last,
          'validUntilMs': last.toDouble() + _p('missingGraceMs'),
        });
        final candidate = _object(e['normalCandidate']);
        if (confirmed &&
            e['level'] == 'VOICE' &&
            candidate != null &&
            !_terminal(candidate)) {
          outbox.add(_copy(candidate));
        }
      }
    }

    alerts.sort(
      (a, b) => _priority(
        _s(a, 'type'),
        a['level'] == 'EMERGENCY',
        a['ttcS'] as num?,
        _n(a, 'distanceM'),
        _s(a, 'encounterId'),
        _s(b, 'type'),
        b['level'] == 'EMERGENCY',
        b['ttcS'] as num?,
        _n(b, 'distanceM'),
        _s(b, 'encounterId'),
      ),
    );
    final order = {
      for (final (index, a) in alerts.indexed) _s(a, 'encounterId'): index,
    };
    outbox.sort((a, b) {
      final first = (order[a['encounterId']] ?? 0).compareTo(
        order[b['encounterId']] ?? 0,
      );
      return first != 0 ? first : _s(a, 'id').compareTo(_s(b, 'id'));
    });
    _stableSortBy(updates, 'id');
    _stableSortBy(_rows('transitions'), 'encounterId');
    (result['expiredEncounters'] as List<String>).sort();
    (result['removedEncounters'] as List<String>).sort();
    diagnostics.sort((a, b) => jsonEncode(a).compareTo(jsonEncode(b)));
    result['status'] =
        diagnostics.any(
          (d) =>
              d['code'] != 'CLOCK_REPEATED_ACK_ONLY' &&
              d['code'] != 'ACK_TERMINAL',
        )
        ? 'DEGRADED'
        : 'AVAILABLE';
    result['nextState'] = {
      'version': encounterPolicyVersion,
      'runId': runId,
      'policyKey': policyKey,
      'lastNowMs': now,
      'encounters': entries..sort(_keyOrder),
    };
  }
}
