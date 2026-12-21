
import base64
import json
import mimetypes
import shutil
import subprocess
import sys
import tempfile
import uuid

from pathlib import Path
from LLM_connection import caption_images
from functions import process_images, select_best_photos


PROJECT_DIR = Path(__file__).resolve().parent.parent
SELECTION_DIR = PROJECT_DIR / "Selection"
SELECTION_SCRIPT = SELECTION_DIR / "4_main.py"
THEME_SCRIPT = SELECTION_DIR / "5_theme_generator.py"
SUPPORTED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif",
}

SELECTION_SESSIONS = {}

def _run_script(script_path, work_dir, *arguments):

    if not script_path.exists():
        raise FileNotFoundError(f"Could not find script: {script_path}")

    command = [sys.executable, str(script_path), *arguments]

    result = subprocess.run(command, cwd=work_dir, capture_output=True, text=True, encoding="utf-8", errors="replace")

    if result.returncode != 0:
        raise RuntimeError(f"Script failed: {script_path.name}")

    return result





def analyse_photos(uploaded_images):

    work_dir = Path(tempfile.mkdtemp(prefix="photo_album_"))

    try:

        image_dir = work_dir / "images"
        image_dir.mkdir()

        original_images = {}

        for index, (filename, image_bytes, photo_id) in enumerate(uploaded_images):

            extension = Path(filename.replace("\\", "/")).suffix.lower()

            if extension not in SUPPORTED_EXTENSIONS:
                continue

            safe_filename = f"upload_{index}{extension}"
            image_path = image_dir / safe_filename

            with open(image_path, "wb") as image_file:
                image_file.write(image_bytes)

            original_images[safe_filename] = {"filename": filename, "id": photo_id}

        # Run the same quality and duplicate filters used by main_good.py.
        # The filtering helpers currently decode JPEG/PNG files; preserve other
        # formats accepted by the selection pipeline without filtering them.
        quality_dir = work_dir / "quality_filtered"
        selected_dir = work_dir / "selected"
        quality_dir.mkdir()
        selected_dir.mkdir()
        process_images(image_dir, 100.0, quality_dir)

        filterable_extensions = {".jpg", ".jpeg", ".png"}
        for path in image_dir.iterdir():
            if path.is_file() and path.suffix.lower() not in filterable_extensions:
                shutil.copy2(path, quality_dir / path.name)

        select_best_photos(quality_dir, selected_dir)
        original_images = {
            filename: metadata
            for filename, metadata in original_images.items()
            if (selected_dir / filename).is_file()
        }

        shutil.rmtree(image_dir)
        image_dir.mkdir()
        for filename in original_images:
            shutil.copy2(selected_dir / filename, image_dir / filename)

        if len(original_images) < 4:
            raise ValueError(
                "Fewer than four photos remain after removing blurry, screenshot, and duplicate images."
            )

        _run_script(SELECTION_SCRIPT, work_dir, "clip")

        output_json = work_dir / "output" / "selection_clip.json"

        try:
            _run_script(THEME_SCRIPT, work_dir, str(output_json))
        except Exception as error:
            print(f"Theme generation failed. Using fallback themes: {error}")

        with open(output_json, "r", encoding="utf-8") as file:
            selection_data = json.load(file)

        clusters = selection_data.get("theme_options", [])

        clusters_json = work_dir / "output" / "clusters_clip.json"

        with open(clusters_json, "r", encoding="utf-8") as file:
            cluster_data = json.load(file)

        full_clusters = cluster_data.get("clusters", [])

        theme_options = []

        for cluster in clusters:

            candidates = cluster.get("candidate_photos", [])
            valid_candidates = [candidate for candidate in candidates if candidate.get("filename") in original_images]
            cluster_id = cluster["cluster_id"]

            theme_options.append({
                "id": f"cluster_{cluster_id}",
                "type": "cluster",
                "cluster_id": cluster_id,
                "title": cluster.get("theme_title") or f"Photo theme {cluster_id}",
                "description": (cluster.get("theme_description") or f"A selection of representative photos from cluster {cluster_id}."),
                "photo_count": cluster.get("photo_count", 0),
                "available": len(valid_candidates) >= 4,
                "preview_filenames": [candidate["filename"] for candidate in valid_candidates[:4]]
            })

        general_candidates = []

        for cluster in clusters:

            candidates = cluster.get("candidate_photos", [])

            for candidate in candidates:

                if candidate.get("filename") not in original_images:
                    continue

                general_candidates.append(candidate)
                break

        theme_options.insert(0, {
            "id": "general",
            "type": "general",
            "title": "A little bit of everything",
            "description": ("A balanced selection featuring one representative photo from each of the four photo clusters."),
            "available": len(general_candidates) >= 4,
            "preview_filenames": [candidate["filename"] for candidate in general_candidates]
        })

        session_id = str(uuid.uuid4())

        SELECTION_SESSIONS[session_id] = {
            "work_dir": work_dir,
            "original_images": original_images,
            "clusters": clusters,
            "full_clusters": full_clusters,
            "theme_options": theme_options,
            "general_candidates": general_candidates,
        }

        return {"session_id": session_id, "theme_options": theme_options}

    except Exception:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise




