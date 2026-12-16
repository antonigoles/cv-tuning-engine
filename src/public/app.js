// Auth screen elements
const authView = document.getElementById("authView");
const appShell = document.getElementById("appShell");
const authError = document.getElementById("authError");
const googleSignInBtn = document.getElementById("googleSignInBtn");
const googleMissingHint = document.getElementById("googleMissingHint");

// Topbar & navigation elements
const brandHeader = document.getElementById("brandHeader");
const editorNav = document.getElementById("editorNav");
const backToListBtn = document.getElementById("backToListBtn");
const activeCvTitle = document.getElementById("activeCvTitle");
const dirtyDot = document.getElementById("dirtyDot");
const editorActions = document.getElementById("editorActions");
const saveStateBadge = document.getElementById("saveStateBadge");
const statusBadge = document.getElementById("statusBadge");
const generatePromptBtn = document.getElementById("generatePromptBtn");
const saveCvBtn = document.getElementById("saveCvBtn");

// Generate Prompt modal elements
const promptModal = document.getElementById("promptModal");
const closePromptModal = document.getElementById("closePromptModal");
const cancelPromptBtn = document.getElementById("cancelPromptBtn");
const promptAdvertInput = document.getElementById("promptAdvertInput");
const promptLanguageSelect = document.getElementById("promptLanguageSelect");
const promptOutputSection = document.getElementById("promptOutputSection");
const promptOutputText = document.getElementById("promptOutputText");
const promptCharCount = document.getElementById("promptCharCount");
const promptModalStatus = document.getElementById("promptModalStatus");
const copyPromptBtn = document.getElementById("copyPromptBtn");
const runGeneratePromptBtn = document.getElementById("runGeneratePromptBtn");
const moreMenuWrapper = document.getElementById("moreMenuWrapper");
const moreMenuBtn = document.getElementById("moreMenuBtn");
const moreMenu = document.getElementById("moreMenu");
const renameCvMenuBtn = document.getElementById("renameCvMenuBtn");
const deleteCvMenuBtn = document.getElementById("deleteCvMenuBtn");

// User menu
const userMenu = document.getElementById("userMenu");
const userAvatar = document.getElementById("userAvatar");
const userDisplayName = document.getElementById("userDisplayName");
const signOutBtn = document.getElementById("signOutBtn");

// Dashboard elements
const dashboardView = document.getElementById("dashboardView");
const cvGrid = document.getElementById("cvGrid");
const cvEmptyState = document.getElementById("cvEmptyState");
const cvUsageBadge = document.getElementById("cvUsageBadge");
const newCvBtn = document.getElementById("newCvBtn");
const emptyNewCvBtn = document.getElementById("emptyNewCvBtn");

// My Images dashboard & modal elements
const imageGrid = document.getElementById("imageGrid");
const imageEmptyState = document.getElementById("imageEmptyState");
const storageUsageBadge = document.getElementById("storageUsageBadge");
const uploadImageBtn = document.getElementById("uploadImageBtn");
const emptyUploadImageBtn = document.getElementById("emptyUploadImageBtn");
const uploadImageModal = document.getElementById("uploadImageModal");
const closeUploadImageModal = document.getElementById("closeUploadImageModal");
const cancelUploadImageBtn = document.getElementById("cancelUploadImageBtn");
const uploadImageForm = document.getElementById("uploadImageForm");
const tabUploadFile = document.getElementById("tabUploadFile");
const tabUploadUrl = document.getElementById("tabUploadUrl");
const uploadFilePanel = document.getElementById("uploadFilePanel");
const uploadUrlPanel = document.getElementById("uploadUrlPanel");
const imageFileInput = document.getElementById("imageFileInput");
const imageUrlInput = document.getElementById("imageUrlInput");
const imageCustomNameInput = document.getElementById("imageCustomNameInput");
const imagePresetSelect = document.getElementById("imagePresetSelect");
const uploadImageStatus = document.getElementById("uploadImageStatus");
const submitUploadImageBtn = document.getElementById("submitUploadImageBtn");

// Create CV modal
const createCvModal = document.getElementById("createCvModal");
const closeCreateCvModal = document.getElementById("closeCreateCvModal");
const cancelCreateCvBtn = document.getElementById("cancelCreateCvBtn");
const createCvForm = document.getElementById("createCvForm");
const newCvTitleInput = document.getElementById("newCvTitleInput");
const createCvStatus = document.getElementById("createCvStatus");
const submitCreateCvBtn = document.getElementById("submitCreateCvBtn");

// Editor & preview elements
const editorView = document.getElementById("editorView");
const editor = document.getElementById("jsonEditor");
const jsonHighlight = document.getElementById("jsonHighlight");
const jsonHighlightCode = document.getElementById("jsonHighlightCode");
const lineNumbers = document.getElementById("lineNumbers");
const errorBar = document.getElementById("errorBar");
const cursorInfo = document.getElementById("cursorInfo");
const previewIframe = document.getElementById("previewIframe");
const paperFrame = document.getElementById("paperFrame");
const fileInput = document.getElementById("fileInput");
const formatBtn = document.getElementById("formatBtn");
const exportBtn = document.getElementById("exportBtn");
const printBtn = document.getElementById("printBtn");
const fontPickerWrapper = document.getElementById("fontPickerWrapper");
const fontPickerBtn = document.getElementById("fontPickerBtn");
const fontPickerLabel = document.getElementById("fontPickerLabel");
const fontPickerMenu = document.getElementById("fontPickerMenu");
const spacingPickerWrapper = document.getElementById("spacingPickerWrapper");
const spacingPickerBtn = document.getElementById("spacingPickerBtn");
const spacingPopover = document.getElementById("spacingPopover");
const lineHeightSlider = document.getElementById("lineHeightSlider");
const lineHeightValue = document.getElementById("lineHeightValue");
const letterSpacingSlider = document.getElementById("letterSpacingSlider");
const letterSpacingValue = document.getElementById("letterSpacingValue");
const resetSpacingBtn = document.getElementById("resetSpacingBtn");
const viewModeBtn = document.getElementById("viewModeBtn");
const refreshBtn = document.getElementById("refreshBtn");
const splitter = document.getElementById("splitter");
const editorPane = document.getElementById("editorPane");
const toast = document.getElementById("toast");

