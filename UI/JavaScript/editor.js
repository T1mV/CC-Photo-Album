const editButton = document.querySelector("#edit-album");
const editAlbumContainer = document.querySelector(".album-container");

const editorPanel = document.querySelector("#element-editor");
const editorHeading = document.querySelector("#editor-heading");

const imageEditor = document.querySelector("#image-editor");
const captionEditor = document.querySelector("#caption-editor");

const titleInput = document.querySelector("#title-input");
const captionInput = document.querySelector("#caption-input");

const regenerateTitleButton = document.querySelector("#regenerate-title");
const regenerateCaptionButton = document.querySelector("#regenerate-caption");

const saveButton = document.querySelector("#save-edit");
const cancelButton = document.querySelector("#cancel-edit");

const editorButtons = document.querySelector(".editor-buttons");
const appContainer = document.querySelector(".app-container");

const titleCounter = document.querySelector("#title-counter");
const captionCounter = document.querySelector("#caption-counter");

const currentTitle = document.querySelector("#current-title");
const currentCaption = document.querySelector("#current-caption")

const imageGallery = document.querySelector("#image-gallery");

const selectableElements = [
    ".small-image",
    ".main-image",
    ".small-image-caption",
    ".main-description"
];

let isEditing = false;
let selectedElement = null;
let selectedGalleryPhoto = null;
let originalSelectedPhoto = null;
let allUploadedImages = [];
let currentAlbumImages = [];


editButton.addEventListener("click", function() {

    isEditing = !isEditing;

    editAlbumContainer.dataset.editMode = isEditing;

    editButton.textContent = isEditing ? "Done editing" : "Edit album";

    editButton.setAttribute("aria-pressed", isEditing);

    editButton.classList.toggle("editing", isEditing);

    if (isEditing) {

        appContainer.classList.add("editor-open");
        editorPanel.hidden = false;

        editorHeading.textContent = "Select an element to edit";

        captionEditor.hidden = true;
        imageEditor.hidden = true;
        editorButtons.hidden = true;

    } else {

        clearSelection();
        closeEditor();

    }

});


editAlbumContainer.addEventListener("click", function(event) {

    if (!isEditing) return;

    const clickedElement = event.target.closest(selectableElements.join(", "));

    if (!clickedElement) return;

    clearSelection();

    selectedElement = clickedElement;
    selectedElement.classList.add("selected-element");

    openEditor(selectedElement);
});


async function openEditor(element) {

    editorPanel.hidden = false;

    const isCaption = element.matches(".small-image-caption, .main-description");

    if (isCaption) {

        editorHeading.textContent = "Edit caption";

        captionEditor.hidden = false;
        imageEditor.hidden = true;
        editorButtons.hidden = false;

        const title = element.querySelector("h3, h2");
        const caption = element.querySelector("p");

        currentTitle.textContent = title.textContent;
        currentCaption.textContent = caption.textContent;

        titleInput.value = "";
        captionInput.value = "";

        titleCounter.textContent = `${titleInput.value.length} / 50`;
        captionCounter.textContent = `${captionInput.value.length} / 250`;
    
    } else {

        editorHeading.textContent = "Edit image";

        captionEditor.hidden = true;
        imageEditor.hidden = false;
        editorButtons.hidden = false;

        selectedGalleryPhoto = null;
        imageGallery.innerHTML = "";

        try {

            await loadAllUploadedImages();

            const selectedIndex = getSelectedImageIndex();
            originalSelectedPhoto = currentAlbumImages[selectedIndex] || null;

            if (allUploadedImages.length === 0) {

                imageGallery.textContent = "No uploaded images found.";

            } else {

                allUploadedImages.forEach(photo => {

                    const card = document.createElement("button");
                    card.type = "button";
                    card.className = "image-gallery-item";
                    card.dataset.imageId = photo.id;

                    const image = document.createElement("img");
                    image.src = URL.createObjectURL(photo.blob);
                    image.alt = photo.filename;

                    const filename = document.createElement("span");
                    filename.textContent = photo.filename;
                    filename.title = photo.filename;

                    const usedLabel = document.createElement("span");
                    usedLabel.className = "image-used-label";
                    usedLabel.textContent = "In album";

                    const isUsed = currentAlbumImages.some(albumImage => isSamePhoto(albumImage, photo));

                    if (isUsed) {card.appendChild(usedLabel)};

                    card.appendChild(image);
                    card.appendChild(filename);

                    imageGallery.appendChild(card);
                });
            }

        } catch (error) {

            console.error("Could not load uploaded images:", error);
            editorHeading.textContent = "Could not load uploaded images";
        }
    }
}


