
import json
import tempfile
import uuid

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from Backend.selection_adapter import analyse_photos, create_album_from_theme
from Backend.LLM_connection import regenerate_text


app = FastAPI(title="Photo Album Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Development only
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PROCESSING_TASKS = {}
task_lock = Lock()
executor = ThreadPoolExecutor(max_workers=2)


def read_progress_file(progress_file):

    try:
        with open(progress_file, "r", encoding="utf-8") as file:
            return json.load(file)

    except (FileNotFoundError, json.JSONDecodeError):
        return {"percentage": 0, "message": "Preparing your photos..."}


def run_analysis_task(task_id, uploaded_images, progress_file):

    try:
        selection_result = analyse_photos(uploaded_images, progress_file=progress_file)
        final_progress = read_progress_file(progress_file)

        with task_lock:
            PROCESSING_TASKS[task_id].update({
                "status": "completed",
                "percentage": 100,
                "message": final_progress.get("message", "Your photo themes are ready!"),
                "result": selection_result
            })

    except Exception as error:

        print(f"Photo analysis error: {error}")

        latest_progress = read_progress_file(progress_file)

        with task_lock:
            PROCESSING_TASKS[task_id].update({
                "status": "failed",
                "percentage": latest_progress.get("percentage", 0),
                "message": "Photo analysis failed.",
                "error": str(error)
            })

    finally:
        progress_path = Path(progress_file)
        if progress_path.exists():
            progress_path.unlink()


def run_album_task(task_id, session_id, theme_id, progress_file):

    try:

        album_data = create_album_from_theme(session_id, theme_id, progress_file=progress_file)

        with task_lock:
            PROCESSING_TASKS[task_id].update({
                "status": "completed",
                "percentage": 100,
                "message": "Your photo album is ready!",
                "result": album_data
            })

    except Exception as error:

        print(f"Album creation error: {error}")

        latest_progress = read_progress_file(progress_file)

        with task_lock:
            PROCESSING_TASKS[task_id].update({
                "status": "failed",
                "percentage": latest_progress.get("percentage", 0),
                "message": "Album creation failed.",
                "error": str(error)
            })

    finally:
        progress_path = Path(progress_file)
        if progress_path.exists():
            progress_path.unlink()





@app.get("/")
def home():
    return {"message": "Photo Album Backend is running!"}


@app.post("/analyse-photos")
async def analyse_uploaded_photos(files: list[UploadFile] = File(...), photo_ids: list[str] = Form(...)):

    uploaded_images = []

    try:

        for index, file in enumerate(files):

            filename = Path(file.filename or "uploaded_image").name

            image_bytes = await file.read()

            if not image_bytes:
                continue

            uploaded_images.append((filename, image_bytes, photo_ids[index]))

        if len(uploaded_images) < 4:
            raise HTTPException(status_code=400, detail="Please upload at least four images.")

        task_id = str(uuid.uuid4())

        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as progress_temp:

            progress_file = progress_temp.name

            json.dump({"percentage": 0, "message": "Starting photo analysis..."}, progress_temp)

        with task_lock:
            PROCESSING_TASKS[task_id] = {
                "status": "running",
                "percentage": 0,
                "message": "Starting photo analysis...",
                "result": None,
                "error": None,
                "progress_file": progress_file
            }

        executor.submit(run_analysis_task, task_id, uploaded_images, progress_file)

        return {"task_id": task_id, "message": "Photo analysis started."}

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        print(f"Photo analysis error: {error}")
        raise HTTPException(status_code=500, detail="An error occurred while analysing the uploaded photos.")

    finally:
        for file in files:
            await file.close()



@app.get("/task-progress/{task_id}")
def get_task_progress(task_id: str):

    with task_lock:
        task = PROCESSING_TASKS.get(task_id)
        task_data = task.copy()

    if task_data["status"] == "running":
        progress = read_progress_file(task_data["progress_file"])
        task_data["percentage"] = progress.get("percentage", 0)
        task_data["message"] = progress.get("message", "Processing your photos...")

    return {
        "status": task_data["status"],
        "percentage": task_data["percentage"],
        "message": task_data["message"],
        "result": task_data["result"],
        "error": task_data["error"]
    }


@app.post("/create-album")
async def create_album(session_id: str = Form(...), theme_id: str = Form(...)):

    try:

        task_id = str(uuid.uuid4())

        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as progress_temp:
            progress_file = progress_temp.name
            json.dump({"percentage": 0, "message": "Starting album creation..."}, progress_temp)

        with task_lock:
            PROCESSING_TASKS[task_id] = {
                "status": "running",
                "percentage": 0,
                "message": "Starting album creation...",
                "result": None,
                "error": None,
                "progress_file": progress_file
            }

        executor.submit(run_album_task, task_id, session_id, theme_id, progress_file)

        return {
            "task_id": task_id,
            "message": "Album creation started."
        }
    
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        print(f"Album creation error: {error}")
        raise HTTPException(status_code=500, detail="An error occurred while creating the album.")




@app.post("/regenerate-text")
async def regenerate_album_text(image: UploadFile = File(...), text_type: str = Form(...)):

    temp_image_path = None

    try:

        image_bytes = await image.read()

        suffix = Path(image.filename or "image.jpg").suffix or ".jpg"

        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temp_image:

            temp_image.write(image_bytes)
            temp_image_path = temp_image.name

        generated_text = regenerate_text(image_path=temp_image_path, text_type=text_type)

        return {"text_type": text_type, "text": generated_text}

    except HTTPException:
        raise

    except Exception as error:
        print(f"Text regeneration error: {error}")
        raise HTTPException(status_code=500, detail="Could not regenerate the text.")

    finally:
        if temp_image_path and Path(temp_image_path).exists():
            Path(temp_image_path).unlink()
        await image.close()