function createBlankCV(user) {
    const fullName = (user?.name || "").trim();
    const parts = fullName ? fullName.split(/\s+/) : [];
    const firstName = parts[0] || "Your Name";
    const lastName = parts.slice(1).join(" ") || "";

    return {
        name: firstName,
        lastName,
        location: "City, Country",
        phone: "+00 000 000 000",
        email: user?.email || "you@example.com",
        summary: "",
        workExperience: [],
        education: [],
        activities: [],
        additional: []
    };
}

function createFullExampleCV() {
    return {
        name: "Alex",
        lastName: "Rivera",
        location: "Berlin, Germany",
        phone: "+49 30 1234 5678",
        email: "alex.rivera@example.com",
        summary: "Full-Stack Software Engineer with 5+ years of experience designing scalable APIs, distributed systems, and developer tools.",
        font: "Inter",
        lineHeight: 1.35,
        letterSpacing: 0,
        order: [
            "workExperience",
            "education",
            "activities",
            "additional",
            "customHTML",
            "RODOClause"
        ],
        workExperience: [
            {
                company: "NORTHSTAR CLOUD",
                jobTitle: "Senior Software Engineer",
                location: "Berlin, Germany",
                date: "Mar 2023 - Present",
                iconUrl: "",
                bulletPoints: [
                    "Architected a multi-tenant REST API serving 2M+ daily requests with 99.95% uptime.",
                    "Reduced PostgreSQL p95 query latency by 62% through indexing and query refactoring.",
                    "Mentored 4 junior engineers and led weekly architecture design reviews."
                ]
            },
            {
                company: "PIXELFORGE LABS",
                jobTitle: "Software Engineer",
                location: "Remote",
                date: "Jul 2020 - Feb 2023",
                iconUrl: "",
                bulletPoints: [
                    "Built real-time collaborative document preview features using TypeScript and WebSockets.",
                    "Automated CI/CD pipelines with Docker, cutting deployment time from 25 min to 3 min."
                ]
            }
        ],
        education: [
            {
                schoolName: "TECHNICAL UNIVERSITY OF EXAMPLE",
                degree: "B.Sc. in Computer Science",
                location: "Berlin, Germany",
                date: "Oct 2016 - Jun 2020",
                description: "Focus on Distributed Systems, Databases, and Compilers.",
                iconUrl: ""
            }
        ],
        activities: [
            {
                title: "OPEN SOURCE COLLECTIVE",
                subtitle: "Core Maintainer",
                location: "Remote",
                date: "2021 - Present",
                description: "Maintain a TypeScript CLI toolkit with 1.8k+ GitHub stars and review community pull requests.",
                iconUrl: ""
            }
        ],
        additional: [
            {
                title: "Technical Skills",
                content: "TypeScript, Deno, Node.js, Go, PostgreSQL, Redis, Docker, Kubernetes, REST APIs, GraphQL, Git, Linux"
            },
            {
                title: "Languages",
                content: "English (Fluent), German (Intermediate)"
            },
            {
                title: "Certifications",
                content: "Certified Kubernetes Application Developer (CKAD)"
            }
        ],
        customHTML: {
            title: "Portfolio & Links",
            html: "<p><strong>GitHub:</strong> https://github.com/alex-rivera &nbsp;|&nbsp; <strong>Website:</strong> https://alexrivera.dev</p>"
        },
        RODOClause: {
            companyName: "Example Corp",
            pattern: "I agree to the processing of personal data provided in this document for realising the recruitment process by {%COMPANY_NAME%}."
        }
    };
}

const AUTO_SAVE_DELAY_MS = 2000;

let authEnabled = false;
let currentUser = null;
let currentView = "dashboard"; // "dashboard" | "editor"
let userCvs = [];
let userImages = [];
let userLimits = null;
let uploadMode = "file"; // "file" | "url"
let activeCv = null; // { id, title, data, createdAt, updatedAt }
let isDirty = false;
let isSaving = false;

let renderTimer = null;
let autoSaveTimer = null;
let activeController = null;
let toastTimer = null;
let isFullWidth = false;

function apiFetch(url, options = {}) {
    return fetch(url, { credentials: "same-origin", ...options });
}

function setStatus(text, kind) {
    statusBadge.textContent = text;
    statusBadge.className = `badge badge-${kind}`;
}

function setSaveState(text, kind) {
    saveStateBadge.textContent = text;
    saveStateBadge.className = `badge badge-${kind}`;
}

function clearAutoSaveTimer() {
    if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
    }
}

function setDirty(dirty) {
    isDirty = dirty;
    dirtyDot.classList.toggle("hidden", !dirty);
    if (!dirty && currentUser && activeCv?.id) {
        setSaveState("Saved", "ok");
    }
}

function scheduleAutoSave() {
    clearAutoSaveTimer();
    if (!currentUser || !activeCv?.id) return;

    setSaveState("Unsaved", "warn");
    autoSaveTimer = setTimeout(async () => {
        autoSaveTimer = null;
        if (!isDirty || !currentUser || !activeCv?.id) return;
        await saveCurrentCv({ silent: true });
    }, AUTO_SAVE_DELAY_MS);
}

function showError(message) {
    if (!message) {
        errorBar.classList.add("hidden");
        errorBar.textContent = "";
        return;
    }
    errorBar.textContent = message;
    errorBar.classList.remove("hidden");
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
}

function formatDate(iso) {
    if (!iso) return "";
    try {
        return new Date(iso).toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    } catch {
        return iso;
    }
}

// ========================
// Three-dots Dropdown Menu
// ========================

function closeMoreMenu() {
    moreMenu.classList.add("hidden");
    moreMenuBtn.setAttribute("aria-expanded", "false");
}

moreMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = moreMenu.classList.toggle("hidden");
    moreMenuBtn.setAttribute("aria-expanded", String(!isHidden));
});

document.addEventListener("click", (e) => {
    if (!moreMenuWrapper.contains(e.target)) {
        closeMoreMenu();
    }
    if (!fontPickerWrapper.contains(e.target)) {
        closeFontPicker();
    }
    if (!spacingPickerWrapper.contains(e.target)) {
        closeSpacingPopover();
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closeMoreMenu();
        closeFontPicker();
        closeSpacingPopover();
        hideCreateCvModal();
        hidePromptModal();
        hideUploadImageModal();
    }
});

