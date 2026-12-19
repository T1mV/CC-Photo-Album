const editButton = document.querySelector("#edit-album");
const editAlbumContainer = document.querySelector(".album-container");
const editorPanel = document.querySelector("#element-editor");
const editorHeading = document.querySelector("#editor-heading");
const imageEditor = document.querySelector("#image-editor");
const captionEditor = document.querySelector("#caption-editor");
const titleInput = document.querySelector("#title-input");
const captionInput = document.querySelector("#caption-input");
const saveButton = document.querySelector("#save-edit");
const cancelButton = document.querySelector("#cancel-edit");
const editorButtons = document.querySelector(".editor-buttons");
const appContainer = document.querySelector(".app-container");
const titleCounter = document.querySelector("#title-counter");
const captionCounter = document.querySelector("#caption-counter");
const selectableElements = [
    ".small-image",
    ".main-image",
    ".small-image-caption",
    ".main-description"
];

let isEditing = false;
let selectedElement = null;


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


function clearSelection() {

    if (selectedElement) {
        selectedElement.classList.remove("selected-element");
        selectedElement = null;
    }
}



function openEditor(element) {

    editorPanel.hidden = false;

    const isCaption = element.matches(".small-image-caption, .main-description");

    if (isCaption) {

        editorHeading.textContent = "Edit caption";

        captionEditor.hidden = false;
        imageEditor.hidden = true;
        editorButtons.hidden = false;

        const title = element.querySelector("h3, h2");
        const caption = element.querySelector("p");

        titleInput.value = title.textContent;
        captionInput.value = caption.textContent;

        titleCounter.textContent = `${titleInput.value.length} / 50`;
        captionCounter.textContent = `${captionInput.value.length} / 250`;
    
    } else {

        editorHeading.textContent = "Edit image"

        captionEditor.hidden = true;
        imageEditor.hidden = true;
        editorButtons.hidden = true;
    }
}


function resetEditor() {

    editorHeading.textContent = "Select an element to edit";

    captionEditor.hidden = true;
    imageEditor.hidden = true;
    editorButtons.hidden = true;

}


titleInput.addEventListener("input", function() {

    titleCounter.textContent = `${titleInput.value.length} / 50`;
});

captionInput.addEventListener("input", function() {

    titleCounter.textContent = `${captionInput.value.length} / 250`;
});


saveButton.addEventListener("click", function() {

    if (!selectedElement) return;

    const title = selectedElement.querySelector("h3, h2");
    const caption = selectedElement.querySelector("p");

    if (!title || !caption) return;

    title.textContent = titleInput.value;
    caption.textContent = captionInput.value;

    clearSelection();
    resetEditor();
});


cancelButton.addEventListener("click", function() {
    clearSelection();
    resetEditor();
})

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

