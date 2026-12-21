

async function loadAlbumPhotos() {

    try {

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
        });

        database.close();

        console.log("Saved theme options:", album.themeOptions);
        console.log("Saved theme photo keys:", Object.keys(album.themes));

        console.log(
            "Cluster 4 images:",
            album.themes["cluster_4"]
        );

        const photoThemeSelector = document.querySelector("#photo-theme-selector");

        album.themeOptions.forEach(theme => {

            const option = Array.from(photoThemeSelector.options).find(option => option.value === theme.id);

            if (option) {option.textContent = theme.title;}
        });

        const initialTheme = album.selectedTheme || "general";

        photoThemeSelector.value = initialTheme;

        Array.from(photoThemeSelector.options).forEach(option => {
            const themeImages = album.themes[option.value];
            option.disabled = !themeImages || themeImages.length !== 4;
        });

        await displayAlbumPhotos(album.themes[initialTheme]);

        photoThemeSelector.addEventListener("change", async () => {

            const selectedTheme = photoThemeSelector.value;
            const selectedImages = album.themes[selectedTheme];

            if (!selectedImages || selectedImages.length !== 4) {return};

            await displayAlbumPhotos(selectedImages);

            album.images = selectedImages;
            album.selectedTheme = selectedTheme;

            await saveAlbumSelection(album);
        });

    } catch (error) {
        console.error("could not load album photos:", error);
    }
}



let activeImageUrls = [];


async function displayAlbumPhotos(images) {
    
    activeImageUrls.forEach(url => URL.revokeObjectURL(url));
    activeImageUrls = [];

    const smallTitles = document.querySelectorAll(".small-image-caption h3");
    const mainTitle = document.querySelector(".main-description h2");
    const smallCaptions = document.querySelectorAll(".small-image-caption p");
    const mainCaption = document.querySelector(".main-description p");
    const smallImages = document.querySelectorAll(".small-image");
    const mainImage = document.querySelector(".main-image");

    for (let i = 0; i < 3; i++) {

        const imageUrl = URL.createObjectURL(images[i].blob);
        activeImageUrls.push(imageUrl);

        smallImages[i].src = imageUrl;
        smallImages[i].alt = images[i].filename;
        smallTitles[i].textContent = images[i].title || "";
        smallCaptions[i].textContent = images[i].caption || "";
    }

    // await setAutomaticLayout(Array.from(smallImages));

    const mainImageUrl = URL.createObjectURL(images[3].blob);
    activeImageUrls.push(mainImageUrl);

    mainImage.src = mainImageUrl;
    mainImage.alt = images[3].filename;

    mainTitle.textContent = images[3].title || "";
    mainCaption.textContent = images[3].caption || "";

    await setAutomaticLayout(Array.from(smallImages));
}



async function saveAlbumSelection(album) {

    const database = await new Promise((resolve, reject) => {

        const request = indexedDB.open("PhotoAlbumDB", 1);

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

    return new Promise((resolve, reject) => {

        const transaction = database.transaction("albums", "readwrite");
        const store = transaction.objectStore("albums");

        store.put(album);

        transaction.oncomplete = () => {database.close(), resolve()};
        transaction.onerror = () => {database.close(), reject(transaction.error)};
        transaction.onabort = () => {database.close(), reject(transaction.error)};
    });
}



loadAlbumPhotos();