// ========================
// Generate Prompt for AI
// ========================

function openPromptModal() {
    promptModalStatus.textContent = "";
    promptModal.classList.remove("hidden");
    promptAdvertInput.focus();
}

function hidePromptModal() {
    promptModal.classList.add("hidden");
}

generatePromptBtn.addEventListener("click", openPromptModal);
closePromptModal.addEventListener("click", hidePromptModal);
cancelPromptBtn.addEventListener("click", hidePromptModal);

runGeneratePromptBtn.addEventListener("click", async () => {
    promptModalStatus.textContent = "";

    let parsedCv;
    try {
        parsedCv = parseEditorJson();
    } catch (err) {
        promptModalStatus.textContent = `Fix JSON in editor first: ${err.message}`;
        return;
    }

    const advert = promptAdvertInput.value.trim();
    if (!advert) {
        promptModalStatus.textContent = "Please paste the job advert text first.";
        promptAdvertInput.focus();
        return;
    }

    const selectedAggression = promptModal.querySelector('input[name="promptAggression"]:checked')?.value || "light_polish";
    const targetLanguage = promptLanguageSelect.value || undefined;

    runGeneratePromptBtn.disabled = true;
    try {
        const res = await apiFetch("/api/cv/generate-prompt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                cv: parsedCv,
                advert,
                aggression: selectedAggression,
                targetLanguage
            })
        });
        const data = await res.json();
        if (!res.ok) {
            promptModalStatus.textContent = data.error || "Failed to generate prompt.";
            return;
        }

        promptOutputText.value = data.prompt;
        promptCharCount.textContent = `${data.characterCount.toLocaleString()} chars`;
        promptOutputSection.classList.remove("hidden");
        copyPromptBtn.classList.remove("hidden");
        promptOutputText.scrollTop = 0;
    } catch (err) {
        promptModalStatus.textContent = `Request failed: ${err.message}`;
    } finally {
        runGeneratePromptBtn.disabled = false;
    }
});

copyPromptBtn.addEventListener("click", async () => {
    const text = promptOutputText.value;
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
        showToast("Prompt copied to clipboard!");
    } catch {
        promptOutputText.select();
        document.execCommand("copy");
        showToast("Prompt copied to clipboard!");
    }
});

// ========================
// View Switching & Routing
// ========================

function showDashboardView(updateHash = true) {
    clearAutoSaveTimer();
    currentView = "dashboard";
    activeCv = null;
    setDirty(false);
    closeMoreMenu();

    brandHeader.classList.remove("hidden");
    editorNav.classList.add("hidden");
    editorActions.classList.add("hidden");
    editorView.classList.add("hidden");
    dashboardView.classList.remove("hidden");

    if (updateHash && window.location.hash !== "" && window.location.hash !== "#/") {
        window.location.hash = "#/";
    }
}

function showEditorView(cvRecord, updateHash = true) {
    clearAutoSaveTimer();
    currentView = "editor";
    activeCv = cvRecord;
    activeCvTitle.textContent = cvRecord ? cvRecord.title : "Untitled CV";
    setDirty(false);
    closeMoreMenu();

    brandHeader.classList.add("hidden");
    editorNav.classList.remove("hidden");
    editorActions.classList.remove("hidden");
    dashboardView.classList.add("hidden");
    editorView.classList.remove("hidden");

    const hasDbCv = Boolean(currentUser && cvRecord?.id);
    saveStateBadge.classList.toggle("hidden", !hasDbCv);
    saveCvBtn.classList.toggle("hidden", !hasDbCv);
    renameCvMenuBtn.classList.toggle("hidden", !hasDbCv);
    deleteCvMenuBtn.classList.toggle("hidden", !hasDbCv);
    backToListBtn.classList.toggle("hidden", !currentUser);
    if (hasDbCv) {
        setSaveState("Saved", "ok");
    }

    if (cvRecord) {
        setEditorValue(cvRecord.data, true);
    }

    if (updateHash && cvRecord?.id) {
        const targetHash = `#/cv/${encodeURIComponent(cvRecord.id)}`;
        if (window.location.hash !== targetHash) {
            window.location.hash = targetHash;
        }
    }
}

