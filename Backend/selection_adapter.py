
import base64
import json
import mimetypes
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from LLM_connection import caption_images


PROJECT_DIR = Path(__file__).resolve().parent.parent
SELECTION_DIR = PROJECT_DIR / "Selection"
SELECTION_SCRIPT = SELECTION_DIR / "4_main.py"
SUPPORTED_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".heic",
    ".heif",
}


def select_four_images(uploaded_images):
    """
    Run the existing CLIP selection pipeline and return four
    representative original images.

    Parameters
    ----------
    uploaded_images:
        A list of tuples: (filename, image_bytes)

    Returns
    -------
    A list of four dictionaries containing:
        filename
        media_type
        data (base64-encoded original image)
    """

    if len(uploaded_images) < 4:
        raise ValueError("Please upload at least four images.")

    if not SELECTION_SCRIPT.exists():
        raise FileNotFoundError(f"Could not find the selection script: {SELECTION_SCRIPT}")

    with tempfile.TemporaryDirectory(prefix="photo_album_") as temp_dir:

        work_dir = Path(temp_dir)
        image_dir = work_dir / "images"
        image_dir.mkdir()

        for index, (filename, image_bytes) in enumerate(uploaded_images):

            extension = Path(filename.replace("\\", "/")).suffix.lower()

            if extension not in SUPPORTED_EXTENSIONS:
                continue

            safe_filename = f"upload_{index}{extension}"
            image_path = image_dir / safe_filename

            with open(image_path, "wb") as image_file:
                image_file.write(image_bytes)

        if len(list(image_dir.iterdir())) < 4:
            raise ValueError("At least four supported image files are required.")

        command = [
            sys.executable,
            str(SELECTION_SCRIPT),
            "clip",
        ]

        result = subprocess.run(
            command,
            cwd=work_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )

        if result.returncode != 0:
            raise RuntimeError(f"The Selection pipeline failed.\nSTDOUT:\n{result.stdout}\n\STDERR:\n{result.stderr}")

        output_json = work_dir / "output" / "selection_clip.json"

        if not output_json.exists():
            raise FileNotFoundError("The Selection pipeline did not produce its expected output.")

        with open(output_json, "r", encoding="utf-8") as file:
            selection_data = json.load(file)

        clusters = selection_data.get("theme_options", [])

        selected_candidates = []
        seen_filenames = set()

        max_candidates = max((len(cluster.get("candidate_photos", [])) for cluster in clusters), default=0)

        for candidate_index in range(max_candidates):

            for cluster in clusters:

                candidates = cluster.get("candidate_photos", [])

                if candidate_index >= len(candidates):
                    continue

                candidate = candidates[candidate_index]
                filename = candidate.get("filename")

                if not filename or filename in seen_filenames:
                    continue

                selected_candidates.append(candidate)
                seen_filenames.add(filename)

                if len(selected_candidates) == 4:
                    break

            if len(selected_candidates) == 4:
                break

        if len(selected_candidates) < 4:
            raise ValueError(
                f"The Selection pipeline produced only "
                f"{len(selected_candidates)} distinct candidates. "
                "Four images could not be selected."
            )

        final_images = []

        for candidate in selected_candidates:

            relative_path = Path(candidate["filepath"])
            original_path = work_dir / relative_path

            if not original_path.exists():
                raise FileNotFoundError(f"Selected image could not be found: {original_path}")

            with open(original_path, "rb") as image_file:
                image_bytes = image_file.read()

            media_type, _ = mimetypes.guess_type(original_path.name)
            result = caption_images([str(original_path)]).get(original_path.name, {})

            final_images.append({
                "filename": original_path.name,
                "media_type": media_type or "application/octet-stream",
                "data": base64.b64encode(image_bytes).decode("ascii"),
                "title": result.get("title", ""),
                "caption": result.get("caption", ""),
            })

        return final_images
