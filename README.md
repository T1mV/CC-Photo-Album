# Computational Creavity Photo Album

Our project (group 39) is a proof-of-concept of a photobook/album assistant. It is a proof-of-concept because it is limited in many aspects that a finished product would not be. The main limitation here is that our product only works for 2 pages. Nonetheless, it still allows the user to upload photos of some event and get a (hopefully) nice looking photobook of 2 pages out it. The creativity from the system comes in the form of filtering the user selected photos, choosing a theme and layout for the filtered photos, adding LLM-generated titles and captions to the photos, and visualizing it all as a photobook of 2 pages. The creativity from the user comes in the form of the user selecting photos to be uploaded in the first place, and editing the provided photobook by changing the different elements, more about this later.

## Setup Instructions
To get our project to work, please do the following:
- Use Python 3.14.7 to guarantee that it works. Other versions may work as well but we cannot confirm that.
- Install all the requirements from requirements.txt.
- Create a .env file and add it in the project root, alongside run.py, requirements.txt, and this README.md file. Next, add this in the .env file: `GEMINI_API_KEY=`. Then get a Google AI Studio API key and add it directly after the equal sign. It would look like this: `GEMINI_API_KEY=[your key here]`.
- Because of the API requirement, our project does need an internet connection. We also use a commercial LLM, so do not use private photos if you have any privacy concerns. We have also tested our system quite a lot and have never run into any usage limits, however, that does not mean that they do not exist. Lastly, our system does use retries in case the API connection fails, but we cannot guarantee that it will always work even with those retries. The terminal will print a line for each failed attempt and if the LLM connection fails completely then the images will use filler titles and captions instead (which will very likely not be accurate).
- Finally, you can run the project by using `python run.py`, which should open a tab on your browser for the photobook. If that does not automatically happen, the following link should work: http://127.0.0.1:5500/UI/HTML/upload.html.

## Running the System Instructions

The following list will briefly run you through how to use our system (including the creativity from the user):
- First you upload quite a lot of photos (preferably 20+ with good image quality). The system will then start the selection and theme generation procedure.
- Once the above ends, you can choose from 5 possible themes. Without enough photos, there might be a very limited amount of themes (or only 1).
- After selecting a theme, you can create the album, which will start the title and caption generation process. 
- Once this ends, you can go to the album where you are presented with many editing options:
  - Changing the layout: changes the positions of the images and their respective titles and captions on the page with 3 images. These layouts are all pre-defined and cannot be manually changed by the user.
  - Mirroring the layout
  - Changing the background colours to any of the ones in the pre-defined list.
  - Changing the theme if there are any other options in the list.
  - Editing the album: click on a photo to swap it for another photo. Some photos may not be available due to the theme. You can also click on the titles and the captions, and manually change them or re-generate them using the LLM. 
- Finally, you can export/save the photobook as PDF or JPEG.

## Report

Our submission also includes a report, which goes into more detail about our system's implementation, evaluation, and reflection, among other things.

