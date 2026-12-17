# Real local device validation

This R&D diagnostic is separate from the product application. It never creates a trip, reads an account/token, calls HERE or changes OS settings. Location coordinates remain in RAM; only numeric aggregates may be saved. A missing speed is unknown, never fabricated0. Product accuracy/identity/consent gates are unchanged.

```powershell
node --test research/device-lab/test-device.cjs research/device-lab/test-ui.cjs
<existing-python-with-opencv> -m unittest discover -s research/device-lab -p test_guard.py -v
node research/device-lab/server.cjs <fresh-external-runtime> <existing-python.exe> <pinned-yunet-model>
```

The lab binds only127.0.0.1:5196. Browser entry: http://127.0.0.1:5196. The runtime starts empty with a manifest and frozen source snapshot; existing output refuses reuse. All routes/methods/Host/Origin are restricted, with no CORS allowance for other sites. Camera JPEGs pass a bounded RAM-only worker with a pinned YuNet detector plus Haar screen before a candidate exists. Operator inspects the screened still, then explicitly saves its exact bytes. Candidate expiry30s, at most3 images, no arbitrary path/overwrite. Detection is a precaution, not proof of no faces. No face recognition/reference extraction occurs.

YuNet SHA256: `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4`, same already-installed OpenCV model used by the local project. No model/dependency download or paid fallback is in the tool.

Browser requests are explicit: one-shot30s or bounded watch60s, secure context and native permission. Camera is bounded90s even when permission is unresolved, and late media tracks are stopped. Hidden/closed/cancelled pages stop sampling. Synthetic UI tests stub geolocation/media and do not count as actual sensor evidence.

Passive native diagnostics for Windows (existing access only, no RequestAccessAsync or permission/settings mutation):

```powershell
<Windows-PowerShell-5.1> -NoProfile -File research/device-lab/native-location.ps1 -OutputFile <fresh-external-file.json>
<Windows-PowerShell-5.1> -NoProfile -File research/device-lab/native-location-series.ps1 -OutputFile <fresh-external-file.json>
<existing-python-with-opencv-and-tkinter> research/device-lab/native-camera.py <fresh-external-directory> <pinned-yunet-model>
<existing-python-with-opencv> research/device-lab/check-image-motion.py <three-environment-jpegs-directory> <fresh-external-file.json>
```

The native camera opens DirectShow, screens each exact frame before displaying it in a Tkinter window, and requires operator inspection. Keys: S save, N discard/next, Q cancel. It stops after3 saves/90s and releases the camera on every exit. No microphone. Tkinter uses the existing standard library; it avoids the unavailable HighGUI in the installed headless OpenCV runtime. Keep the scene free of people; stop without saving if any person appears. Do not use these tools for driver enrollment.

Stationary photographs lack a known translated camera baseline; image correspondence is not depth or distance. A0m relative location change from repeated cached fixes is not a measured0km/h. Physical travel needs an actual moving device and independent ground truth. Current actual evidence: [LOCAL_DEVICE_VALIDATION_VERIFICATION.md](../../docs/research/LOCAL_DEVICE_VALIDATION_VERIFICATION.md).
