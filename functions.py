import cv2
import numpy as np
import os
from PIL import Image
import shutil

import urllib.request
from pathlib import Path
from shutil import copy2

import mediapipe as mp
# from imagededup.methods import PHash
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision


def is_image_sharp(image_path, threshold):
  """Checks if an image is sharp using the Variance of the Laplacian.

  - threshold: Lower values mean more tolerance for blur. Standard is 100-150.
  """
  # Load the image
  image = cv2.imread(str(image_path))
  if image is None:
    print(f"Could not load image: {image_path}")
    return False, 0.0

  # Convert to grayscale (sharpness doesn't depend on color)
  gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

  # Calculate Laplacian variance
  variance = cv2.Laplacian(gray, cv2.CV_64F).var()

  # Return True if it meets or exceeds the threshold
  is_sharp = variance >= threshold
  return is_sharp, variance


def is_screenshot(image_path):
  # Check 1: Does it have camera hardware EXIF data?
  try:
    with Image.open(image_path) as img:
      exif = img._getexif()
      if exif:
        # If it has a camera Make/Model tag, it's 100% a real photo, skip UI checks
        for tag_id, value in exif.items():
          if tag_id in [271, 272]:  # 271: Make, 272: Model
            return False
  except Exception:
    pass

  # Check 2: If no camera EXIF exists, run the UI status bar check
  return is_screenshot_by_ui(image_path)

def is_screenshot_by_ui(image_path):
  """Detects screenshots by looking for top status bars and bottom navigation bars

  using edge and contour analysis.
  """
  image = cv2.imread(str(image_path))
  if image is None:
    return False

  height, width, _ = image.shape

  # 1. Check the top 7% (Status Bar area) and bottom 7% (Navigation bar area)
  top_strip = image[0 : int(height * 0.07), 0:width]
  bottom_strip = image[int(height * 0.93) : height, 0:width]

  for strip in [top_strip, bottom_strip]:
    gray = cv2.cvtColor(strip, cv2.COLOR_BGR2GRAY)

    # Apply Canny edge detection to find crisp UI lines and icon shapes
    edges = cv2.Canny(gray, 50, 150)

    # Find horizontal lines or distinct clustered bounding boxes (common for status bar icons)
    contours, _ = cv2.findContours(
        edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
    )

    # Count small sharp elements typical of wifi/battery icons or clock text
    ui_elements_count = 0
    for c in contours:
      x, y, w, h = cv2.boundingRect(c)
      # Status bar icons are typically small and clustered near the top/bottom edges
      if 5 < w < 60 and 5 < h < 30:
        ui_elements_count += 1

    # If we find multiple small UI-like icons packed into the top/bottom edge strip
    if ui_elements_count >= 4:
      return True

  return False


def process_images(folder_path, quality_threshold, save_folder_path):
    """Processes images in a folder, checks sharpness, and copies sharp images to a new folder."""

    for filename in os.listdir(folder_path):
        if filename.lower().endswith((".jpg", ".jpeg", ".png")):
            image_path = os.path.join(folder_path, filename)
            sharp, score = is_image_sharp(image_path, quality_threshold)
            print(f"Image: {filename} - Is sharp: {sharp} (Score: {score:.2f})")

            if sharp and not is_screenshot(image_path):
                # Copy sharp, non-screenshot images to the output folder
                new_image_path = os.path.join(save_folder_path, filename)
                shutil.copy2(image_path, new_image_path)

#*---------------------------------------------------------------------------------
#? Functions to deal with duplicate images
#*---------------------------------------------------------------------------------

MODEL_DIR = Path("/home/zuzia/Desktop/studia/year2/creativity/photo_book/CC-Photo-Album")
YUNET_MODEL_PATH = MODEL_DIR / "face_detection_yunet.onnx"
LANDMARKER_MODEL_PATH = MODEL_DIR / "face_landmarker.task"
LANDMARKER_MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)

DISTANCE_THRESHOLD = 20
SHARPNESS_THRESHOLD = 100.0
FACE_CONFIDENCE_THRESHOLD = 0.9
EYE_ASPECT_RATIO_THRESHOLD = 0.22
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png"}

RIGHT_EYE_IDX = [33, 160, 158, 133, 153, 144]
LEFT_EYE_IDX = [362, 385, 387, 263, 373, 380]


def ensure_landmarker_model(model_path: Path, url: str) -> Path:
    if not model_path.exists():
        model_path.parent.mkdir(parents=True, exist_ok=True)
        print(f"Downloading {model_path.name}...")
        urllib.request.urlretrieve(url, model_path)
    return model_path


# def find_duplicate_groups(image_dir: Path, distance_threshold: int) -> tuple[dict, list[list[str]]]:
#     phasher = PHash()
#     encodings = phasher.encode_images(image_dir=str(image_dir))
#     if not encodings:
#         raise ValueError(f"No images could be encoded in {image_dir}")

#     image_names = {
#         path.name
#         for path in image_dir.iterdir()
#         if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
#     }
#     failed_images = image_names - set(encodings)
#     if failed_images:
#         failed = ", ".join(sorted(failed_images))
#         raise ValueError(f"Could not encode these image(s): {failed}")

