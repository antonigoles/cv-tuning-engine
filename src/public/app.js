const editor = document.getElementById("jsonEditor");
const lineNumbers = document.getElementById("lineNumbers");
const errorBar = document.getElementById("errorBar");
const statusBadge = document.getElementById("statusBadge");
const cursorInfo = document.getElementById("cursorInfo");
const previewIframe = document.getElementById("previewIframe");
const paperFrame = document.getElementById("paperFrame");
const assetSelect = document.getElementById("assetSelect");
const fileInput = document.getElementById("fileInput");
const formatBtn = document.getElementById("formatBtn");
const tuneBtn = document.getElementById("tuneBtn");
const exportBtn = document.getElementById("exportBtn");
const printBtn = document.getElementById("printBtn");
const viewModeBtn = document.getElementById("viewModeBtn");
const refreshBtn = document.getElementById("refreshBtn");
const splitter = document.getElementById("splitter");
const editorPane = document.getElementById("editorPane");
const workspace = document.getElementById("workspace");
const toast = document.getElementById("toast");

// Tune modal elements
const tuneModal = document.getElementById("tuneModal");
const closeTuneModal = document.getElementById("closeTuneModal");
const cancelTuneBtn = document.getElementById("cancelTuneBtn");
const runTuneBtn = document.getElementById("runTuneBtn");
const advertSelect = document.getElementById("advertSelect");
const advertText = document.getElementById("advertText");
const tuneStatus = document.getElementById("tuneStatus");

// Database / Users / CVs bar elements
const dbBar = document.getElementById("dbBar");
const userSelect = document.getElementById("userSelect");
const newUserBtn = document.getElementById("newUserBtn");
const userCvSelect = document.getElementById("userCvSelect");
const newCvBtn = document.getElementById("newCvBtn");
const saveCvBtn = document.getElementById("saveCvBtn");
const deleteCvBtn = document.getElementById("deleteCvBtn");

// New User modal elements
const userModal = document.getElementById("userModal");
const closeUserModal = document.getElementById("closeUserModal");
const cancelUserBtn = document.getElementById("cancelUserBtn");
const createUserSubmitBtn = document.getElementById("createUserSubmitBtn");
const newUserName = document.getElementById("newUserName");
const newUserEmail = document.getElementById("newUserEmail");
const userModalStatus = document.getElementById("userModalStatus");

let currentUserId = "";
let currentCvId = "";
let userCvsCache = [];

const STARTER_CV = {
    name: "Jan",
    lastName: "Kowalski",
    location: "Wrocław, Poland",
    phone: "+48 123 456 789",
    email: "jan.kowalski@example.com",
    summary: "Software Engineer passionate about clean architecture and scalable systems.",
    workExperience: [
        {
            company: "ACME CORP",
            jobTitle: "Software Engineer",
            location: "Wrocław, Poland",
            date: "2024 - Now",
            bulletPoints: [
                "Designed and maintained backend REST APIs in TypeScript and Deno.",
                "Improved build and deployment reliability across core services."
            ]
        }
    ],
    education: [
        {
            schoolName: "UNIVERSITY OF WROCŁAW",
            degree: "Bachelor of Engineering",
            location: "Wrocław, Poland",
            date: "2020 - 2024",
            description: "Computer Science"
        }
    ],
    activities: [],
    additional: [
        {
            title: "Technical Skills",
            content: "TypeScript, Deno, Node.js, PostgreSQL, Docker, Git"
        }
    ]
};

let renderTimer = null;
let activeController = null;
let toastTimer = null;
let isFullWidth = false;

function setStatus(text, kind) {
    statusBadge.textContent = text;
    statusBadge.className = `badge badge-${kind}`;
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
    updateCursorInfo();
    if (triggerRender) {
        renderNow();
    }
}

