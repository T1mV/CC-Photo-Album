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

    const mainImage = document.querySelector(".main-image");

    if (mainImage) {
        mainImage.dataset.orientation = mainImage.naturalWidth >= mainImage.naturalHeight 
        ? "landscape" : "portrait";
    }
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

    const mainImage = document.querySelector(".main-image");

    await Promise.all([
        ...images.map(image => image.decode()),
        mainImage ? mainImage.decode() : Promise.resolve()
    ]);

    detectOrientation(images);
    currentLayout = detectLayout(images);
    updateLayout();
    updatePortraitHeroLayout();
}



function updatePortraitHeroLayout() {
    const mainImage = document.querySelector(".main-image");
    const mainSection = document.querySelector(".main-image-section");

    if (!mainImage || !mainSection) return;

    if (
        mainImage.dataset.orientation !== "portrait" ||
        window.innerWidth <= 800
    ) {
        mainSection.style.removeProperty("grid-template-columns");
        return;
    }

    if (!mainImage.complete || !mainImage.naturalWidth) return;

    const sectionStyle = getComputedStyle(mainSection);
    const availableWidth = mainSection.clientWidth - parseFloat(sectionStyle.paddingLeft) - parseFloat(sectionStyle.paddingRight);
    const availableHeight = mainSection.clientHeight - parseFloat(sectionStyle.paddingTop) - parseFloat(sectionStyle.paddingBottom);

    if (availableWidth <= 0 || availableHeight <= 0) return;

    const maximumImageWidth = availableWidth * (2 / 3);
    const imageRatio = mainImage.naturalWidth / mainImage.naturalHeight;
    const actualImageWidth = Math.min(maximumImageWidth, availableHeight * imageRatio);

    mainSection.style.gridTemplateColumns = `${actualImageWidth}px minmax(0, 1fr)`;
}

const mainImage = document.querySelector(".main-image");
const mainSection = document.querySelector(".main-image-section");

if (mainImage && mainSection) {
    mainImage.addEventListener("load", updatePortraitHeroLayout);
    const heroResizeObserver = new ResizeObserver(() => {updatePortraitHeroLayout()});
    heroResizeObserver.observe(mainSection);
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