def create_album_from_theme(session_id, theme_id):

    session = SELECTION_SESSIONS.get(session_id)

    if not session:
        raise ValueError("Photo selection session not found. Please upload your photos again.")

    work_dir = session["work_dir"]
    original_images = session["original_images"]
    clusters = session["clusters"]
    full_clusters = session["full_clusters"]
    theme_options = session["theme_options"]

    selected_theme = next((theme for theme in theme_options if theme["id"] == theme_id), None)

    if not selected_theme or not selected_theme["available"]:
        raise ValueError("The selected theme is not available.")

    theme_candidates = {}
    theme_photos = {}

    for theme in theme_options:

        if theme["type"] == "general":
            candidates = session["general_candidates"]

            theme_photos["general"] = [{"safe_filename": filename, "filename": original_images[filename]["filename"], "id": original_images[filename]["id"]} for filename in original_images]
        

        else:
            cluster = next(
                (cluster for cluster in clusters
                 if cluster["cluster_id"] == theme["cluster_id"]), None)

            candidates = []

            if cluster:
                candidates = [
                    candidate
                    for candidate in cluster.get("candidate_photos", [])
                    if candidate.get("filename") in original_images][:4]

            full_cluster = next(
                (cluster for cluster in full_clusters 
                 if cluster["cluster_id"] == theme["cluster_id"]), None)

            if full_cluster:
                theme_photos[theme["id"]] = [
                    {"safe_filename": photo["filename"], 
                     "filename": original_images[photo["filename"]]["filename"], 
                     "id": original_images[photo["filename"]]["id"]}
                    for photo in full_cluster.get("photos", [])
                    if photo.get("filename") in original_images
                ]
            else:
                theme_photos[theme["id"]] = []

        if len(candidates) == 4:
            theme_candidates[theme["id"]] = candidates
        else:
            theme_candidates[theme["id"]] = []

    theme_photo_cache = {}

    for photos in theme_photos.values():

        for photo in photos:

            filename = photo["safe_filename"]

            if filename in theme_photo_cache:
                continue

            original_path = work_dir / "images" / filename

            with open(original_path, "rb") as image_file:
                image_bytes = image_file.read()

            media_type, _ = mimetypes.guess_type(original_path.name)

            theme_photo_cache[filename] = {
                "id": photo["id"],
                "filename": photo["filename"],
                "media_type": media_type or "application/octet-stream",
                "data": base64.b64encode(image_bytes).decode("ascii")
            }

    for current_theme_id, photos in theme_photos.items():
        theme_photos[current_theme_id] = [theme_photo_cache[photo["safe_filename"]] for photo in photos]
        
    image_cache = {}

    for candidates in theme_candidates.values():

        for candidate in candidates:

            filename = candidate["filename"]

            if filename in image_cache:
                continue

            original_image = original_images[filename]
            original_path = work_dir / "images" / filename

            with open(original_path, "rb") as image_file:
                image_bytes = image_file.read()

            media_type, _ = mimetypes.guess_type(original_path.name)

            generated_text = caption_images([str(original_path)]).get(original_path.name, {})

            image_cache[filename] = {
                "id": original_image["id"],
                "filename": original_image["filename"],
                "media_type": media_type or "application/octet-stream",
                "data": base64.b64encode(image_bytes).decode("ascii"),
                "title": generated_text.get("title", ""),
                "caption": generated_text.get("caption", "")
            }

    all_themes = {}

    for current_theme_id, candidates in theme_candidates.items():
        all_themes[current_theme_id] = [image_cache[candidate["filename"]] for candidate in candidates]

    shutil.rmtree(work_dir, ignore_errors=True)
    SELECTION_SESSIONS.pop(session_id, None)

    return {"selected_theme": theme_id, "themes": all_themes, "theme_photos": theme_photos}
