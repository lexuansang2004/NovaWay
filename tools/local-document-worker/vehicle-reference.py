"""Compare local vehicle features with public reference photos. No disk or network I/O."""
import base64
import json
import sys

import cv2
import numpy as np

cv2.setNumThreads(1)
DETECTOR = cv2.SIFT_create(nfeatures=750)
MATCHER = cv2.BFMatcher(cv2.NORM_L2)


def features(encoded):
    data = np.frombuffer(base64.b64decode(encoded, validate=True), np.uint8)
    image = cv2.imdecode(data, cv2.IMREAD_GRAYSCALE)
    if image is None:
        return [], None
    height, width = image.shape
    scale = min(1.0, 720 / max(height, width))
    if scale < 1:
        image = cv2.resize(image, (int(width * scale), int(height * scale)), interpolation=cv2.INTER_AREA)
    return DETECTOR.detectAndCompute(image, None)


def match(query, reference):
    points, descriptors = query
    ref_points, ref_descriptors = reference
    if descriptors is None or ref_descriptors is None or len(ref_descriptors) < 2:
        return 0
    pairs = MATCHER.knnMatch(descriptors, ref_descriptors, k=2)
    good = [row[0] for row in pairs if len(row) == 2 and row[0].distance < 0.72 * row[1].distance]
    if len(good) < 14:
        return 0
    source = np.float32([points[m.queryIdx].pt for m in good])
    target = np.float32([ref_points[m.trainIdx].pt for m in good])
    _, mask = cv2.findHomography(source, target, cv2.RANSAC, 4.0)
    if mask is None:
        return 0
    keep = mask.ravel().astype(bool)
    count = int(keep.sum())
    if count < 14 or count / len(good) < 0.5:
        return 0
    # A matching logo or watermark alone is insufficient.
    if min(cv2.contourArea(cv2.convexHull(p[keep])) for p in (source, target)) < 1300:
        return 0
    return count


def main():
    request = json.loads(sys.stdin.buffer.read(8_500_000))
    query = features(request["photo"])
    scores = {}
    for item in request["references"]:
        score = match(query, features(item["image"]))
        scores[item["id"]] = max(scores.get(item["id"], 0), score)
    ranked = sorted(scores, key=scores.get, reverse=True)
    if ranked and scores[ranked[0]] >= 14 and (len(ranked) == 1 or scores[ranked[0]] >= scores[ranked[1]] * 1.45):
        print(ranked[0])


if __name__ == "__main__":
    main()