function autoResizeIframe() {
    try {
        const doc = previewIframe.contentDocument;
        if (doc && doc.body) {
            const height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, 1050);
            previewIframe.style.height = `${height + 40}px`;
        }
    } catch {
        // Ignore cross-origin or transient errors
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

async function renderNow() {
    clearTimeout(renderTimer);

    let parsed;
    try {
        parsed = parseEditorJson();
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
        const res = await fetch("/api/cv/render/html?format=html", {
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

// Editor events
editor.addEventListener("input", () => {
    updateLineNumbers();
    updateCursorInfo();
    scheduleRender();
});

editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
});

editor.addEventListener("keyup", updateCursorInfo);
editor.addEventListener("click", updateCursorInfo);

editor.addEventListener("keydown", (e) => {
    // Tab inserts 4 spaces
    if (e.key === "Tab") {
        e.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        const val = editor.value;
        editor.value = val.slice(0, start) + "    " + val.slice(end);
        editor.selectionStart = editor.selectionEnd = start + 4;
        updateLineNumbers();
        updateCursorInfo();
        scheduleRender();
    }
    // Ctrl+Shift+F formats JSON
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        formatJson();
    }
    // Ctrl+S exports HTML & JSON
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        exportCurrentCV();
    }
});

function formatJson() {
    try {
        const parsed = parseEditorJson();
        setEditorValue(parsed, true);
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
    if (previewIframe.contentWindow) {
        previewIframe.contentWindow.focus();
        previewIframe.contentWindow.print();
    }
});

// Import local JSON file
fileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        setEditorValue(parsed, true);
        showToast(`Loaded ${file.name}`);
    } catch (err) {
        showError(`Invalid JSON file: ${err.message}`);
    } finally {
        fileInput.value = "";
    }
});