function isPlainLeftClick(e) {
    return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

backToListBtn.addEventListener("click", async (e) => {
    if (!isPlainLeftClick(e)) return; // Allow middle-click / Ctrl+click to open in new tab
    e.preventDefault();
    if (isDirty && !confirm("You have unsaved changes. Leave without saving?")) {
        return;
    }
    showDashboardView(true);
    await loadDashboardData();
});

window.addEventListener("hashchange", async () => {
    if (!currentUser) return;
    await syncViewFromHash();
});

async function syncViewFromHash() {
    const match = window.location.hash.match(/^#\/cv\/([^/]+)$/);
    if (match) {
        const cvId = decodeURIComponent(match[1]);
        const found = userCvs.find((c) => c.id === cvId);
        if (found) {
            showEditorView(found, false);
            return;
        }
    }
    showDashboardView(false);
}

// ========================
// Dashboard: CV List
// ========================

function renderCvGrid() {
    cvGrid.innerHTML = "";
    if (userCvs.length === 0) {
        cvEmptyState.classList.remove("hidden");
        return;
    }
    cvEmptyState.classList.add("hidden");

    for (const cv of userCvs) {
        const card = document.createElement("article");
        card.className = "cv-card";
        const cvHref = `#/cv/${encodeURIComponent(cv.id)}`;

        const personName = [cv.data?.name, cv.data?.lastName].filter(Boolean).join(" ");
        const latestRole = cv.data?.workExperience?.[0]?.jobTitle || "";
        const personLine = [personName, latestRole].filter(Boolean).join(" · ");

        const top = document.createElement("a");
        top.className = "cv-card-link";
        top.href = cvHref;
        top.addEventListener("click", (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            showEditorView(cv, true);
        });

        const titleEl = document.createElement("h3");
        titleEl.className = "cv-card-title";
        titleEl.textContent = cv.title;
        top.appendChild(titleEl);

        if (personLine) {
            const personEl = document.createElement("div");
            personEl.className = "cv-card-person";
            personEl.textContent = personLine;
            top.appendChild(personEl);
        }

        const metaEl = document.createElement("div");
        metaEl.className = "cv-card-meta";
        metaEl.textContent = `Updated ${formatDate(cv.updatedAt)}`;
        top.appendChild(metaEl);

        const actions = document.createElement("div");
        actions.className = "cv-card-actions";

        const openLink = document.createElement("a");
        openLink.className = "cv-card-open";
        openLink.href = cvHref;
        openLink.textContent = "Edit →";
        openLink.addEventListener("click", (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            showEditorView(cv, true);
        });

        const btns = document.createElement("div");
        btns.className = "cv-card-btns";

        const cloneBtn = document.createElement("button");
        cloneBtn.type = "button";
        cloneBtn.className = "card-action-btn";
        cloneBtn.textContent = "Clone";
        cloneBtn.addEventListener("click", async () => {
            await cloneCvRecord(cv);
        });

        const renameBtn = document.createElement("button");
        renameBtn.type = "button";
        renameBtn.className = "card-action-btn";
        renameBtn.textContent = "Rename";
        renameBtn.addEventListener("click", async () => {
            await renameCvById(cv.id, cv.title);
        });

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "card-action-btn card-action-btn-danger";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", async () => {
            await deleteCvById(cv.id, cv.title);
        });

        btns.appendChild(cloneBtn);
        btns.appendChild(renameBtn);
        btns.appendChild(deleteBtn);
        actions.appendChild(openLink);
        actions.appendChild(btns);

        card.appendChild(top);
        card.appendChild(actions);

        cvGrid.appendChild(card);
    }
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function updateUsageBadges() {
    if (!userLimits) return;
    cvUsageBadge.textContent = `${userCvs.length} / ${userLimits.maxCvs}`;
    const totalBytes = userImages.reduce((sum, img) => sum + img.sizeBytes, 0);
    storageUsageBadge.textContent = `${formatBytes(totalBytes)} / ${formatBytes(userLimits.maxTotalStorageBytes)}`;
}

async function loadMyCvs() {
    const res = await apiFetch("/api/me/cvs");
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    if (!res.ok) {
        showToast("Failed to load your CVs");
        return;
    }
    const data = await res.json();
    userCvs = data.cvs || [];
    renderCvGrid();
    updateUsageBadges();
}

async function loadMyImages() {
    const res = await apiFetch("/api/me/images");
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    if (!res.ok) return;
    const data = await res.json();
    userImages = data.images || [];
    renderImageGrid();
    updateUsageBadges();
}

async function loadDashboardData() {
    const usageRes = await apiFetch("/api/me/usage");
    if (usageRes.ok) {
        const usageData = await usageRes.json();
        userLimits = usageData.limits;
    }
    await Promise.all([loadMyCvs(), loadMyImages()]);
}

function renderImageGrid() {
    imageGrid.innerHTML = "";
    if (userImages.length === 0) {
        imageEmptyState.classList.remove("hidden");
        return;
    }
    imageEmptyState.classList.add("hidden");

    for (const img of userImages) {
        const card = document.createElement("article");
        card.className = "image-card";

        const thumbWrap = document.createElement("a");
        thumbWrap.className = "image-thumb-wrap";
        thumbWrap.href = img.url;
        thumbWrap.target = "_blank";
        thumbWrap.rel = "noopener noreferrer";
        thumbWrap.title = "Open full image in new tab";
        const thumb = document.createElement("img");
        thumb.className = "image-thumb";
        thumb.src = `${img.path}?v=${encodeURIComponent(img.sizeBytes + "_" + img.width)}`;
        thumb.alt = img.filename;
        thumb.loading = "lazy";
        thumbWrap.appendChild(thumb);

        const body = document.createElement("div");
        body.className = "image-card-body";

        const nameEl = document.createElement("div");
        nameEl.className = "image-card-name";
        nameEl.textContent = img.filename;
        nameEl.title = img.filename;

        const savedPct = img.originalSizeBytes > 0
            ? Math.max(0, Math.round((1 - img.sizeBytes / img.originalSizeBytes) * 100))
            : 0;
        const metaEl = document.createElement("div");
        metaEl.className = "image-card-meta";
        metaEl.textContent = `${img.width}×${img.height} · ${formatBytes(img.sizeBytes)}${savedPct > 0 ? ` (-${savedPct}%)` : ""}`;

        const actions = document.createElement("div");
        actions.className = "image-card-actions";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "card-action-btn";
        copyBtn.textContent = "Copy URL";
        copyBtn.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(img.url);
                showToast("Public image URL copied!");
            } catch {
                prompt("Copy public image URL:", img.url);
            }
        });

        const rightBtns = document.createElement("div");
        rightBtns.className = "image-card-actions-right";

        const resizeBtn = document.createElement("button");
        resizeBtn.type = "button";
        resizeBtn.className = "card-action-btn";
        resizeBtn.title = "Resize to jobIcon size (100×100)";
        resizeBtn.textContent = "100×100";
        resizeBtn.addEventListener("click", async () => {
            await resizeImagePreset(img.id, "jobIcon");
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "card-action-btn card-action-btn-danger";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
            await deleteImageById(img.id, img.filename);
        });

        rightBtns.appendChild(resizeBtn);
        rightBtns.appendChild(delBtn);
        actions.appendChild(copyBtn);
        actions.appendChild(rightBtns);

        body.appendChild(nameEl);
        body.appendChild(metaEl);
        body.appendChild(actions);

        card.appendChild(thumbWrap);
        card.appendChild(body);
        imageGrid.appendChild(card);
    }
}

