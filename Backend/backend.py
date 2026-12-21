
import base64
import tempfile
from pathlib import Path
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
# from Backend.selection_adapter import select_four_images
from Backend.selection_adapter import analyse_photos, create_album_from_theme
from LLM_connection import regenerate_text


app = FastAPI(title="Photo Album Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Development only
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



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

        selection_result = analyse_photos(uploaded_images)

        return {
            "message": "Photo analysis completed successfully!",
            "session_id": selection_result["session_id"],
            "theme_options": selection_result["theme_options"]
        }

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




@app.post("/create-album")
async def create_album(session_id: str = Form(...), theme_id: str = Form(...)):

    try:

        album_data = create_album_from_theme(session_id, theme_id)

        return {
            "message": "Album created successfully!",
            "selected_theme": album_data["selected_theme"],
            "themes": album_data["themes"],
            "theme_photos": album_data["theme_photos"]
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