function resetEditor() {

    editorHeading.textContent = "Select an element to edit";

    captionEditor.hidden = true;
    imageEditor.hidden = true;
    editorButtons.hidden = true;

}


titleInput.addEventListener("input", function() {titleCounter.textContent = `${titleInput.value.length} / 50`});
captionInput.addEventListener("input", function() {captionCounter.textContent = `${captionInput.value.length} / 250`});

regenerateTitleButton.addEventListener("click", () => {regenerateText("title", regenerateTitleButton)});
regenerateCaptionButton.addEventListener("click", () => {regenerateText("caption", regenerateCaptionButton)});


async function regenerateText(textType, button) {

    if (!selectedElement) return;

    const originalButtonText = button.textContent;

    try {

        button.disabled = true;
        button.textContent = "Generating...";

        await loadAllUploadedImages();

        const imageIndex = getSelectedImageIndex();
        const photo = currentAlbumImages[imageIndex];

        if (!photo || !photo.blob) {throw new Error("Could not find the selected album image.")};

        const formData = new FormData();

        formData.append("image", photo.blob, photo.filename);
        formData.append("text_type", textType);

        const response = await fetch("http://127.0.0.1:8000/regenerate-text", {method: "POST", body: formData});
        const result = await response.json();

        if (!response.ok) {throw new Error(result.detail || "Text regeneration failed.")};

        if (textType === "title") {

            titleInput.value = result.text;
            titleCounter.textContent = `${titleInput.value.length} / 50`;

        } else {

            captionInput.value = result.text;
            captionCounter.textContent = `${captionInput.value.length} / 250`;
        }

        editorHeading.textContent = "Edit caption";

    } catch (error) {
        console.error("Could not regenerate text:", error);
        editorHeading.textContent = "AI generation failed. Please try again.";
    } finally {
        button.disabled = false;
        button.textContent = originalButtonText;
    }
}



saveButton.addEventListener("click", async function() {

    if (!selectedElement) return;

    const isCaption = selectedElement.matches(".small-image-caption, .main-description");

    if (isCaption) {

        const title = selectedElement.querySelector("h3, h2");
        const caption = selectedElement.querySelector("p");

        if (!title || !caption) return;
        if (titleInput.value.trim() !== "") {title.textContent = titleInput.value};
        if (captionInput.value.trim() !== "") {caption.textContent = captionInput.value};

    } else {

        if (!selectedGalleryPhoto) {
            editorHeading.textContent = "Please select an image first.";
            return;
        }

        try {

            saveButton.disabled = true;
            saveButton.textContent = "Saving...";

            await replaceAlbumImage(selectedGalleryPhoto);

            selectedElement.src = URL.createObjectURL(selectedGalleryPhoto.blob);
            selectedElement.alt = selectedGalleryPhoto.filename;

            updateGallery();
        } catch (error) {

            console.error("Could not save changes:", error);
            editorHeading.textContent = "Could not save image.";
            return;

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "Save changes";
        }
    }

    selectedGalleryPhoto = null;
    originalSelectedPhoto = null;

    clearSelection();
    resetEditor();
});


cancelButton.addEventListener("click", function() {

    if (selectedElement && selectedElement.matches(".small-image, .main-image")) {

        if (originalSelectedPhoto) {
            selectedElement.src = URL.createObjectURL(originalSelectedPhoto.blob);
            selectedElement.alt = originalSelectedPhoto.filename;
        }
    }

    selectedGalleryPhoto = null;
    originalSelectedPhoto = null;

    clearSelection();
    resetEditor();
});

function closeEditor() {

    appContainer.classList.remove("editor-open");

    editorPanel.hidden = true;
    captionEditor.hidden = true;
    imageEditor.hidden = true;
    editorButtons.hidden = true;
}

function clearSelection() {

    if (selectedElement) {
        selectedElement.classList.remove("selected-element");
        selectedElement = null;
    }
}




// image editing


function isSamePhoto(albumImage, photo) {
    if (albumImage.id && photo.id) {return albumImage.id === photo.id};
    return albumImage.filename === photo.filename;
}