async function resizeImagePreset(imageId, preset) {
    const res = await apiFetch(`/api/me/images/${encodeURIComponent(imageId)}/resize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset })
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    const body = await res.json();
    if (!res.ok) {
        showToast(body.error || "Failed to resize image");
        return;
    }
    await loadMyImages();
    showToast(`Resized "${body.image.filename}" to ${body.image.width}×${body.image.height}`);
}

async function deleteImageById(imageId, filename) {
    if (!confirm(`Delete image "${filename}"? Any CV using its URL will no longer show it.`)) return;
    const res = await apiFetch(`/api/me/images/${encodeURIComponent(imageId)}`, {
        method: "DELETE"
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    if (!res.ok) {
        showToast("Failed to delete image");
        return;
    }
    await loadMyImages();
    showToast(`Deleted "${filename}"`);
}

// Upload Image Modal
function setUploadMode(mode) {
    uploadMode = mode;
    const isFile = mode === "file";
    tabUploadFile.classList.toggle("active", isFile);
    tabUploadUrl.classList.toggle("active", !isFile);
    uploadFilePanel.classList.toggle("hidden", !isFile);
    uploadUrlPanel.classList.toggle("hidden", isFile);
    uploadImageStatus.textContent = "";
}

tabUploadFile.addEventListener("click", () => setUploadMode("file"));
tabUploadUrl.addEventListener("click", () => setUploadMode("url"));

function openUploadImageModal() {
    uploadImageStatus.textContent = "";
    imageFileInput.value = "";
    imageUrlInput.value = "";
    imageCustomNameInput.value = "";
    imagePresetSelect.value = "default";
    setUploadMode("file");
    uploadImageModal.classList.remove("hidden");
}

function hideUploadImageModal() {
    uploadImageModal.classList.add("hidden");
}

uploadImageBtn.addEventListener("click", openUploadImageModal);
emptyUploadImageBtn.addEventListener("click", openUploadImageModal);
closeUploadImageModal.addEventListener("click", hideUploadImageModal);
cancelUploadImageBtn.addEventListener("click", hideUploadImageModal);

uploadImageForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    uploadImageStatus.textContent = "";
    const preset = imagePresetSelect.value;

    submitUploadImageBtn.disabled = true;
    try {
        let res;
        if (uploadMode === "file") {
            const file = imageFileInput.files?.[0];
            if (!file) {
                uploadImageStatus.textContent = "Please choose an image file.";
                return;
            }
            const formData = new FormData();
            formData.append("file", file);
            formData.append("preset", preset);
            res = await apiFetch("/api/me/images", {
                method: "POST",
                body: formData
            });
        } else {
            const url = imageUrlInput.value.trim();
            if (!url) {
                uploadImageStatus.textContent = "Please enter an image URL.";
                return;
            }
            res = await apiFetch("/api/me/images/from-url", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    url,
                    filename: imageCustomNameInput.value.trim() || undefined,
                    preset
                })
            });
        }

        if (res.status === 401) {
            hideUploadImageModal();
            showAuthScreen();
            return;
        }
        const body = await res.json();
        if (!res.ok) {
            uploadImageStatus.textContent = body.error || "Upload failed.";
            return;
        }

        hideUploadImageModal();
        await loadMyImages();
        showToast(`Uploaded "${body.image.filename}" (${formatBytes(body.image.sizeBytes)})`);
    } catch (err) {
        uploadImageStatus.textContent = `Upload failed: ${err.message}`;
    } finally {
        submitUploadImageBtn.disabled = false;
    }
});

// Create CV modal
function openCreateCvModal() {
    createCvStatus.textContent = "";
    newCvTitleInput.value = "";
    createCvModal.classList.remove("hidden");
    newCvTitleInput.focus();
}

function hideCreateCvModal() {
    createCvModal.classList.add("hidden");
}

newCvBtn.addEventListener("click", openCreateCvModal);
emptyNewCvBtn.addEventListener("click", openCreateCvModal);
closeCreateCvModal.addEventListener("click", hideCreateCvModal);
cancelCreateCvBtn.addEventListener("click", hideCreateCvModal);

createCvForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = newCvTitleInput.value.trim();
    if (!title) return;

    createCvStatus.textContent = "";
    submitCreateCvBtn.disabled = true;

    try {
        const modeInput = createCvForm.querySelector('input[name="cvStarterMode"]:checked');
        const starterMode = modeInput ? modeInput.value : "blank";
        const initialData = starterMode === "example"
            ? createFullExampleCV()
            : createBlankCV(currentUser);

        const res = await apiFetch("/api/me/cvs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title,
                data: initialData
            })
        });
        if (res.status === 401) {
            hideCreateCvModal();
            showAuthScreen();
            return;
        }
        const body = await res.json();
        if (!res.ok) {
            createCvStatus.textContent = body.error || "Failed to create CV.";
            return;
        }
        hideCreateCvModal();
        await loadMyCvs();
        showEditorView(body.cv, true);
        showToast(`Created "${body.cv.title}"`);
    } catch (err) {
        createCvStatus.textContent = `Request failed: ${err.message}`;
    } finally {
        submitCreateCvBtn.disabled = false;
    }
});

// ========================
// CV Save / Rename / Delete
// ========================

async function saveCurrentCv(options = {}) {
    const { silent = false } = options;
    if (!currentUser || !activeCv?.id || isSaving) return;
    clearAutoSaveTimer();

    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        setSaveState("Invalid JSON", "error");
        if (!silent) {
            showError(`Fix JSON before saving: ${err.message}`);
        }
        return;
    }

    isSaving = true;
    saveCvBtn.disabled = true;
    setSaveState("Saving...", "loading");
    const cvIdBeingSaved = activeCv.id;

    try {
        const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(cvIdBeingSaved)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: parsed })
        });
        if (res.status === 401) {
            showAuthScreen();
            return;
        }
        const body = await res.json();
        if (!res.ok) {
            setSaveState("Save failed", "error");
            if (!silent) showError(body.error || "Failed to save CV");
            return;
        }
        if (activeCv?.id === cvIdBeingSaved) {
            activeCv = body.cv;
        }
        const idx = userCvs.findIndex((c) => c.id === cvIdBeingSaved);
        if (idx >= 0) userCvs[idx] = body.cv;

        // Only clear dirty if user didn't type again while save was in flight
        if (!autoSaveTimer) {
            setDirty(false);
        }
        if (!silent) {
            showToast(`Saved "${body.cv.title}"`);
        }
    } catch (err) {
        setSaveState("Save failed", "error");
        if (!silent) showError(`Save failed: ${err.message}`);
    } finally {
        isSaving = false;
        saveCvBtn.disabled = false;
    }
}

async function cloneCvRecord(cv) {
    const res = await apiFetch("/api/me/cvs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            title: `${cv.title} (Copy)`,
            data: cv.data
        })
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    const body = await res.json();
    if (!res.ok) {
        showToast(body.error || "Failed to clone CV");
        return;
    }
    await loadMyCvs();
    showToast(`Cloned as "${body.cv.title}"`);
}

async function renameCvById(cvId, currentTitle) {
    const nextTitle = prompt("Rename CV:", currentTitle || "");
    if (!nextTitle || !nextTitle.trim() || nextTitle.trim() === currentTitle) return;

    const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(cvId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle.trim() })
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    const body = await res.json();
    if (!res.ok) {
        showToast(body.error || "Failed to rename CV");
        return;
    }
    if (activeCv?.id === cvId) {
        activeCv = body.cv;
        activeCvTitle.textContent = body.cv.title;
    }
    await loadMyCvs();
    showToast(`Renamed to "${body.cv.title}"`);
}

async function deleteCvById(cvId, title) {
    if (!confirm(`Delete CV "${title || cvId}"? This cannot be undone.`)) return;

    const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(cvId)}`, {
        method: "DELETE"
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    if (!res.ok) {
        showToast("Failed to delete CV");
        return;
    }
    showToast(`Deleted "${title || "CV"}"`);
    await loadMyCvs();
    if (activeCv?.id === cvId) {
        showDashboardView(true);
    }
}

saveCvBtn.addEventListener("click", saveCurrentCv);

activeCvTitle.addEventListener("click", () => {
    if (activeCv?.id) renameCvById(activeCv.id, activeCv.title);
});

renameCvMenuBtn.addEventListener("click", () => {
    closeMoreMenu();
    if (activeCv?.id) renameCvById(activeCv.id, activeCv.title);
});

deleteCvMenuBtn.addEventListener("click", () => {
    closeMoreMenu();
    if (activeCv?.id) deleteCvById(activeCv.id, activeCv.title);
});

// ========================
// Auth & Session Handling
// ========================

function showAuthScreen() {
    currentUser = null;
    userCvs = [];
    activeCv = null;
    appShell.classList.add("hidden");
    authView.classList.remove("hidden");
}

function getInitials(name, email) {
    const src = (name || email || "?").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
}

function renderUserAvatar(user) {
    userAvatar.innerHTML = "";
    if (user.image) {
        const img = document.createElement("img");
        img.src = user.image;
        img.alt = user.name || user.email;
        img.referrerPolicy = "no-referrer";
        userAvatar.appendChild(img);
    } else {
        userAvatar.textContent = getInitials(user.name, user.email);
    }
}

async function enterAppAsUser(user) {
    currentUser = user;
    authView.classList.add("hidden");
    appShell.classList.remove("hidden");

    if (user) {
        userMenu.classList.remove("hidden");
        renderUserAvatar(user);
        userDisplayName.textContent = user.name || user.email;
        userDisplayName.title = user.email;
        await loadDashboardData();
        await syncViewFromHash();
    } else {
        // Fallback mode when running without DB/auth
        userMenu.classList.add("hidden");
        showEditorView({ id: null, title: "Local Draft", data: createFullExampleCV() }, false);
    }
}

googleSignInBtn.addEventListener("click", async () => {
    authError.classList.add("hidden");
    googleSignInBtn.disabled = true;
    try {
        const res = await apiFetch("/api/auth/sign-in/social", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                provider: "google",
                callbackURL: window.location.origin + "/"
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
            authError.textContent = data.message || data.error || "Failed to start Google sign-in.";
            authError.classList.remove("hidden");
            return;
        }
        window.location.href = data.url;
    } catch (err) {
        authError.textContent = `Google sign-in error: ${err.message}`;
        authError.classList.remove("hidden");
    } finally {
        googleSignInBtn.disabled = false;
    }
});

signOutBtn.addEventListener("click", async () => {
    await apiFetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
    });
    window.location.hash = "";
    showAuthScreen();
    showToast("Signed out");
});

