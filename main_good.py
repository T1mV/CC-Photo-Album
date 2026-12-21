import tempfile
from pathlib import Path
from functions import process_images, select_best_photos

quality = 100.0
input_folder = "/home/zuzia/Desktop/studia/year2/creativity/photo_book/Photos-1-001"
output_folder = "/home/zuzia/Desktop/studia/year2/creativity/photo_book/output"

with tempfile.TemporaryDirectory() as temp_folder:
    # Step 1: keep only sharp, non-screenshot photos
    process_images(input_folder, quality, temp_folder)
    # Step 2: from duplicates keep only the best one
    select_best_photos(Path(temp_folder), Path(output_folder))

print("NEW VERSION RUNNING")
