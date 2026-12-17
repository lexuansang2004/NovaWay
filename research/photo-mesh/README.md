# Local photo mesh experiment

This separate R&D pipeline reconstructs an **unscaled, inferred** surface from overlapping RGB views. It is outside the product apps. It does not certify road defects, real-time scanning, metric depth, calibration, georeferencing or the original LiDAR/RTK8.x gate. Never supply face images. No network, camera, app API, cloud inference or paid provider is used by these scripts.

Use official COLMAP4.2.1 Windows CUDA. The tested official archive SHA-256 is `e9c5cbd84c2ea986d2e970a2473fc2d2e6b34a2cdcf5d3df2765c319a63af881`; extracted `bin/colmap.exe` SHA-256 is `9418a14c93d4a5eec5eb33ebf48a917403b5faa7ab5d2232f23e50c206d9e427`. Obtain and verify the archive from the [official release](https://github.com/colmap/colmap/releases/tag/4.2.1). Binaries, source images, databases, models and logs belong outside Git. The script checks the executable hash/version, fresh disjoint output path and records input hashes plus its own source snapshot before execution. No downloader or installer is embedded.

```powershell
python -m unittest discover -s research/photo-mesh -v
python research/photo-mesh/mesh_pipeline.py --colmap <absolute-colmap.exe> --tool-sha256 9418a14c93d4a5eec5eb33ebf48a917403b5faa7ab5d2232f23e50c206d9e427 --images <absolute-input-directory> --output <fresh-directory-outside-Git>
python research/photo-mesh/export_viewer.py --mesh <validated-mesh-clean.ply> --output <fresh-public-viewer-directory>
python -m http.server 5198 --bind 127.0.0.1 --directory <public-viewer-directory>
```

The viewer exporter is intended for the credited public sample. Keep private inputs/output local and do not redistribute them. Normalization in the viewer only fits the model on screen; it does not create metric scale.

The fixed sparse gate requires at least3 registered views,80% input views,100 points and mean reprojection error at most2px. Only then run800px CUDA stereo, fusion and depth9/trim5 Poisson. These are feasibility thresholds, not measurement standards. All positions and face indices are checked; sparse-only/empty models reject. A separate recorded cleanup removes exactly zero-area triangles, never fills geometry. Original raw mesh is preserved. Nonfinite/invalid/nontriangular output still rejects. Surface interpolation and disconnected fragments remain possible. An `EXIT_OK` process is not a mesh pass.

The initial default trim10 produced an empty mesh. A separate explicit trim5 experiment produced a nonempty surface with244 exactly degenerate faces; those were removed into a new file and the original strict validator passed the remainder. This parameter choice changes inferred surface support; it is not calibrated geometry or a successful owner-room reconstruction.

Public input: [OpenMVG Sceaux Castle](https://github.com/openMVG/ImageDataset_SceauxCastle), pinned commit `fde7f5faba555e3c54700477c304488613346a19`,11 images, photographer Pierre Moulon2012. Source attribution/README retained with the external dataset. Runtime evidence and owner-input result are summarized in [PHOTO_MESH_PIPELINE_VERIFICATION.md](../../docs/research/PHOTO_MESH_PIPELINE_VERIFICATION.md).