// ========================
// Editor & Live Preview
// ========================

function escapeHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function highlightJson(text) {
    const escaped = escapeHtml(text);
    const tokenRegex = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"&]|&(?:amp|lt|gt);)*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|[{}\[\]:,])/g;

    const highlighted = escaped.replace(tokenRegex, (match, _group, isKeyColon) => {
        if (match.startsWith('"')) {
            if (isKeyColon) {
                const colonIdx = match.lastIndexOf(":");
                const keyPart = match.slice(0, colonIdx);
                const colonPart = match.slice(colonIdx);
                return `<span class="tok-key">${keyPart}</span><span class="tok-punct">${colonPart}</span>`;
            }
            return `<span class="tok-string">${match}</span>`;
        }
        if (match === "true" || match === "false") {
            return `<span class="tok-boolean">${match}</span>`;
        }
        if (match === "null") {
            return `<span class="tok-null">${match}</span>`;
        }
        if (/^[{}\[\]:,]$/.test(match)) {
            return `<span class="tok-punct">${match}</span>`;
        }
        return `<span class="tok-number">${match}</span>`;
    });

    // Trailing newline ensures the <pre> height matches <textarea> when ending with \n
    return highlighted.endsWith("\n") ? highlighted + " " : highlighted;
}

function syncHighlightAndScroll() {
    jsonHighlightCode.innerHTML = highlightJson(editor.value);
    jsonHighlight.scrollTop = editor.scrollTop;
    jsonHighlight.scrollLeft = editor.scrollLeft;
    lineNumbers.scrollTop = editor.scrollTop;
}

function updateLineNumbers() {
    const lines = editor.value.split("\n").length;
    let nums = "";
    for (let i = 1; i <= lines; i++) {
        nums += i + (i < lines ? "\n" : "");
    }
    lineNumbers.textContent = nums;
    lineNumbers.scrollTop = editor.scrollTop;
}

function updateCursorInfo() {
    const pos = editor.selectionStart || 0;
    const before = editor.value.slice(0, pos);
    const lines = before.split("\n");
    const ln = lines.length;
    const col = lines[lines.length - 1].length + 1;
    cursorInfo.textContent = `Ln ${ln}, Col ${col}`;
}

