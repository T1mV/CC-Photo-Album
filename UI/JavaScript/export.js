const exportButton = document.querySelector("#export-album");
const exportFormat = document.querySelector("#export-format");
const albumToExport = document.querySelector(".album-container");


exportButton.addEventListener("click", async function () {

    const format = exportFormat.value;
    const originalButtonText = exportButton.textContent;

    try {

        exportButton.disabled = true;
        exportButton.textContent = "Preparing export...";

        const wasEditing = albumToExport.dataset.editMode;
        const selectedElements = Array.from(albumToExport.querySelectorAll(".selected-element"));
        delete albumToExport.dataset.editMode;

        selectedElements.forEach(element => {element.classList.remove("selected-element")});

        try {

            if (format === "pdf-two-page") {

                const leftPage = document.querySelector(".small-images");
                const rightPage = document.querySelector(".main-image-section");

                await waitForImages(leftPage);
                await waitForImages(rightPage);

                const leftCanvas = await captureAlbumElement(leftPage);
                const rightCanvas = await captureAlbumElement(rightPage);

                exportAsTwoPagePDF(leftCanvas, rightCanvas);

            } else {

                await waitForImages(albumToExport);
                const canvas = await captureAlbumElement(albumToExport);

                if (format === "jpg") {
                    await exportAsJPG(canvas);
                } else {
                    exportAsPDF(canvas);
                }
            }

        } finally {
            if (wasEditing !== undefined) {albumToExport.dataset.editMode = wasEditing};
            selectedElements.forEach(element => {element.classList.add("selected-element")});
        }
    } catch (error) {
        console.error("Album export failed:", error);
    } finally {
        exportButton.disabled = false;
        exportButton.textContent = originalButtonText;
    }
});




async function waitForImages(element) {

    const images = Array.from(element.querySelectorAll("img"));

    await Promise.all(
        images.map(image => {

            if (image.complete) {return Promise.resolve()};

            return new Promise(resolve => {
                image.addEventListener("load", resolve, { once: true });
                image.addEventListener("error", resolve, { once: true });
            });
        })
    );
}



async function captureAlbumElement(element) {
    return await html2canvas(element, {scale: 2, useCORS: true, backgroundColor: null, logging: false});
}



function exportAsJPG(canvas) {

    return new Promise((resolve, reject) => {

        canvas.toBlob(function (blob) {
            downloadFile(blob, "photo-album.jpg");
            resolve();
        }, "image/jpeg", 0.95);
    });
}



function exportAsPDF(canvas) {

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation: "landscape", unit: "mm", format: "a4"});

    addCanvasToPDF(pdf, canvas);
    pdf.save("photo-album.pdf");
}




function exportAsTwoPagePDF(leftCanvas, rightCanvas) {

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation: "portrait", unit: "mm", format: "a4"});

    addCanvasToPDF(pdf, leftCanvas);
    pdf.addPage();
    addCanvasToPDF(pdf, rightCanvas);
    pdf.save("photo-album-two-pages.pdf");
}




function addCanvasToPDF(pdf, canvas) {

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const availableWidth = pageWidth - margin * 2;
    const availableHeight = pageHeight - margin * 2;
    const imageRatio = canvas.width / canvas.height;

    let imageWidth = availableWidth;
    let imageHeight = imageWidth / imageRatio;

    if (imageHeight > availableHeight) {
        imageHeight = availableHeight;
        imageWidth = imageHeight * imageRatio;
    }

    const x = (pageWidth - imageWidth) / 2;
    const y = (pageHeight - imageHeight) / 2;
    const imageData = canvas.toDataURL("image/jpeg", 0.95);

    pdf.addImage(imageData, "JPEG", x, y, imageWidth, imageHeight);
}



function downloadFile(blob, filename) {

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {URL.revokeObjectURL(url)}, 1000);
}


