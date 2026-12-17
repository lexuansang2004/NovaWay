# RND-PH01 — actual experiment results, 2026-11-05

Author local R&D/QA, parentd1bf1b1. Independent review pending. Source preceded implementation in PHOTO_MESH_PIPELINE_SPEC. This is a feasibility experiment outside apps; original8.x LiDAR/RTK accuracy, terrain warning integration and device gates remain OPEN.

| Evidence | Actual result |
|---|---|
| Official tool/source | COLMAP4.2.1 CUDA, commitbd1fcf6; official414,666,626-byte archive SHA256 matches published release; extracted executable hash pinned in README. RTX4060Laptop8GB, no driver/OS/security/paid change. |
| Public dataset | OpenMVG Sceaux Castle commitfde7f5faba555e3c54700477c304488613346a19,11 images; photographer Pierre Moulon2012. Archive SHA256560bfd49014361148485dd2a9f1a62aff08ef284573a7338c6af4ed7fd8febd5. External input hashes/README preserved. |
| First pipeline, November3 | Sparse11/11 views,4376 points,0.728196px; dense74,416 points. Mesher exit0 but output0 vertices/0 faces: FAIL_EMPTY, original preserved. |
| Explicit trim5 diagnostic | Raw170,608 vertices/340,063 faces. Strict validation failed zero-area triangles. Separate cleanup removed244; strict output170,608 vertices/339,819 faces PASS. Original and cleaned hashes retained. This is a meshing parameter experiment, not calibrated surface accuracy. |
| Early portable CLI, November5 | Raw mesher again failed strict zero-area validation; INCONCLUSIVE. Source was edited while that early process was running, so traceback line numbers do not provide frozen-source provenance. Not counted as a reproducibility pass. Final run below snapshots and hashes source before execution. |
| Final frozen-source public CLI | TOOLCHAIN_PASS. Sparse11/11,4388 points,0.728815px. Dense74,470 points. Raw177,349 vertices/353,425 faces; removed288 exactly degenerate triangles into a new file. Strict cleaned output177,349 vertices/353,137 faces, finite coordinates and valid triangular indices. All original raw geometry/logs preserved. |
| Final owner-photo CLI | INCONCLUSIVE, no sparse model.3 supplied room photos unchanged and hash-verified. Only1/3 image pairs had verified geometry (inlier counts0,0,69); mapper reports no usable initial pair/model. Dense/mesh NOT_RUN; no invented room/depth. Same sparse thresholds as public run, never reduced to force success. |
| Pure Python tests |15/15: ASCII/binary parsing, empty/sparse-only/invalid/nonfinite/degenerate models, bounds, sparse equality thresholds, fresh-output/input protection, exact cleanup/source preservation, viewer binary indices. Synthetic geometry only. |
| Root lint/build/test | exit0, web274/backend262, existing Fast Refresh/chunk-size warnings. No app source changed by RND-PH01. |
| Local viewer | Real validated public mesh, no CDN, camera or HERE requests. WebGL2 color surface, rotate/tilt/zoom/wireframe/reset. CUA inspected rendered surface and changed yaw/wireframe. Final frozen-run mesh exported separately; metadata binds its SHA256. |

Final pipeline source snapshot SHA256: `5fbfe7f03a0f39e06042f13b7818c0ef5ec8eb8b9179f9bd4d9c1c2e2696be98` (same bytes in both final run archives). Final cleaned mesh SHA256: `15391993d11cc751b48a98a7218e0f9765b654a0ca1bc704459682202e245cf0`. Numerical outputs differ between runs of the parallel reconstruction; do not claim bit-for-bit geometric determinism. Provenance and each run's validation are recorded separately.

External artifact directory is `colmap-spike-20261103`: SETUP_MANIFEST, public-run-1, public-mesh-trim5-20261105, public-cli-20261105, public-cli-final-20261105, owner-cli-final-20261105 and public-viewer-final-20261105. Logs/data/binaries/meshes/private paths are not committed. Private account, encrypted driver reference, HERE keys/budget, main checkout and Flutter are untouched by this experiment. No public cloud upload.

This proves a free local RGB-to-mesh toolchain on overlapping public photographs. It does **not** prove reconstruction from the owner's three room views, scanning while driving, pothole classification, metric distance or safe real-time warnings. A next capture should keep the same textured static target visible across overlapping translated viewpoints, rather than unrelated room directions; motion blur, glossy surfaces and insufficient parallax remain risks. Additional capture/scale reference and ground-truth evaluation are separate work.

References: [official COLMAP tutorial](https://colmap.github.io/tutorial.html), [surface reconstruction FAQ](https://colmap.github.io/faq.html), [public input repository](https://github.com/openMVG/ImageDataset_SceauxCastle). These support the mechanism, not NovaWay accuracy certification.

Final public tool-stage durations sum144.047s on this run (not a performance benchmark or real-time claim). CUA reloaded the final viewer and verified177349/353137 displayed with WebGL2; public-only screenshot saved outside Git. Owner final tool stages1.932s before mapper failure. Both source snapshots hash-match the final CLI.