function setEditorValue(objOrString, triggerRender = true) {
    editor.value = typeof objOrString === "string"
        ? objOrString
        : JSON.stringify(objOrString, null, 4);
    updateLineNumbers();
    syncHighlightAndScroll();
    updateCursorInfo();
    if (triggerRender) {
        renderNow();
    }
}

function autoResizeIframe() {
    try {
        const doc = previewIframe.contentDocument;
        if (doc && doc.body) {
            // Inject sleek dark scrollbar style for preview iframe only
            if (!doc.getElementById("preview-scrollbar-style")) {
                const style = doc.createElement("style");
                style.id = "preview-scrollbar-style";
                style.textContent = `
                    html, body { scrollbar-width: thin; scrollbar-color: #353c52 #12151d; }
                    ::-webkit-scrollbar { width: 7px; height: 7px; }
                    ::-webkit-scrollbar-track { background: #12151d; }
                    ::-webkit-scrollbar-thumb { background: #353c52; border-radius: 999px; }
                    ::-webkit-scrollbar-thumb:hover { background: #4b5573; }
                `;
                doc.head?.appendChild(style);
            }
            const height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, 1050);
            previewIframe.style.height = `${height + 40}px`;
        }
    } catch {
        // Ignore transient iframe errors
    }
}

previewIframe.addEventListener("load", autoResizeIframe);

function parseEditorJson() {
    const raw = editor.value.trim();
    if (!raw) {
        throw new Error("Editor is empty.");
    }
    return JSON.parse(raw);
}

const CV_FONT_OPTIONS = [
    { name: "Arial", cssFamily: '"Arial", Helvetica, sans-serif', sample: "Classic" },
    { name: "Inter", cssFamily: '"Inter", sans-serif', sample: "Modern" },
    { name: "Open Sans", cssFamily: '"Open Sans", sans-serif', sample: "Clean" },
    { name: "Lato", cssFamily: '"Lato", sans-serif', sample: "Warm" },
    { name: "Roboto", cssFamily: '"Roboto", sans-serif', sample: "Geometric" },
    { name: "Source Sans 3", cssFamily: '"Source Sans 3", sans-serif', sample: "Editorial" },
    { name: "Merriweather", cssFamily: '"Merriweather", Georgia, serif', sample: "Serif" },
    { name: "Georgia", cssFamily: 'Georgia, "Times New Roman", serif', sample: "Classic Serif" },
    { name: "Times New Roman", cssFamily: '"Times New Roman", Times, serif', sample: "Traditional" },
    { name: "JetBrains Mono", cssFamily: '"JetBrains Mono", monospace', sample: "Mono" },
];

let selectedFontName = "Arial";

function closeFontPicker() {
    fontPickerMenu.classList.add("hidden");
    fontPickerBtn.setAttribute("aria-expanded", "false");
}

function closeSpacingPopover() {
    spacingPopover.classList.add("hidden");
    spacingPickerBtn.setAttribute("aria-expanded", "false");
}

function renderFontPickerMenu() {
    fontPickerMenu.innerHTML = "";
    for (const font of CV_FONT_OPTIONS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dropdown-item font-option-item" + (font.name === selectedFontName ? " active" : "");
        btn.setAttribute("role", "menuitem");

        const nameSpan = document.createElement("span");
        nameSpan.className = "font-option-name";
        nameSpan.style.fontFamily = font.cssFamily;
        nameSpan.textContent = font.name;

        const sampleSpan = document.createElement("span");
        sampleSpan.className = "font-option-sample";
        sampleSpan.style.fontFamily = font.cssFamily;
        sampleSpan.textContent = `Aa · ${font.sample}`;

        btn.appendChild(nameSpan);
        btn.appendChild(sampleSpan);
        btn.addEventListener("click", () => {
            applyTypographyChange({ font: font.name });
            closeFontPicker();
        });
        fontPickerMenu.appendChild(btn);
    }
}

fontPickerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeSpacingPopover();
    closeMoreMenu();
    const isHidden = fontPickerMenu.classList.toggle("hidden");
    fontPickerBtn.setAttribute("aria-expanded", String(!isHidden));
});

spacingPickerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeFontPicker();
    closeMoreMenu();
    const isHidden = spacingPopover.classList.toggle("hidden");
    spacingPickerBtn.setAttribute("aria-expanded", String(!isHidden));
});