async function loadAllUploadedImages() {
    
    const database = await new Promise((resolve, reject) => {

        const request = indexedDB.open("PhotoAlbumDB", 1);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

    const album = await new Promise((resolve, reject) => {

        const transaction = database.transaction("albums", "readonly");
        const store = transaction.objectStore("albums");
        const request = store.get("currentAlbum");

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);

        transaction.oncomplete = () => database.close();
    });

    allUploadedImages = album?.allImages || [];
    currentAlbumImages = album?.images || [];
}


imageGallery.addEventListener("click", function(event) {

    const clickedImage = event.target.closest(".image-gallery-item");

    if (!clickedImage || !selectedElement) return;

    const photo = allUploadedImages.find(image => image.id === clickedImage.dataset.imageId);

    if (!photo) return;

    const albumIndex = currentAlbumImages.findIndex(albumImage => isSamePhoto(albumImage, photo));

    document.querySelectorAll(".image-gallery-item").forEach(card => {card.classList.remove("selected")});

    clickedImage.classList.add("selected");

    if (albumIndex !== -1) {

        restoreImagePreview();

        selectedElement.classList.remove("selected-element");
        selectedElement = getAlbumImageElement(albumIndex);
        selectedElement.classList.add("selected-element");

        selectedGalleryPhoto = null;
        originalSelectedPhoto = currentAlbumImages[albumIndex];

        editorHeading.textContent = "Edit image";

        updateGallery();

        return;
    }

    selectedGalleryPhoto = photo;
    selectedElement.src = URL.createObjectURL(photo.blob);
    selectedElement.alt = photo.filename;
});



function restoreImagePreview() {

    if (!selectedElement || !originalSelectedPhoto) return;

    selectedElement.src = URL.createObjectURL(originalSelectedPhoto.blob);
    selectedElement.alt = originalSelectedPhoto.filename;
}


function getAlbumImageElement(index) {

    if (index === 3) {return document.querySelector(".main-image")};

    const smallImages = Array.from(document.querySelectorAll(".small-image"));

    return smallImages[index];
}


function getSelectedImageIndex() {

    if (!selectedElement) return -1;

    if (selectedElement.matches(".main-image") || selectedElement.matches(".main-description")) {return 3};

    if (selectedElement.matches(".small-image")) {

        const smallImages = Array.from(document.querySelectorAll(".small-image"));

        return smallImages.indexOf(selectedElement);
    }

    if (selectedElement.matches(".small-image-caption")) {

        const smallCards = Array.from(document.querySelectorAll(".small-image-card"));
        const selectedCard = selectedElement.closest(".small-image-card");

        return smallCards.indexOf(selectedCard);
    }
    return -1;
}



async function replaceAlbumImage(photo) {

    const database = await new Promise((resolve, reject) => {

        const request = indexedDB.open("PhotoAlbumDB", 1);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

    return new Promise((resolve, reject) => {

        const transaction = database.transaction("albums", "readwrite");
        const store = transaction.objectStore("albums");
        const request = store.get("currentAlbum");

        request.onsuccess = () => {
            const album = request.result;

            if (!album) {
                transaction.abort();
                return;
            }

            const imageIndex = getSelectedImageIndex();

            if (imageIndex < 0 || imageIndex >= album.images.length) {
                transaction.abort();
                return;
            }

            const alreadyUsed = album.images.some(
                (image, index) =>
                    index !== imageIndex &&
                    isSamePhoto(image, photo)
            );

            if (alreadyUsed) {
                transaction.abort();
                return;
            }

            const currentImage = album.images[imageIndex];

            album.images[imageIndex] = {...currentImage, id: photo.id, filename: photo.filename, blob: photo.blob};
            currentAlbumImages[imageIndex] = album.images[imageIndex];
            store.put(album);
        };

        request.onerror = () => transaction.abort();
        transaction.oncomplete = () => {database.close(), resolve()};
        transaction.onerror = () => {database.close(), reject(transaction.error)};
        transaction.onabort = () => {database.close(), reject(transaction.error || new Error("Image replacement failed."))};
    });
}

function updateGallery() {

    document.querySelectorAll(".image-gallery-item").forEach(card => {

        const photo = allUploadedImages.find(image => image.id === card.dataset.imageId);

        if (!photo) return;

        const isUsed = currentAlbumImages.some(albumImage => isSamePhoto(albumImage, photo));
        const existingLabel = card.querySelector(".image-used-label");

        if (isUsed && !existingLabel) {

            const label = document.createElement("span");
            label.className = "image-used-label";
            label.textContent = "In album";

            card.insertBefore(label, card.querySelector("img"));

        } else if (!isUsed && existingLabel) {existingLabel.remove()};

        card.disabled = false;
        card.title = "";
    });
}
