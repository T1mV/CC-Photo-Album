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

const regenerateImageTitleCheckbox = document.querySelector("#regenerate-image-title");
const regenerateImageCaptionCheckbox = document.querySelector("#regenerate-image-caption");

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
let currentThemeImages = [];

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
                renderImageGallery();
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



async function generateReplacementText(photo, textType) {

    const formData = new FormData();

    formData.append("image", photo.blob, photo.filename);
    formData.append("text_type", textType);

    const response = await fetch(
        "http://127.0.0.1:8000/regenerate-text",
        {
            method: "POST",
            body: formData
        }
    );

    const result = await response.json();

    return result.text;
}



function updateAlbumText(imageIndex, photo) {

    let textContainer;

    if (imageIndex === 3) {
        textContainer = document.querySelector(".main-description");
    } else {
        const smallCards = document.querySelectorAll(".small-image-card");
        textContainer = smallCards[imageIndex].querySelector(".small-image-caption");
    }

    const title = textContainer.querySelector("h3, h2");
    const caption = textContainer.querySelector("p");

    title.textContent = photo.title;
    caption.textContent = photo.caption;
}



async function prepareReplacementText(photo) {

    const generatedText = {};

    if (regenerateImageTitleCheckbox.checked) {generatedText.title = await generateReplacementText(photo, "title")};
    if (regenerateImageCaptionCheckbox.checked) {generatedText.caption = await generateReplacementText(photo, "caption")};

    return generatedText;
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

            const imageIndex = getSelectedImageIndex();
            const generatedText = await prepareReplacementText(selectedGalleryPhoto);

            await replaceAlbumImage(selectedGalleryPhoto, generatedText);

            selectedElement.src = URL.createObjectURL(selectedGalleryPhoto.blob);
            selectedElement.alt = selectedGalleryPhoto.filename;

            if (selectedElement.matches(".main-image")) {
                const replacementImage = new Image();

                replacementImage.onload = () => {
                    selectedElement.dataset.orientation =
                        replacementImage.naturalWidth >= replacementImage.naturalHeight
                            ? "landscape"
                            : "portrait";
                };

                replacementImage.src = selectedElement.src;
            }

            updateAlbumText(imageIndex, currentAlbumImages[imageIndex]);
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

        const request = indexedDB.open("PhotoAlbumDB", 2);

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
    currentThemeImages= album?.themePhotos?.[album?.selectedTheme] || [];
}


