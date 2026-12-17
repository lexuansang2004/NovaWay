import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  LOCAL_NAVIGATION_ENABLED: Joi.boolean().default(false).when('NODE_ENV', { is: 'production', then: Joi.boolean().valid(false) }),
  LOCAL_NAVIGATION_GATEWAY_TOKEN: Joi.string().pattern(/^[a-f0-9]{64}$/).when('LOCAL_NAVIGATION_ENABLED', { is: true, then: Joi.required() }),
  BIND_HOST: Joi.string().ip({ cidr: 'forbidden' }).default('0.0.0.0'),
  VEHICLE_ACCESS_ENABLED: Joi.boolean().default(false).when('NODE_ENV', { is: 'production', then: Joi.boolean().valid(false) }),
  VEHICLE_ACCESS_ENCRYPTION_KEY: Joi.string().pattern(/^[a-fA-F0-9]{64}$/),
  VEHICLE_ACCESS_REVIEWER_IDS: Joi.string().allow('').pattern(/^$|^[a-fA-F0-9-]{36}(,[a-fA-F0-9-]{36})*$/).default(''),
  VEHICLE_DOCUMENT_PYTHON: Joi.string(),
  VEHICLE_DOCUMENT_WORKER: Joi.string(),
  REQUIRE_LOCAL_DRIVER_MATCH: Joi.boolean().default(false)
    .when('NODE_ENV', { is: 'production', then: Joi.boolean().valid(false) })
    .when('LOCAL_FACE_ENABLED', { is: false, then: Joi.boolean().valid(false) }),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),
  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRES_IN: Joi.string().default('7d'),
  WEB_ORIGIN: Joi.string().uri().default('http://localhost:5173'),
  // docs/architecture/TDR-routing-engine.md — 'osrm' is dev/test only
  // (public demo server), production stays on 'mock' until a real
  // infra decision is made.
  ROUTING_PROVIDER: Joi.string().valid('mock', 'osrm').default('mock'),
  ROUTING_ENGINE_BASE_URL: Joi.string().uri().default('https://router.project-osrm.org'),
  ROUTING_ENGINE_TIMEOUT_MS: Joi.number().positive().default(3000),
  // docs/API_CONTRACT.md §5 POST /trips/start — closes the "Open Item"
  // left in API_REQUIREMENTS.md §9 ("đề xuất vài phút, cần chốt cụ thể").
  // 5 minutes: long enough to walk from face-scan to bike, short enough
  // that a handoff to a different driver after verifying can't reuse it.
  VERIFICATION_VALIDITY_MINUTES: Joi.number().positive().default(5),
  // docs/architecture/TDR-biometric-provider-spike.md (R2-6) — 'aws-rekognition'
  // makes real, billed AWS API calls and requires valid AWS credentials
  // (via the SDK's standard credential chain, not validated here) plus
  // confirmed ToS/DPA opt-out of AWS's default video retention — stays
  // 'mock' until that's confirmed for whichever environment sets this.
  BIOMETRIC_PROVIDER: Joi.string().valid('mock', 'aws-rekognition').default('mock'),
  // ID-B01: encrypted reference enrollment is an explicit local presentation capability.
  LOCAL_FACE_ENABLED: Joi.boolean().default(false).when('NODE_ENV', {
    is: 'production', then: Joi.boolean().valid(false),
  }),
  LOCAL_FACE_ENCRYPTION_KEY: Joi.string().pattern(/^[a-fA-F0-9]{64}$/).when('LOCAL_FACE_ENABLED', { is: true, then: Joi.required() }),
  LOCAL_FACE_KEY_ID: Joi.string().pattern(/^[a-zA-Z0-9_-]{1,50}$/).default('local-v1'),
  ACCOUNT_PROFILE_ENABLED: Joi.boolean().default(false).when('NODE_ENV', { is: 'production', then: Joi.boolean().valid(false) }),
  ACCOUNT_PROFILE_ENCRYPTION_KEY: Joi.string().pattern(/^[a-fA-F0-9]{64}$/).when('ACCOUNT_PROFILE_ENABLED', { is: true, then: Joi.required() }),
  ACCOUNT_PROFILE_KEY_ID: Joi.string().pattern(/^[a-zA-Z0-9_-]{1,50}$/).default('local-account-v1'),
  LOCAL_FACE_PYTHON: Joi.string().when('LOCAL_FACE_ENABLED', { is: true, then: Joi.required() }),
  LOCAL_FACE_WORKER: Joi.string().when('LOCAL_FACE_ENABLED', { is: true, then: Joi.required() }),
  LOCAL_FACE_MODELS_DIR: Joi.string().when('LOCAL_FACE_ENABLED', { is: true, then: Joi.required() }),
  // Face Liveness is only available in a handful of AWS regions — see
  // https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness.html
  // (region list current as of 07/2026: us-east-1, us-west-2, eu-west-1,
  // ap-southeast-1, ap-southeast-2).
  AWS_REGION: Joi.string().default('us-east-1'),
  // AWS's own example code/docs use 90 as the pass/fail cutoff for the
  // Confidence score (0-100) returned by GetFaceLivenessSessionResults.
  AWS_REKOGNITION_LIVENESS_MIN_CONFIDENCE: Joi.number().min(0).max(100).default(90),
});
