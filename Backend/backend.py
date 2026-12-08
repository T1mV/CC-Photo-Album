
import base64
from pathlib import Path
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from Backend.selection_adapter import select_four_images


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


@app.post("/select-photos")
async def select_photos(files: list[UploadFile] = File(...)):
    """
    Receive uploaded photos, run the Selection pipeline,
    and return exactly four selected images.
    """

    uploaded_images = []

    try:

        for file in files:

            filename = Path(file.filename or "uploaded_image").name

            image_bytes = await file.read()

            if not image_bytes:
                continue

            uploaded_images.append((filename, image_bytes))

        if len(uploaded_images) < 4:
            raise HTTPException(status_code=400, detail="Please upload at least four images.")

        selected_images = select_four_images(uploaded_images)

        return {
            "message": "Successfully selected four images!",
            "count": len(selected_images),
            "images": selected_images,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        print(f"Selection pipeline error: {error}")

        raise HTTPException(status_code=500, detail="An error occurred while processing the uploaded images.")

    finally:
        for file in files:
            await file.close()
