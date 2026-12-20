import os
import base64  # for images using OpenRouter
import mimetypes  # to detect the image type (jpeg, png, etc)
from google import genai
from google.genai import types
import ollama
from openai import OpenAI
from PIL import Image
from dotenv import load_dotenv
import time

load_dotenv()

title_prompt = "Write a short title for the image (5 words max). Use plain text."
caption_prompt = "Make a funny short caption for the image in max 2 sentences. Use plain text."


def check_LLM_connection(choice, image, prompt, model, retries=3):
    for attempt in range(retries):
        try:
            return choose_LLM_connection(choice, image, prompt, model)
        except Exception as e:
            print(f"LLM call failed ({choice}, {model}, attempt: {attempt+1}): {e}")
            if attempt + 1 < retries:
                time.sleep(5) # give it some time before attempting again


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
        print(f"LLM response: {response.text}")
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
        print(f"LLM response: {response['message']['content']}")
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
        print(f"LLM response: {response.choices[0].message.content}")
        return response.choices[0].message.content

    else:
        print("Input either 'GoogleAI', 'Ollama', or 'OpenRouter' as the choice.")


def caption_images(image_paths, choice="GoogleAI", model="gemini-3.5-flash-lite"):
    results = {}
    for path in image_paths:
        title = check_LLM_connection(choice, path, title_prompt, model) or "" # empty if the call failed
        caption = check_LLM_connection(choice, path, caption_prompt, model) or "" # empty if the call failed

        results[os.path.basename(path)] = {
            "title": title,
            "caption": caption,
        }
    return results


def regenerate_text(image_path, text_type, choice="GoogleAI", model="gemini-3.5-flash-lite"):

    if text_type == "title":
        prompt = title_prompt

    elif text_type == "caption":
        prompt = caption_prompt

    result = check_LLM_connection(choice=choice, image=image_path, prompt=prompt, model=model)

    if not result:
        raise RuntimeError("The LLM could not generate new text")

    return result.strip()

if __name__ == "__main__":
    test_images = ["duck.png"]  # for testing
    print(caption_images(test_images, choice="GoogleAI", model="gemini-3.5-flash-lite"))