// Export HTML & JSON via REST API
async function exportCurrentCV() {
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before exporting: ${err.message}`);
        return;
    }

    const defaultName = `${(parsed.name || "cv").toLowerCase()}_${(parsed.lastName || "export").toLowerCase()}`
        .replace(/[^a-z0-9_-]+/g, "_");
    const filename = prompt("Export filename (saved in exports/):", defaultName);
    if (!filename) return;

    try {
        const res = await fetch("/api/exports", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cv: parsed, filename, saveJson: true })
        });
        const data = await res.json();
        if (!res.ok) {
            showError(data.error || "Export failed");
            return;
        }
        showToast(`Saved ${data.html.filename} & ${data.json.filename}`);
    } catch (err) {
        showError(`Export failed: ${err.message}`);
    }
}

exportBtn.addEventListener("click", exportCurrentCV);

// Load assets list (CVs and adverts)
async function loadAssets() {
    try {
        const res = await fetch("/api/assets");
        if (!res.ok) return;
        const { cvs = [], adverts = [] } = await res.json();

        for (const name of cvs) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            assetSelect.appendChild(opt);
        }

        for (const name of adverts) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            advertSelect.appendChild(opt);
        }

        if (cvs.length > 0) {
            const preferred = cvs.includes("my_base_cv.json") ? "my_base_cv.json" : cvs[0];
            assetSelect.value = preferred;
            await loadAssetCV(preferred);
            return;
        }
    } catch {
        // Fall through to starter CV
    }
    setEditorValue(STARTER_CV, true);
}

async function loadAssetCV(filename) {
    if (!filename) return;
    try {
        setStatus("Loading...", "loading");
        const res = await fetch(`/api/assets/cv/${encodeURIComponent(filename)}`);
        const data = await res.json();
        if (!res.ok) {
            showError(data.error || `Failed to load ${filename}`);
            setStatus("Error", "error");
            return;
        }
        setEditorValue(data.cv, true);
        showToast(`Loaded ${filename}`);
    } catch (err) {
        showError(`Failed to load ${filename}: ${err.message}`);
        setStatus("Error", "error");
    }
}

assetSelect.addEventListener("change", () => {
    if (assetSelect.value) {
        loadAssetCV(assetSelect.value);
    }
});

// LLM Tune modal
function openTuneModal() {
    tuneStatus.textContent = "";
    tuneModal.classList.remove("hidden");
}

function hideTuneModal() {
    tuneModal.classList.add("hidden");
}

tuneBtn.addEventListener("click", openTuneModal);
closeTuneModal.addEventListener("click", hideTuneModal);
cancelTuneBtn.addEventListener("click", hideTuneModal);

advertSelect.addEventListener("change", async () => {
    const filename = advertSelect.value;
    if (!filename) {
        advertText.value = "";
        return;
    }
    try {
        const res = await fetch(`/api/assets/advert/${encodeURIComponent(filename)}`);
        if (!res.ok) return;
        const data = await res.json();
        advertText.value = data.text || "";
    } catch {
        // Ignore
    }
});

runTuneBtn.addEventListener("click", async () => {
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        tuneStatus.textContent = `Fix JSON first: ${err.message}`;
        return;
    }

    runTuneBtn.disabled = true;
    tuneStatus.textContent = "Tuning with LLM (this may take a moment)...";
    setStatus("Tuning...", "loading");

    try {
        const res = await fetch("/api/cv/tune", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                cv: parsed,
                advert: advertText.value.trim() || undefined,
                renderHtml: true
            })
        });
        const data = await res.json();
        if (!res.ok) {
            tuneStatus.textContent = data.details || data.error || "Tuning failed";
            setStatus("Tune failed", "error");
            return;
        }

        setEditorValue(data.cv, false);
        if (data.html) {
            previewIframe.srcdoc = data.html;
        } else {
            await renderNow();
        }
        setStatus("Tuned", "ok");
        hideTuneModal();
        showToast("CV tuned successfully");
    } catch (err) {
        tuneStatus.textContent = `Request failed: ${err.message}`;
        setStatus("Tune failed", "error");
    } finally {
        runTuneBtn.disabled = false;
    }
});

// Resizable split pane
let isDragging = false;

splitter.addEventListener("mousedown", (e) => {
    e.preventDefault();
    isDragging = true;
    splitter.classList.add("dragging");
    previewIframe.style.pointerEvents = "none";
});

window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const rect = workspace.getBoundingClientRect();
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
// Database Users & CVs UI
// ========================

function updateDbControlsState() {
    const hasUser = Boolean(currentUserId);
    const hasCv = Boolean(currentUserId && currentCvId);
    userCvSelect.disabled = !hasUser;
    newCvBtn.disabled = !hasUser;
    saveCvBtn.disabled = !hasCv;
    deleteCvBtn.disabled = !hasCv;
}

async function initDatabaseBar() {
    try {
        const res = await fetch("/api/health");
        if (!res.ok) return;
        const health = await res.json();
        if (health.database !== "connected") return;

        dbBar.classList.remove("hidden");
        await loadUsers();
    } catch {
        // DB bar remains hidden if health check fails
    }
}

async function loadUsers(selectUserId = "") {
    const res = await fetch("/api/users");
    if (!res.ok) return;
    const { users = [] } = await res.json();

    userSelect.innerHTML = '<option value="">Select user...</option>';
    for (const user of users) {
        const opt = document.createElement("option");
        opt.value = user.id;
        opt.textContent = `${user.name} (${user.email})`;
        userSelect.appendChild(opt);
    }

    if (selectUserId && users.some((u) => u.id === selectUserId)) {
        currentUserId = selectUserId;
        userSelect.value = selectUserId;
        await loadUserCvs(selectUserId);
    } else if (users.length > 0 && !currentUserId) {
        currentUserId = users[0].id;
        userSelect.value = currentUserId;
        await loadUserCvs(currentUserId);
    }
    updateDbControlsState();
}

async function loadUserCvs(userId, selectCvId = "") {
    currentCvId = "";
    userCvsCache = [];
    userCvSelect.innerHTML = '<option value="">Select CV...</option>';

    if (!userId) {
        updateDbControlsState();
        return;
    }

    const res = await fetch(`/api/users/${encodeURIComponent(userId)}/cvs`);
    if (!res.ok) return;
    const { cvs = [] } = await res.json();
    userCvsCache = cvs;

    for (const cv of cvs) {
        const opt = document.createElement("option");
        opt.value = cv.id;
        opt.textContent = cv.title;
        userCvSelect.appendChild(opt);
    }

    if (selectCvId && cvs.some((c) => c.id === selectCvId)) {
        currentCvId = selectCvId;
        userCvSelect.value = selectCvId;
        const found = cvs.find((c) => c.id === selectCvId);
        if (found) setEditorValue(found.data, true);
    }
    updateDbControlsState();
}

userSelect.addEventListener("change", async () => {
    currentUserId = userSelect.value;
    await loadUserCvs(currentUserId);
});

userCvSelect.addEventListener("change", () => {
    currentCvId = userCvSelect.value;
    const found = userCvsCache.find((c) => c.id === currentCvId);
    if (found) {
        setEditorValue(found.data, true);
        showToast(`Loaded "${found.title}"`);
    }
    updateDbControlsState();
});

newCvBtn.addEventListener("click", async () => {
    if (!currentUserId) return;
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before saving: ${err.message}`);
        return;
    }

    const title = prompt("New CV title:", `${parsed.name || "My"} CV`);
    if (!title || !title.trim()) return;

    const res = await fetch(`/api/users/${encodeURIComponent(currentUserId)}/cvs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), data: parsed })
    });
    const body = await res.json();
    if (!res.ok) {
        showError(body.error || "Failed to create CV");
        return;
    }
    await loadUserCvs(currentUserId, body.cv.id);
    showToast(`Created CV "${body.cv.title}"`);
});

saveCvBtn.addEventListener("click", async () => {
    if (!currentUserId || !currentCvId) return;
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before saving: ${err.message}`);
        return;
    }

    const res = await fetch(
        `/api/users/${encodeURIComponent(currentUserId)}/cvs/${encodeURIComponent(currentCvId)}`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data: parsed })
        }
    );
    const body = await res.json();
    if (!res.ok) {
        showError(body.error || "Failed to save CV");
        return;
    }
    const idx = userCvsCache.findIndex((c) => c.id === currentCvId);
    if (idx >= 0) userCvsCache[idx] = body.cv;
    showToast(`Saved "${body.cv.title}" to DB`);
});

