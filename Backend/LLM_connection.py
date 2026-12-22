import os
from google import genai
from google.genai import types
from PIL import Image
from dotenv import load_dotenv
import time
import json


load_dotenv()

title_prompt = "Write a short title for the image (5 words max). Use plain text."
caption_prompt = "Make a funny short caption for the image in max 2 sentences. Use plain text."


def check_LLM_connection(image, prompt, model, retries=3):
    for attempt in range(retries):
        try:
            return get_LLM_connection(image, prompt, model)
        except Exception as e:
            print(f"LLM call failed (free Google AI Studio, {model}, attempt: {attempt+1}): {e}")
            if attempt + 1 < retries:
                time.sleep(5) # give it some time before attempting again


def get_LLM_connection(image, prompt, model):
    # Google AI studio connection:
    print(f"Using Google AI Studio and {model}.")
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    img = Image.open(image)

    response = client.models.generate_content(
        model = model,
        contents = [img, prompt],
        config = types.GenerateContentConfig(temperature = 0),
    )
    print(f"LLM response: {response.text}")
    return response.text


def caption_images(image_paths, model="gemini-3.5-flash-lite"):
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    contents = [
        f'Return a JSON object mapping each filename to {{"title": "...", "caption": "..."}}. '
        f'Title: {title_prompt} Caption: {caption_prompt}'
    ]
    for path in image_paths:
        with Image.open(path) as img:
            thumb = img.copy()
            thumb.thumbnail((512, 512))
        contents.extend([os.path.basename(path), thumb])

    for attempt in range(3):
        try:
            res = client.models.generate_content(
                model=model,
                contents=contents,
                config=types.GenerateContentConfig(temperature=0, response_mime_type="application/json"),
            )
            data = json.loads(res.text)
            if isinstance(data, dict) and any(os.path.basename(p) in data for p in image_paths):
                return data
        except Exception as e:
            print(f"Batch caption failed (attempt {attempt + 1}): {e}")
            if attempt < 2:
                time.sleep(3 * (attempt + 1))

    print("Batch caption failed after retries, using original loop...")
        
    results = {}
    for path in image_paths:
        title = check_LLM_connection(path, title_prompt, model) or "" # empty if the call failed
        caption = check_LLM_connection(path, caption_prompt, model) or "" # empty if the call failed

        results[os.path.basename(path)] = {
            "title": title,
            "caption": caption,
        }
    return results


def regenerate_text(image_path, text_type, model="gemini-3.5-flash-lite"):

    if text_type == "title":
        prompt = title_prompt

    elif text_type == "caption":
        prompt = caption_prompt

    result = check_LLM_connection(image=image_path, prompt=prompt, model=model)

    if not result:
        raise RuntimeError("The LLM could not generate new text")

    return result.strip()
