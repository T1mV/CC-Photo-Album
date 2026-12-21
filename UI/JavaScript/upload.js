const uploadArea = document.getElementById("upload-area");
const photoInput = document.getElementById("photo-input");
const browseButton = document.getElementById("browse-button");
const folderInput = document.getElementById("folder-input");
const folderButton = document.getElementById("folder-button");
const previewGrid = document.getElementById("preview-grid");
const photoCount = document.getElementById("photo-count");
const emptyMessage = document.getElementById("empty-message");
const createAlbumButton = document.getElementById("create-album-button");
const statusMessage = document.getElementById("status-message");

let selectedPhotos = [];
let selectionReady = false;


browseButton.addEventListener("click", () => {photoInput.click()});
folderButton.addEventListener("click", () => {folderInput.click()});
folderInput.addEventListener("change", (event) => {
    addPhotos(event.target.files);
    folderInput.value = "";
});

photoInput.addEventListener("change", (event) => {
    addPhotos(event.target.files);
    photoInput.value = "";
});

uploadArea.addEventListener("dragover", (event) => {
    event.preventDefault();
    uploadArea.classList.add("drag-over");
});
uploadArea.addEventListener("dragleave", () => {uploadArea.classList.remove("drag-over")});
uploadArea.addEventListener("drop", (event) => {
    event.preventDefault();
    uploadArea.classList.remove("drag-over");
    addPhotos(event.dataTransfer.files);
});



function addPhotos(files) {

    const imageFiles = Array.from(files).filter(file => file.type.startsWith("image/"));
    const invalidCount = files.length - imageFiles.length;

    imageFiles.forEach(file => {
        selectedPhotos.push({
            id: crypto.randomUUID(),
            file: file
        });
    });

    renderPreviews();

    if (invalidCount > 0) {
        statusMessage.textContent = `${invalidCount} non-image file(s) were ignored`;
    } else {
        statusMessage.textContent = "";
    }
}




function renderPreviews() {

    previewGrid.innerHTML = "";

    photoCount.textContent = `${selectedPhotos.length} photo${selectedPhotos.length === 1? "": "s"}`;

    createAlbumButton.disabled = selectedPhotos.length === 0;

    if (selectedPhotos.length === 0) {
        previewGrid.appendChild(emptyMessage);
        return;
    }

    selectedPhotos.forEach(photo => {

        const card = document.createElement("div");
        card.className = "photo-preview";

        const image = document.createElement("img");
        image.src = URL.createObjectURL(photo.file);
        image.alt = photo.file.name;

        const removeButton = document.createElement("button");
        removeButton.className = "remove-photo";
        removeButton.type = "button";
        removeButton.textContent = "x";
        removeButton.setAttribute("aria-label", `Remove ${photo.file.name}`);
        removeButton.addEventListener("click", () => {removePhoto(photo.id)});
    
        card.appendChild(image);
        card.appendChild(removeButton);
        previewGrid.appendChild(card);    
    });
}



function removePhoto(id) {

    selectedPhotos = selectedPhotos.filter(photo => photo.id !== id);

    renderPreviews();
}



// =========================================
// SEND PHOTOS TO BACKEND
// =========================================


createAlbumButton.addEventListener("click", async () => {

    if (selectionReady) {
        window.location.href = "index.html";
        return;
    }

    if (selectedPhotos.length < 4) {
        statusMessage.textContent = "Please select at least four photos.";
        return;
    }

    createAlbumButton.disabled = true;
    createAlbumButton.textContent = "Selecting photos...";
    statusMessage.textContent = "Uploading photos and selecting the best four. This may take a while...";

    try {

        const formData = new FormData();

        selectedPhotos.forEach(photo => {
            formData.append("files", photo.file);
            formData.append("photo_ids", photo.id);
        });

        const response = await fetch(
            "http://127.0.0.1:8000/select-photos",
            {
                method: "POST",
                body: formData
            }
        );

        const result = await response.json();
        const selectedImages = result.images.map(image => {

            const sourcePhoto = selectedPhotos.find(photo => photo.id === image.id);

            if (!sourcePhoto) {throw new Error(`Could not find original image: ${image.filename}`)};

            const binaryString = atob(image.data);
            const bytes = new Uint8Array(binaryString.length);

            for (let i = 0; i < binaryString.length; i++) {bytes[i] = binaryString.charCodeAt(i)};

            return {
                id: image.id,
                filename: image.filename,
                title: image.title,
                caption: image.caption,
                blob: new Blob([bytes], { type: image.media_type }
                )
            };

        });

        const allUploadedImages = selectedPhotos.map(photo => ({
            id: photo.id,
            filename: photo.file.name,
            blob: photo.file
        }));

        await saveSelectedImages(selectedImages, allUploadedImages);

        selectionReady = true;

        previewGrid.innerHTML = `
            <div class="empty-message">
                Your album is ready! Continue to see your four selected photos.
            </div>
        `;

        photoCount.textContent = "4 photos selected";
        createAlbumButton.textContent = "Take me to the photo album";
        createAlbumButton.disabled = false;
        statusMessage.textContent = "Your photo selection is complete!";

    } catch (error) {

        console.error("Photo selection error:", error);
        statusMessage.textContent = `Error: ${error.message}`;
        createAlbumButton.textContent = "Try again";
        createAlbumButton.disabled = false;
    }
});


// =========================================
// INDEXEDDB
// =========================================

function openAlbumDatabase() {

    return new Promise((resolve, reject) => {

        const request = indexedDB.open("PhotoAlbumDB", 2);

        request.onupgradeneeded = (event) => {

            const database = event.target.result;

            if (!database.objectStoreNames.contains("albums")) {
                database.createObjectStore("albums", {keyPath: "id"});
            }

        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}


async function saveSelectedImages(images, allImages) {

    const database = await openAlbumDatabase();

    return new Promise((resolve, reject) => {

        const transaction = database.transaction("albums", "readwrite" );
        const store = transaction.objectStore("albums");

        store.put({id: "currentAlbum", images: images, allImages: allImages});

        transaction.oncomplete = () => {database.close(), resolve()};
        transaction.onerror = () => {database.close(), reject(transaction.error)};
        transaction.onabort = () => {database.close(), reject(transaction.error)};
    });
}

