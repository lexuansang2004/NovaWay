# NovaWay 1.1.9

This release synchronizes the Web/API source deployed on Railway with the native iOS application source in the same repository.

| Component | Version |
| --- | --- |
| Web cockpit | 1.1.9 |
| NestJS API package | 0.0.2 |
| Native Flutter/iOS shell | 1.1.4+5 |

The deployed Web/API archive contains 560 source files, with SHA-256
`4e7a1fd5f4f47bb7db938746624a4889d2b25826b2f2d15a8d7254b9d93bf003`.
Its original manifest is retained in `1.1.9-source.json`. The Git synchronization
adds the Railway build commit identifier, existing project documentation and
the reconstructed native source; it does not change the 1.1.9 TTC algorithm.

The native source incorporates the vehicle creation, WebKit shell, Face ID,
startup intro, assistant speech, location and camera-permission patches from
the Mac update kits. The native version and permissions match the build 5
kit. CI uses Flutter 3.32.5, the SDK used for the release's local tests. To
sign and run on a connected iPhone using Xcode and an authorized team:

```sh
cd apps/mobile
flutter pub get
flutter analyze
flutter test
flutter run --release --dart-define-from-file=config/novaway-ios-railway.json
```

The Web/API service is built from the root Dockerfile. Production settings,
database access and private API keys remain configured in Railway. The
GitHub deployment commit is exposed in `/version.json`. The project retains
the protected branch and required CI checks for code changes. CI runs the
golden trip, session and 404 integration tests against its real database;
the existing isolated-fixture job runs the reviewed allowlist with road
camera support enabled. The broader local browser suite remains available
through `pnpm --filter @novaway/web test:e2e`.

TTC is experimental. With reliable device GPS, the moving TTC pipeline begins
at 5 km/h and requires a stable closing target. The camera mount preset only
provides preliminary nearby distance estimates. The field accuracy of the
1.1.9 warnings on a real phone remains to be established.