function applyTypographyChange(patch) {
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before changing typography: ${err.message}`);
        return;
    }
    if (patch.font !== undefined) parsed.font = patch.font;
    if (patch.lineHeight !== undefined) parsed.lineHeight = patch.lineHeight;
    if (patch.letterSpacing !== undefined) parsed.letterSpacing = patch.letterSpacing;

    setEditorValue(parsed, true);
    setDirty(true);
    scheduleAutoSave();
}

function syncTypographyControlsFromJson(parsed) {
    const rawFont = typeof parsed?.font === "string" ? parsed.font.trim() : "Arial";
    const match = CV_FONT_OPTIONS.find((f) => f.name.toLowerCase() === rawFont.toLowerCase()) || CV_FONT_OPTIONS[0];
    selectedFontName = match.name;
    fontPickerLabel.textContent = `Font: ${match.name}`;
    fontPickerLabel.style.fontFamily = match.cssFamily;
    renderFontPickerMenu();

    const lh = Number.isFinite(Number(parsed?.lineHeight)) ? Number(parsed.lineHeight) : 1.35;
    const clampedLh = Math.round(Math.min(2.2, Math.max(0.9, lh)) * 100) / 100;
    lineHeightSlider.value = String(clampedLh);
    lineHeightValue.textContent = clampedLh.toFixed(2);

    const ls = Number.isFinite(Number(parsed?.letterSpacing)) ? Number(parsed.letterSpacing) : 0;
    const clampedLs = Math.round(Math.min(2.5, Math.max(-0.5, ls)) * 10) / 10;
    letterSpacingSlider.value = String(clampedLs);
    letterSpacingValue.textContent = `${clampedLs.toFixed(1)}px`;
}

lineHeightSlider.addEventListener("input", () => {
    const val = Number(lineHeightSlider.value);
    lineHeightValue.textContent = val.toFixed(2);
    applyTypographyChange({ lineHeight: val });
});

letterSpacingSlider.addEventListener("input", () => {
    const val = Number(letterSpacingSlider.value);
    letterSpacingValue.textContent = `${val.toFixed(1)}px`;
    applyTypographyChange({ letterSpacing: val });
});

resetSpacingBtn.addEventListener("click", () => {
    applyTypographyChange({ lineHeight: 1.35, letterSpacing: 0 });
});

renderFontPickerMenu();

async function renderNow() {
    clearTimeout(renderTimer);

    let parsed;
    try {
        parsed = parseEditorJson();
        syncTypographyControlsFromJson(parsed);
        showError("");
    } catch (err) {
        setStatus("Invalid JSON", "error");
        showError(`JSON syntax error: ${err.message}`);
        return;
    }

    if (activeController) {
        activeController.abort();
    }
    activeController = new AbortController();
    setStatus("Rendering...", "loading");

    const startedAt = performance.now();
    try {
        const res = await apiFetch("/api/cv/render/html?format=html", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "text/html"
            },
            body: JSON.stringify(parsed),
            signal: activeController.signal
        });

        if (!res.ok) {
            const errBody = await res.json().catch(() => ({ error: res.statusText }));
            setStatus("Render error", "error");
            showError(errBody.error || `HTTP ${res.status}`);
            return;
        }

        const html = await res.text();
        previewIframe.srcdoc = html;
        const elapsed = Math.round(performance.now() - startedAt);
        setStatus(`Rendered · ${elapsed}ms`, "ok");
        showError("");
    } catch (err) {
        if (err.name === "AbortError") return;
        setStatus("Network error", "error");
        showError(`Failed to reach API: ${err.message}`);
    }
}

function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderNow, 220);
}

editor.addEventListener("input", () => {
    updateLineNumbers();
    syncHighlightAndScroll();
    updateCursorInfo();
    setDirty(true);
    scheduleRender();
    scheduleAutoSave();
});

editor.addEventListener("scroll", () => {
    jsonHighlight.scrollTop = editor.scrollTop;
    jsonHighlight.scrollLeft = editor.scrollLeft;
    lineNumbers.scrollTop = editor.scrollTop;
});

editor.addEventListener("keyup", updateCursorInfo);
editor.addEventListener("click", updateCursorInfo);

editor.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
        e.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        const val = editor.value;
        editor.value = val.slice(0, start) + "    " + val.slice(end);
        editor.selectionStart = editor.selectionEnd = start + 4;
        updateLineNumbers();
        syncHighlightAndScroll();
        updateCursorInfo();
        setDirty(true);
        scheduleRender();
        scheduleAutoSave();
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        formatJson();
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (currentUser && activeCv?.id) {
            saveCurrentCv();
        } else {
            exportCurrentCV();
        }
    }
});

function formatJson() {
    closeMoreMenu();
    try {
        const parsed = parseEditorJson();
        setEditorValue(parsed, true);
        setDirty(true);
        scheduleAutoSave();
        showToast("JSON formatted");
    } catch (err) {
        showError(`Cannot format invalid JSON: ${err.message}`);
    }
}

formatBtn.addEventListener("click", formatJson);
refreshBtn.addEventListener("click", renderNow);

viewModeBtn.addEventListener("click", () => {
    isFullWidth = !isFullWidth;
    paperFrame.classList.toggle("full-width", isFullWidth);
    viewModeBtn.textContent = isFullWidth ? "Full Width" : "A4 Paper";
    setTimeout(autoResizeIframe, 160);
});

printBtn.addEventListener("click", () => {
    closeMoreMenu();
    if (previewIframe.contentWindow) {
        previewIframe.contentWindow.focus();
        previewIframe.contentWindow.print();
    }
});

fileInput.addEventListener("change", async (e) => {
    closeMoreMenu();
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        setEditorValue(parsed, true);
        setDirty(true);
        scheduleAutoSave();
        showToast(`Imported ${file.name}`);
    } catch (err) {
        showError(`Invalid JSON file: ${err.message}`);
    } finally {
        fileInput.value = "";
    }
});

function triggerBlobDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportCurrentCV() {
    closeMoreMenu();
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before exporting: ${err.message}`);
        return;
    }

    const base = activeCv?.title || `${parsed.name || "cv"}_${parsed.lastName || "export"}`;
    const defaultName = base.toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "cv_export";

    try {
        const res = await apiFetch("/api/cv/render/html?format=html", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "text/html"
            },
            body: JSON.stringify(parsed)
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({ error: "Export failed" }));
            showError(err.error || "Export failed");
            return;
        }
        const html = await res.text();
        triggerBlobDownload(html, `${defaultName}.html`, "text/html; charset=utf-8");
        triggerBlobDownload(JSON.stringify(parsed, null, 4), `${defaultName}.json`, "application/json; charset=utf-8");
        showToast(`Downloaded ${defaultName}.html & ${defaultName}.json`);
    } catch (err) {
        showError(`Export failed: ${err.message}`);
    }
}

exportBtn.addEventListener("click", exportCurrentCV);

// ========================
// Resizable Split Pane
// ========================

let isDragging = false;

splitter.addEventListener("mousedown", (e) => {
    e.preventDefault();
    isDragging = true;
    splitter.classList.add("dragging");
    previewIframe.style.pointerEvents = "none";
});

window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const rect = editorView.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.min(75, Math.max(22, pct));
    editorPane.style.width = `${clamped}%`;
});

window.addEventListener("mouseup", () => {
    if (!isDragging) return;
    isDragging = false;
    splitter.classList.remove("dragging");
    previewIframe.style.pointerEvents = "";
});

// ========================
// Boot
// ========================

async function boot() {
    try {
        const provRes = await apiFetch("/api/auth/providers");
        if (provRes.ok) {
            const prov = await provRes.json();
            authEnabled = Boolean(prov.authEnabled);
            googleSignInBtn.disabled = !prov.google;
            googleMissingHint.classList.toggle("hidden", Boolean(prov.google));
        }
    } catch {
        authEnabled = false;
    }

    if (!authEnabled) {
        await enterAppAsUser(null);
        return;
    }

    const meRes = await apiFetch("/api/me");
    if (meRes.ok) {
        const me = await meRes.json();
        await enterAppAsUser(me.user);
    } else {
        showAuthScreen();
    }
}

boot();
