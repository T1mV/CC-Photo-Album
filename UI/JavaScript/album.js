
// =========================================
// LOAD SELECTED PHOTOS
// =========================================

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

        const smallTitles = document.querySelectorAll(".small-image-caption h3");
        const mainTitle = document.querySelector(".main-description h2");
        const smallCaptions = document.querySelectorAll(".small-image-caption p");
        const mainCaption = document.querySelector(".main-description p");

        const images = album.images;
        const smallImages = document.querySelectorAll(".small-image");

        for (let i = 0; i < 3; i++) {

            const imageUrl = URL.createObjectURL(images[i].blob);

            smallImages[i].src = imageUrl;
            smallImages[i].alt = images[i].filename;
            if (images[i].title) smallTitles[i].textContent = images[i].title;
            if (images[i].caption) smallCaptions[i].textContent = images[i].caption;

        }

        await setAutomaticLayout(Array.from(smallImages));

        const mainImage = document.querySelector(".main-image");

        mainImage.src = URL.createObjectURL(images[3].blob);
        mainImage.alt = images[3].filename;
        if (images[3].title) mainTitle.textContent = images[3].title; 
        if (images[3].caption) mainCaption.textContent = images[3].caption;

    } catch (error) {
        console.error("Could not load album photos:", error);
    }

}

loadAlbumPhotos();