#     duplicates = phasher.find_duplicates(
#         encoding_map=encodings,
#         max_distance_threshold=distance_threshold,
#     )

#     group_rows = {
#         tuple(sorted({image_name, *duplicate_names}))
#         for image_name, duplicate_names in duplicates.items()
#         if duplicate_names
#     }
#     groups = [list(names) for names in sorted(group_rows)]
#     return encodings, groups


def compute_phash(image_path: Path):
    """Perceptual hash: 64 bits describing the overall look of the image."""
    image = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
    if image is None:
        return None
    small = cv2.resize(image, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32)
    low_freq = cv2.dct(small)[:8, :8]
    return (low_freq > np.median(low_freq)).flatten()


def find_duplicate_groups(image_dir: Path, distance_threshold: int):
    names = sorted(
        path.name
        for path in image_dir.iterdir()
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    )
    hashes = {}
    for name in names:
        h = compute_phash(image_dir / name)
        if h is not None:
            hashes[name] = h

    group_rows = set()
    for a in hashes:
        similar = {
            b for b in hashes
            if b != a and np.count_nonzero(hashes[a] != hashes[b]) <= distance_threshold
        }
        if similar:
            group_rows.add(tuple(sorted({a, *similar})))

    groups = [list(g) for g in sorted(group_rows)]
    return hashes, groups


def detect_best_rotation(image: np.ndarray, model_path: Path, confidence_threshold: float):
    candidates = [
        ("0 deg", image, None),
        ("90 deg CCW", cv2.rotate(image, cv2.ROTATE_90_COUNTERCLOCKWISE), cv2.ROTATE_90_CLOCKWISE),
        ("90 deg CW", cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE), cv2.ROTATE_90_COUNTERCLOCKWISE),
        ("180 deg", cv2.rotate(image, cv2.ROTATE_180), cv2.ROTATE_180),
    ]
    best = (image, None, "0 deg", None, -1.0)

    for label, rotated_image, unrotate_code in candidates:
        height, width = rotated_image.shape[:2]
        detector = cv2.FaceDetectorYN.create(
            str(model_path), "", (width, height), confidence_threshold, 0.3, 5000
        )
        _, faces = detector.detect(rotated_image)
        if faces is not None and len(faces) > 0:
            score = float(np.sum(faces[:, -1]))
            if score > best[4]:
                best = (rotated_image, faces, label, unrotate_code, score)

    return best[:4]


def compute_ear(points: np.ndarray) -> float:
    p0, p1, p2, p3, p4, p5 = points.astype(np.float32)
    vertical_1 = np.linalg.norm(p1 - p5)
    vertical_2 = np.linalg.norm(p2 - p4)
    horizontal = np.linalg.norm(p0 - p3)
    if horizontal < 1e-6:
        return 0.0
    return float((vertical_1 + vertical_2) / (2.0 * horizontal))


def detect_landmarks_on_bgr(landmarker, image: np.ndarray) -> list[np.ndarray]:
    height, width = image.shape[:2]
    if height == 0 or width == 0:
        return []
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    result = landmarker.detect(mp_image)
    if not result.face_landmarks:
        return []
    return [
        np.array([[point.x * width, point.y * height] for point in landmarks], dtype=np.float32)
        for landmarks in result.face_landmarks
    ]


def find_best_mesh_face(candidates, x: int, y: int, width: int, height: int):
    if not candidates:
        return None
    center_x = x + width / 2.0
    center_y = y + height / 2.0
    best_points = min(
        candidates,
        key=lambda points: float(np.hypot(points[1][0] - center_x, points[1][1] - center_y)),
    )
    distance = float(np.hypot(best_points[1][0] - center_x, best_points[1][1] - center_y))
    return best_points if distance <= max(width, height) * 1.5 else None


def get_face_crop_landmarks(landmarker, image: np.ndarray, x: int, y: int, width: int, height: int):
    image_height, image_width = image.shape[:2]
    pad_x = int(width * 0.35)
    pad_y = int(height * 0.35)
    x1 = max(x - pad_x, 0)
    y1 = max(y - pad_y, 0)
    x2 = min(x + width + pad_x, image_width)
    y2 = min(y + height + pad_y, image_height)
    crop = image[y1:y2, x1:x2]
    if crop.size == 0:
        return None

    scale = 2.0 if max(crop.shape[:2]) < 300 else 1.0
    if scale != 1.0:
        crop = cv2.resize(
            crop,
            (int(crop.shape[1] * scale), int(crop.shape[0] * scale)),
            interpolation=cv2.INTER_CUBIC,
        )
    crop_landmarks = detect_landmarks_on_bgr(landmarker, crop)
    if not crop_landmarks:
        return None

    points = crop_landmarks[0] / scale
    points[:, 0] += x1
    points[:, 1] += y1
    return points