deleteCvBtn.addEventListener("click", async () => {
    if (!currentUserId || !currentCvId) return;
    const found = userCvsCache.find((c) => c.id === currentCvId);
    if (!confirm(`Delete CV "${found?.title || currentCvId}"?`)) return;

    const res = await fetch(
        `/api/users/${encodeURIComponent(currentUserId)}/cvs/${encodeURIComponent(currentCvId)}`,
        { method: "DELETE" }
    );
    if (!res.ok) {
        showError("Failed to delete CV");
        return;
    }
    showToast(`Deleted "${found?.title || "CV"}"`);
    await loadUserCvs(currentUserId);
});

// New User modal
function openUserModal() {
    userModalStatus.textContent = "";
    newUserName.value = "";
    newUserEmail.value = "";
    userModal.classList.remove("hidden");
    newUserName.focus();
}

function hideUserModal() {
    userModal.classList.add("hidden");
}

newUserBtn.addEventListener("click", openUserModal);
closeUserModal.addEventListener("click", hideUserModal);
cancelUserBtn.addEventListener("click", hideUserModal);

createUserSubmitBtn.addEventListener("click", async () => {
    const name = newUserName.value.trim();
    const email = newUserEmail.value.trim();
    if (!name || !email) {
        userModalStatus.textContent = "Name and email are required.";
        return;
    }

    createUserSubmitBtn.disabled = true;
    try {
        const res = await fetch("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email })
        });
        const body = await res.json();
        if (!res.ok) {
            userModalStatus.textContent = body.error || "Failed to create user.";
            return;
        }
        hideUserModal();
        await loadUsers(body.user.id);
        showToast(`Created user ${body.user.name}`);
    } finally {
        createUserSubmitBtn.disabled = false;
    }
});

// Boot
loadAssets();
initDatabaseBar();
