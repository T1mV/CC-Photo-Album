const totalLayouts = 4;

let currentLayout = 1;
let isMirrored = false;

const albumContainer = document.querySelector(".album-container");
const previousButton = document.querySelector("#previous-layout");
const nextButton = document.querySelector("#next-layout");
const mirrorButton = document.querySelector("#mirror-layout");
const layoutIndicator = document.querySelector("#layout-indicator");


function updateLayout() {
    
    albumContainer.dataset.layout = currentLayout;
    albumContainer.dataset.mirrored = isMirrored;

    layoutIndicator.textContent = `Layout ${currentLayout}${isMirrored ? " (Mirrored)" : ""}`;
    
    mirrorButton.textContent = isMirrored ? "Normal layout" : "Mirror layout";
}

function detectOrientation(images) {

    images.forEach(image => {

        const card = image.closest(".small-image-card");

        if (image.naturalWidth >= image.naturalHeight) {
            card.dataset.orientation = "landscape";
        } else {
            card.dataset.orientation = "portrait";
        }
    });
}

function detectLayout(images) {

    const landscapeCount = images.filter(image => image.naturalWidth >= image.naturalHeight).length;
    const portraitCount = images.filter(image => image.naturalHeight > image.naturalWidth).length;

    if (landscapeCount === 3) return 1;
    if (landscapeCount === 2 && portraitCount === 1) return 2;
    if (landscapeCount === 1 && portraitCount === 2) return 3;
    if (portraitCount === 3) return 4;

    return 1;
}


async function setAutomaticLayout(images) {

    await Promise.all(images.map(image => image.decode()));

    detectOrientation(images);
    
    currentLayout = detectLayout(images);
    
    updateLayout();
    
}


nextButton.addEventListener("click", function() {

    currentLayout++;

    if (currentLayout > totalLayouts) {currentLayout = 1};

    updateLayout();
})

previousButton.addEventListener("click", function() {

    currentLayout--;

    if (currentLayout < 1) {currentLayout = totalLayouts};

    updateLayout();
})

mirrorButton.addEventListener("click", function() {
    
    isMirrored = !isMirrored
    updateLayout();

})

updateLayout();