def fallback_eye_is_open(image: np.ndarray, eye_x: float, eye_y: float, face_width: int, face_height: int) -> bool:
    image_height, image_width = image.shape[:2]
    box_width = max(int(face_width * 0.20), 16)
    box_height = max(int(face_height * 0.10), 10)
    center_x = int(round(eye_x))
    center_y = int(round(eye_y))
    x1 = max(center_x - box_width // 2, 0)
    y1 = max(center_y - box_height // 2, 0)
    x2 = min(center_x + box_width // 2, image_width)
    y2 = min(center_y + box_height // 2, image_height)
    crop = image[y1:y2, x1:x2]
    if crop.size == 0:
        return False

    gray = cv2.resize(
        cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY), (32, 16), interpolation=cv2.INTER_AREA
    ).astype(np.float32)
    horizontal_edges = np.abs(cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3))
    vertical_edges = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    ratio = float((np.mean(vertical_edges) + 1e-6) / (np.mean(horizontal_edges) + 1e-6))
    score = float(np.clip(ratio / 1.4, 0.0, 1.0))
    return score >= 0.55


def inspect_faces_and_open_eyes(image_path: Path, landmarker) -> tuple[bool, int]:
    image = cv2.imread(str(image_path))
    if image is None:
        raise FileNotFoundError(f"Cannot load image: {image_path}")

    working_image, faces, _, _ = detect_best_rotation(
        image, YUNET_MODEL_PATH, FACE_CONFIDENCE_THRESHOLD
    )
    if faces is None or len(faces) == 0:
        return False, 0

    open_eye_count = 0
    full_image_landmarks = detect_landmarks_on_bgr(landmarker, working_image)
    for face in faces:
        x, y, width, height = map(int, face[:4])
        right_x, right_y = float(face[4]), float(face[5])
        left_x, left_y = float(face[6]), float(face[7])
        mesh_points = find_best_mesh_face(full_image_landmarks, x, y, width, height)
        if mesh_points is None:
            mesh_points = get_face_crop_landmarks(
                landmarker, working_image, x, y, width, height
            )

        if mesh_points is not None:
            for eye_indices in (RIGHT_EYE_IDX, LEFT_EYE_IDX):
                if compute_ear(mesh_points[eye_indices]) >= EYE_ASPECT_RATIO_THRESHOLD:
                    open_eye_count += 1
        else:
            for eye_x, eye_y in ((right_x, right_y), (left_x, left_y)):
                if fallback_eye_is_open(working_image, eye_x, eye_y, width, height):
                    open_eye_count += 1

    return True, open_eye_count

def choose_group_winner(image_names: list[str], face_results: dict[str, tuple[bool, int]], quality_scores: dict[str, float]) -> tuple[str, bool]:
    with_faces = [name for name in image_names if face_results[name][0]]
    if not with_faces:
        return max(image_names, key=lambda name: quality_scores[name]), False
    winner = max(
        with_faces,
        key=lambda name: (face_results[name][1], quality_scores[name]),
    )
    return winner, True



def select_best_photos(photo_dir: Path, clean_dir: Path) -> None:
    """From duplicate groups keeps the best photo (most open eyes, then sharpest);
    photos without duplicates are kept as they are."""
    if not YUNET_MODEL_PATH.is_file():
        raise FileNotFoundError(f"YuNet model not found: {YUNET_MODEL_PATH}")

    image_names = sorted(
        path.name
        for path in photo_dir.iterdir()
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    )
    if not image_names:
        print("No photos passed the previous checks.")
        return

    _, duplicate_groups = find_duplicate_groups(photo_dir, DISTANCE_THRESHOLD)
    duplicate_names = {name for group in duplicate_groups for name in group}
    non_duplicate_names = sorted(set(image_names) - duplicate_names)

    landmarker_path = ensure_landmarker_model(LANDMARKER_MODEL_PATH, LANDMARKER_MODEL_URL)
    options = mp_vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(landmarker_path)),
        running_mode=mp_vision.RunningMode.IMAGE,
        num_faces=10,
        min_face_detection_confidence=0.2,
        min_face_presence_confidence=0.2,
        min_tracking_confidence=0.2,
    )

    clean_dir.mkdir(parents=True, exist_ok=True)
    for image_name in non_duplicate_names:
        copy2(photo_dir / image_name, clean_dir / image_name)
    print(f"Copied {len(non_duplicate_names)} photo(s) with no detected duplicates.")

    with mp_vision.FaceLandmarker.create_from_options(options) as landmarker:
        for group_number, group in enumerate(duplicate_groups, start=1):
            face_results = {
                name: inspect_faces_and_open_eyes(photo_dir / name, landmarker)
                for name in group
            }
            quality_scores = {
                name: is_image_sharp(photo_dir / name, SHARPNESS_THRESHOLD)[1]
                for name in group
            }
            winner, has_any_face = choose_group_winner(group, face_results, quality_scores)
            copy2(photo_dir / winner, clean_dir / winner)

            if not has_any_face:
                print(f"Group {group_number}: no face; saved sharpest photo {winner}.")
            else:
                print(f"Group {group_number}: saved {winner} with "
                      f"{face_results[winner][1]} open eye(s).")

    print(f"Done. Selected photos are in: {clean_dir}")