imageGallery.addEventListener("click", function(event) {

    const clickedImage = event.target.closest(".image-gallery-item");

    if (!clickedImage || !selectedElement || clickedImage.disabled) return;

    const photo =
        currentAlbumImages.find(image => image.id === clickedImage.dataset.imageId) ||
        currentThemeImages.find(image => image.id === clickedImage.dataset.imageId) ||
        allUploadedImages.find(image => image.id === clickedImage.dataset.imageId);    
        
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

        // updateGallery();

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



async function replaceAlbumImage(photo, generatedText = {}) {

    const database = await new Promise((resolve, reject) => {

        const request = indexedDB.open("PhotoAlbumDB", 2);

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

            album.images[imageIndex] = {
                ...currentImage, 
                id: photo.id, 
                filename: photo.filename, 
                blob: photo.blob,
                ...generatedText
            };
            currentAlbumImages[imageIndex] = album.images[imageIndex];
            store.put(album);
        };

        request.onerror = () => transaction.abort();
        transaction.oncomplete = () => {database.close(), resolve()};
        transaction.onerror = () => {database.close(), reject(transaction.error)};
        transaction.onabort = () => {database.close(), reject(transaction.error || new Error("Image replacement failed."))};
    });
}



async function regenerateAlbumImage(button) {

    const originalButtonText = button.textContent;

    try {

        button.disabled = true;
        button.textContent = "Selecting image...";

        await loadAllUploadedImages();

        const imageIndex = getSelectedImageIndex();
        const availablePhotos = currentThemeImages.filter(photo => !currentAlbumImages.some(albumPhoto => isSamePhoto(albumPhoto, photo)));

        if (availablePhotos.length === 0) {
            editorHeading.textContent = "No other photos available in this theme.";
            return;
        }

        const randomIndex = Math.floor(Math.random() * availablePhotos.length);
        const replacementPhoto = availablePhotos[randomIndex];
        const generatedText = await prepareReplacementText(replacementPhoto)

        await replaceAlbumImage(replacementPhoto, generatedText);

        selectedElement.src = URL.createObjectURL(replacementPhoto.blob);
        selectedElement.alt = replacementPhoto.filename;

        if (selectedElement.matches(".main-image")) {
            const replacementImage = new Image();

            replacementImage.onload = () => {
                selectedElement.dataset.orientation =
                    replacementImage.naturalWidth >= replacementImage.naturalHeight
                        ? "landscape"
                        : "portrait";
            };

            replacementImage.src = selectedElement.src;
        }

        updateAlbumText(imageIndex, currentAlbumImages[imageIndex]);

        originalSelectedPhoto = currentAlbumImages[imageIndex];
        selectedGalleryPhoto = null;

        renderImageGallery();

    } catch (error) {
        console.error("could not regenerate image:", error);
        editorHeading.textContent = "could not replace image";

    } finally {
        button.disabled = false;
        button.textContent = originalButtonText;
    }
}



function updateGallery() {
    renderImageGallery();
}



function renderImageGallery() {

    imageGallery.innerHTML = "";

    const albumIds = new Set(currentAlbumImages.map(photo => photo.id));
    const themeIds = new Set(currentThemeImages.map(photo => photo.id));
    const availableThemePhotos = currentThemeImages.filter(photo => !albumIds.has(photo.id));
    const otherPhotos = allUploadedImages.filter(photo => !themeIds.has(photo.id) && !albumIds.has(photo.id));

    createGallerySection("Currently in album", currentAlbumImages, true);
    createGallerySection("Current theme", availableThemePhotos, true);
    createGallerySection("Other photos", otherPhotos, false);
}


function createGallerySection(title, photos, selectable) {

    const section = document.createElement("div");
    section.className = "image-gallery-section";

    const heading = document.createElement("h4");
    heading.className = "image-gallery-section-title";
    heading.textContent = title;

    const photoContainer = document.createElement("div");
    photoContainer.className = "image-gallery-section-items";

    section.appendChild(heading);
    section.appendChild(photoContainer);

    if (photos.length === 0) {

        const emptyMessage = document.createElement("p");
        emptyMessage.textContent = "No other photos in this theme.";

        photoContainer.appendChild(emptyMessage);

    } else {

        photos.forEach(photo => {

            const card = document.createElement("button");

            card.type = "button";
            card.className = "image-gallery-item";
            card.dataset.imageId = photo.id;
            card.disabled = !selectable;

            const selectedImageIndex = getSelectedImageIndex();
            const selectedAlbumPhoto = selectedImageIndex >= 0
                ? currentAlbumImages[selectedImageIndex]
                : null;
            const isSelected = selectedGalleryPhoto
                ? isSamePhoto(selectedGalleryPhoto, photo)
                : selectedAlbumPhoto && isSamePhoto(selectedAlbumPhoto, photo);

            if (isSelected) {card.classList.add("selected")};
   

            const image = document.createElement("img");
            image.src = URL.createObjectURL(photo.blob);
            image.alt = photo.filename;

            const filename = document.createElement("span");
            filename.textContent = photo.filename;
            filename.title = photo.filename;

            card.appendChild(image);
            card.appendChild(filename);

            if (albumIdsContain(photo.id)) {

                const usedLabel = document.createElement("span");
                usedLabel.className = "image-used-label";
                usedLabel.textContent = "In album";

                card.insertBefore(usedLabel, image);
            }

            photoContainer.appendChild(card);
        });
    }

        if (title === "Currently in album") {

        const regenerateImageButton = document.createElement("button");

        regenerateImageButton.type = "button";
        regenerateImageButton.className = regenerateTitleButton.className;
        regenerateImageButton.textContent = "Reselect image";

        const availablePhotos = currentThemeImages.filter(photo => !currentAlbumImages.some(albumPhoto => isSamePhoto(albumPhoto, photo)));

        regenerateImageButton.disabled = availablePhotos.length === 0;
        regenerateImageButton.addEventListener("click", function() {regenerateAlbumImage(regenerateImageButton)});

        section.appendChild(regenerateImageButton);
    }

    imageGallery.appendChild(section);
}


function albumIdsContain(photoId) {
    return currentAlbumImages.some(photo => photo.id === photoId);
}
