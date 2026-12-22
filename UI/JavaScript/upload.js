const uploadArea = document.getElementById("upload-area");
const photoInput = document.getElementById("photo-input");
const folderInput = document.getElementById("folder-input");

const browseButton = document.getElementById("browse-button");
const folderButton = document.getElementById("folder-button");

const previewGrid = document.getElementById("preview-grid");
const photoCount = document.getElementById("photo-count");
const emptyMessage = document.getElementById("empty-message");
const createAlbumButton = document.getElementById("create-album-button");
const statusMessage = document.getElementById("status-message");

const themeSelection = document.getElementById("theme-selection");
const themeOptionsContainer = document.getElementById("theme-options");

const progressContainer = document.getElementById("progress-container");
const progressBar = document.getElementById("progress-bar");
const progressPercentage = document.getElementById("progress-percentage");
const progressText = document.getElementById("progress-text");
const progressLabel = document.getElementById("progress-label");

let selectionReady = false;
let selectionSessionId = null;
let selectedThemeId = null;
let selectedPhotos = [];
let availableThemes = [];


// ######################################
// #### Image input ##############
// ###########################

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


// ######################################
// #### add and remove ##############
// ###########################


function addPhotos(files) {

    if (selectionSessionId !== null) return;

    const imageFiles = Array.from(files).filter(file => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name));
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

    if (selectionSessionId !== null) return;

    selectedPhotos = selectedPhotos.filter(photo => photo.id !== id);

    renderPreviews();
}


createAlbumButton.addEventListener("click", async () => {

    if (selectionReady) {
        window.location.href = "index.html";
        return;
    }

    if (!selectionSessionId) {
        await analyseUploadedPhotos();
        return;
    }

    if (selectedThemeId) {
        await createAlbum();
    }
});


// ######################################
// #### analyse photos ##############
// ###########################


function updateProgress(percentage, message) {

    const safePercentage = Math.max(0, Math.min(100, percentage));

    progressBar.style.width = `${safePercentage}%`;
    progressPercentage.textContent = `${Math.round(safePercentage)}%`;
    progressText.textContent = message;
}

function wait(seconds) {
    return new Promise(resolve => setTimeout(resolve, seconds))
}


async function analyseUploadedPhotos() {

    if (selectedPhotos.length < 4) {
        statusMessage.textContent = "Please select at least four photos.";
        return;
    }

    createAlbumButton.disabled = true;
    createAlbumButton.textContent = "Selecting photos...";

    browseButton.disabled = true;
    folderButton.disabled = true;
    statusMessage.textContent = "";

    progressContainer.hidden = false;
    progressLabel.textContent = "Analysing your photos";

    updateProgress(0, "Uploading your photos...");    


    try {

        const formData = new FormData();

        selectedPhotos.forEach(photo => {
            formData.append("files", photo.file);
            formData.append("photo_ids", photo.id);
        });

        const response = await fetch(
            "http://127.0.0.1:8000/analyse-photos",
            {
                method: "POST",
                body: formData
            }
        );

        const startResult = await response.json();
        const taskId = startResult.task_id

        if (!response.ok) {throw new Error(startResult.detail || "Photo analysis did not start")};


        let result = null;
        let processing = true;

        while (processing) {

            await wait(500);

            const progressResponse = await fetch(`http://127.0.0.1:8000/task-progress/${taskId}`);           
            const progressResult = await progressResponse.json();

            updateProgress(progressResult.percentage, progressResult.message);

            if (progressResult.status === "completed") {
                result = progressResult.result;
                processing = false;
            } else if (progressResult.status === "failed") {
                throw new Error(progressResult.error || "photo analysis failed");
            }
        }


        selectionSessionId = result.session_id;
        availableThemes = result.theme_options;

        renderThemeOptions(availableThemes);

        themeSelection.hidden = false;
        progressContainer.hidden = true;

        createAlbumButton.textContent = "Choose a photo theme";
        createAlbumButton.disabled = true;

        statusMessage.textContent = "Your photos have been analysed, choose one of the themes below";
        photoCount.textContent = `${selectedPhotos.length} photots analysed`;

    } catch (error) {
        console.error("Photo selection error:", error);
        statusMessage.textContent = `Error: ${error.message}`;
        createAlbumButton.textContent = "Try again";
        createAlbumButton.disabled = false;
        browseButton.disabled = false;
        folderButton.disabled = false;
    }
}

// ######################################
// #### show themes ##############
// ###########################

function renderThemeOptions(themeoptions) {

    themeOptionsContainer.innerHTML = "";

    themeoptions.forEach(theme => {

        const card = document.createElement("button");

        card.type = "button";
        card.className = "theme-option";

        // if (theme.id === "general") {card.classList.add("general-theme")};
        if (!theme.available) {
            card.disabled = true;
            card.classList.add("unavailable");
        }

        const title = document.createElement("h3");
        title.textContent = theme.title;

        const description = document.createElement("p");
        description.textContent = theme.description;

        card.appendChild(title);
        card.appendChild(description);

        if (theme.type === "cluster") {

            const photoInfo = document.createElement("span")
            photoInfo.textContent = `${theme.photo_count} photos in this group`;

            card.appendChild(photoInfo);
        }

        if (!theme.available) {

            const unavailableMessage = document.createElement("span");
            unavailableMessage.textContent ="Not enough photos available";

            card.appendChild(unavailableMessage);
        }

        card.addEventListener("click", () => {

            if (!theme.available) {return};

            selectedThemeId = theme.id;

            document.querySelectorAll(".theme-option").forEach(option => {option.classList.remove("selected")});

            card.classList.add("selected");

            createAlbumButton.textContent = "Create my album";
            createAlbumButton.disabled = false;

            statusMessage.textContent =`Selected theme: ${theme.title}`;
        });

        themeOptionsContainer.appendChild(card);
    });
}



