import os
import base64  # for images using OpenRouter
import mimetypes  # to detect the image type (jpeg, png, etc)
from google import genai
from google.genai import types
import ollama
from openai import OpenAI
from PIL import Image
from dotenv import load_dotenv
# import json
# import importlib

# main_pipeline = importlib.import_module("4_main")

load_dotenv()

prompt = "Write a very short caption for this image."


def check_LLM_connection(choice, image, prompt, model, retries=3):
    for attempt in range(retries):
        try:
            return choose_LLM_connection(choice, image, prompt, model)
        except Exception as e:
            print(f"LLM call failed ({choice}, {model}, attempt: {attempt+1}): {e}")

def choose_LLM_connection(choice, image, prompt, model):
    # Google AI studio connection:
    if choice == "GoogleAI":
        print(f"Using Google AI Studio and {model}.")
        client = genai.Client(api_key=os.environ["GOOGLEAI_API_KEY"])

        img = Image.open(image)

        response = client.models.generate_content(
            model = model,
            contents = [img, prompt],
            config = types.GenerateContentConfig(temperature = 0),
        )
        print(f"LLM caption: {response.text}")
        return response.text

    # Ollama connection:
    elif choice == "Ollama":
        print(f"Using Ollama and {model}.")
        # client = ollama.Client(
        #     host = "https://ollama.com",
        #     headers = {"Authorization": "Bearer " + os.environ["OLLAMA_API_KEY"]},
        # )

        # response = client.chat(
        response = ollama.chat(
            model = model, 
            messages = [{
                "role": "user",
                "content": prompt,
                "images": [image],
            }],
            options = {"temperature": 0},
        )
        print(f"LLM caption: {response['message']['content']}")
        return response['message']['content']

    # OpenRouter connection:
    elif choice == "OpenRouter":
        print(f"Using OpenRouter and {model}.")
        client = OpenAI(
            base_url = "https://openrouter.ai/api/v1",
            api_key = os.environ["OPENROUTER_API_KEY"],
        )

        with open(image, "rb") as f:
            b64 = base64.b64encode(f.read()).decode()

        mime = mimetypes.guess_type(image)[0]  # to be flexible with png, jpg etc

        response = client.chat.completions.create(
            model = model, 
            messages = [{
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                ],
            }],
            temperature = 0 
        )
        print(f"LLM caption: {response.choices[0].message.content}")
        return response.choices[0].message.content

    else:
        print("Input either 'GoogleAI', 'Ollama', or 'OpenRouter' as the choice.")


# def caption_selection(lens="clip", choice="GoogleAI", model="gemini-3.5-flash-lite"):
#     main_pipeline.run_selection_pipeline(lens=lens)  # runs 4_main.py pipeline

#     with open(f"output/selection_{lens}.json", encoding="utf-8") as f:
#         data = json.load(f)

#     captions = {}
#     for theme in data["theme_options"]:
#         for image in theme["llm_sample_paths"]:  
#             caption = check_LLM_connection(choice, image, prompt, model)
#             if caption is None:
#                 print("Stopping because the LLM call failed.")
#                 return captions
#             captions[image] = caption
#     return captions

def caption_images(image_paths, choice="GoogleAI", model="gemini-3.5-flash-lite"):
    captions = {}
    for path in image_paths:
        caption = check_LLM_connection(choice, path, prompt, model)
        captions[os.path.basename(path)] = caption or ""  # empty caption if the call failed
    return captions


if __name__ == "__main__":
    # caption_selection(lens="clip", choice="GoogleAI", model="gemini-3.5-flash-lite")
    # caption_selection(lens="clip", choice="OpenRouter", model="anthropic/claude-haiku-5.5")
    test_images = ["duck.png"]  # for testing
    print(caption_images(test_images, choice="GoogleAI", model="gemini-3.5-flash-lite"))