// ######################################
// #### create album ##############
// ##########################


async function createAlbum() {

    createAlbumButton.disabled = true;
    createAlbumButton.textContent = "Creating your album...";
    statusMessage.textContent = "";

    progressContainer.hidden = false;
    progressLabel.textContent = "Creating your photo album";
    updateProgress(0, "Preparing your album...");

    try {

        const formData = new FormData();

        formData.append("session_id", selectionSessionId);
        formData.append("theme_id", selectedThemeId);

        const response = await fetch(
            "http://127.0.0.1:8000/create-album",
            {
                method: "POST",
                body: formData
            }
        );

        const startResult = await response.json();
        if (!response.ok) {throw new Error(startResult.detail || "Album creation failed.")};

        const taskId = startResult.task_id;
        if (!taskId) {throw new Error("The backend did not return a task ID.")};

        let result = null;
        let processing = true;

        while (processing) {

            await wait(500);

            const progressResponse = await fetch(`http://127.0.0.1:8000/task-progress/${taskId}`);
            const progressResult = await progressResponse.json();

            updateProgress(progressResult.percentage, progressResult.message);

            if (progressResult.status === "completed") {
                result = progressResult.result;
                processing = false;
            } else if (progressResult.status === "failed") {
                throw new Error(progressResult.error || "album creation failed");
            }
        }



        const imageCache = new Map();
        const themes = {};

        Object.entries(result.themes).forEach(([themeId, images]) => {

            themes[themeId] = images.map(image => {

                if (imageCache.has(image.id)) {return imageCache.get(image.id)};

                const binaryString = atob(image.data);
                const bytes = new Uint8Array(binaryString.length);

                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }

                const convertedImage = {
                    id: image.id,
                    filename: image.filename,
                    title: image.title,
                    caption: image.caption,
                    blob: new Blob([bytes], { type: image.media_type })
                };

                imageCache.set(image.id, convertedImage);

                return convertedImage;
            });
        });

        const themePhotos = {};

        Object.entries(result.theme_photos).forEach(([themeId, images]) => {

            themePhotos[themeId] = images.map(image => {

                if (imageCache.has(image.id)) {return imageCache.get(image.id)};

                const binaryString = atob(image.data);
                const bytes = new Uint8Array(binaryString.length);

                for (let i = 0; i < binaryString.length; i++) {bytes[i] = binaryString.charCodeAt(i)};

                const convertedImage = {id: image.id, filename: image.filename, blob: new Blob([bytes], { type: image.media_type })};
                imageCache.set(image.id, convertedImage);

                return convertedImage;
            });
        });

        const selectedImages = themes[result.selected_theme];

        if (!selectedImages || selectedImages.length !== 4) {
            throw new Error("The selected theme does not contain four photos.");
        }

        const allUploadedImages = selectedPhotos.map(photo => ({id: photo.id, filename: photo.file.name, blob: photo.file}));

        await saveSelectedImages(selectedImages, allUploadedImages, themes, themePhotos, result.selected_theme, availableThemes);

        selectionReady = true;

        updateProgress(100, "Your photo album is ready!");

        previewGrid.innerHTML = `
            <div class="empty-message">
                Your album is ready! Continue to see your four selected photos.
            </div>
        `;

        themeSelection.hidden = true;
        progressContainer.hidden = true;
    
        photoCount.textContent = "4 photos selected";
        createAlbumButton.textContent = "Take me to the photo album";
        createAlbumButton.disabled = false;
        statusMessage.textContent ="Your photo selection is complete!";

    } catch (error) {
        console.error("Album creation error:", error);
        progressContainer.hidden = true;
        statusMessage.textContent = `Error: ${error.message}`;
        createAlbumButton.textContent = "Try again";
        createAlbumButton.disabled = false;
    }
}




// ######################################
// #### IndexDDB ##############
// ##########################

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


async function saveSelectedImages(images, allImages, themes, themePhotos, selectedTheme, themeOptions) {

    const database = await openAlbumDatabase();

    return new Promise((resolve, reject) => {

        const transaction = database.transaction("albums", "readwrite" );
        const store = transaction.objectStore("albums");

        store.put(
            {
                id: "currentAlbum", 
                images: images, 
                allImages: allImages, 
                themes: themes, 
                themePhotos: themePhotos,
                selectedTheme: selectedTheme, 
                themeOptions: themeOptions
            });

        transaction.oncomplete = () => {database.close(), resolve()};
        transaction.onerror = () => {database.close(), reject(transaction.error)};
        transaction.onabort = () => {database.close(), reject(transaction.error)};
    });
}

