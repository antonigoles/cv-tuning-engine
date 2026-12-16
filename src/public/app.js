// Auth screen elements
const authView = document.getElementById("authView");
const appShell = document.getElementById("appShell");
const tabSignIn = document.getElementById("tabSignIn");
const tabSignUp = document.getElementById("tabSignUp");
const authForm = document.getElementById("authForm");
const authNameGroup = document.getElementById("authNameGroup");
const authName = document.getElementById("authName");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const googleAuthSection = document.getElementById("googleAuthSection");
const googleSignInBtn = document.getElementById("googleSignInBtn");

// User menu & CV bar elements
const userMenu = document.getElementById("userMenu");
const userAvatar = document.getElementById("userAvatar");
const userDisplayName = document.getElementById("userDisplayName");
const signOutBtn = document.getElementById("signOutBtn");
const cvBar = document.getElementById("cvBar");
const userCvSelect = document.getElementById("userCvSelect");
const newCvBtn = document.getElementById("newCvBtn");
const saveCvBtn = document.getElementById("saveCvBtn");
const renameCvBtn = document.getElementById("renameCvBtn");
const deleteCvBtn = document.getElementById("deleteCvBtn");

// Editor & preview elements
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

let authMode = "signin"; // "signin" | "signup"
let authEnabled = false;
let currentUser = null;
let currentCvId = "";
let userCvsCache = [];
let assetsLoaded = false;

let renderTimer = null;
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

// ========================
// Auth & Session Handling
// ========================

function setAuthMode(mode) {
    authMode = mode;
    const isSignUp = mode === "signup";
    tabSignIn.classList.toggle("active", !isSignUp);
    tabSignUp.classList.toggle("active", isSignUp);
    authNameGroup.classList.toggle("hidden", !isSignUp);
    authName.required = isSignUp;
    authPassword.autocomplete = isSignUp ? "new-password" : "current-password";
    authSubmitBtn.textContent = isSignUp ? "Create Account" : "Sign In";
    authError.classList.add("hidden");
    authError.textContent = "";
}

tabSignIn.addEventListener("click", () => setAuthMode("signin"));
tabSignUp.addEventListener("click", () => setAuthMode("signup"));

function showAuthScreen() {
    currentUser = null;
    currentCvId = "";
    userCvsCache = [];
    appShell.classList.add("hidden");
    authView.classList.remove("hidden");
    authEmail.focus();
}

function getInitials(name, email) {
    const src = (name || email || "?").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
}

async function enterAppAsUser(user) {
    currentUser = user;
    authView.classList.add("hidden");
    appShell.classList.remove("hidden");

    if (user) {
        userMenu.classList.remove("hidden");
        cvBar.classList.remove("hidden");
        userAvatar.textContent = getInitials(user.name, user.email);
        userDisplayName.textContent = user.name || user.email;
        userDisplayName.title = user.email;
    } else {
        userMenu.classList.add("hidden");
        cvBar.classList.add("hidden");
    }

    if (!assetsLoaded) {
        await loadAssetsList();
        assetsLoaded = true;
    }

    if (user) {
        const loadedSaved = await loadMyCvs();
        if (!loadedSaved) {
            await loadDefaultTemplateOrStarter();
        }
    } else {
        await loadDefaultTemplateOrStarter();
    }
}

authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.classList.add("hidden");
    authSubmitBtn.disabled = true;

    const email = authEmail.value.trim();
    const password = authPassword.value;
    const name = authName.value.trim();

    const endpoint = authMode === "signup"
        ? "/api/auth/sign-up/email"
        : "/api/auth/sign-in/email";
    const payload = authMode === "signup"
        ? { name, email, password }
        : { email, password };

    try {
        const res = await apiFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            authError.textContent = data.message || data.error || "Authentication failed.";
            authError.classList.remove("hidden");
            return;
        }

        // Verify session cookie via /api/me
        const meRes = await apiFetch("/api/me");
        if (!meRes.ok) {
            authError.textContent = "Signed in, but failed to establish session.";
            authError.classList.remove("hidden");
            return;
        }
        const me = await meRes.json();
        authPassword.value = "";
        await enterAppAsUser(me.user);
        showToast(`Welcome, ${me.user.name || me.user.email}!`);
    } catch (err) {
        authError.textContent = `Request failed: ${err.message}`;
        authError.classList.remove("hidden");
    } finally {
        authSubmitBtn.disabled = false;
    }
});

googleSignInBtn.addEventListener("click", async () => {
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
    showAuthScreen();
    showToast("Signed out");
});

// ========================
// Current User's Saved CVs
// ========================

function updateCvButtonsState() {
    const hasCv = Boolean(currentUser && currentCvId);
    saveCvBtn.disabled = !hasCv;
    renameCvBtn.disabled = !hasCv;
    deleteCvBtn.disabled = !hasCv;
}

async function loadMyCvs(selectCvId = "") {
    currentCvId = "";
    userCvsCache = [];
    userCvSelect.innerHTML = '<option value="">Unsaved draft</option>';

    const res = await apiFetch("/api/me/cvs");
    if (res.status === 401) {
        showAuthScreen();
        return false;
    }
    if (!res.ok) {
        updateCvButtonsState();
        return false;
    }

    const { cvs = [] } = await res.json();
    userCvsCache = cvs;

    for (const cv of cvs) {
        const opt = document.createElement("option");
        opt.value = cv.id;
        opt.textContent = cv.title;
        userCvSelect.appendChild(opt);
    }

    const targetId = selectCvId && cvs.some((c) => c.id === selectCvId)
        ? selectCvId
        : (cvs[0]?.id ?? "");

    if (targetId) {
        currentCvId = targetId;
        userCvSelect.value = targetId;
        const found = cvs.find((c) => c.id === targetId);
        if (found) {
            setEditorValue(found.data, true);
            updateCvButtonsState();
            return true;
        }
    }

    updateCvButtonsState();
    return false;
}

userCvSelect.addEventListener("change", () => {
    currentCvId = userCvSelect.value;
    const found = userCvsCache.find((c) => c.id === currentCvId);
    if (found) {
        setEditorValue(found.data, true);
        showToast(`Loaded "${found.title}"`);
    }
    updateCvButtonsState();
});

async function createNewCv() {
    if (!currentUser) return;
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before saving: ${err.message}`);
        return;
    }

    const title = prompt("New CV title:", `${parsed.name || "My"} CV`);
    if (!title || !title.trim()) return;

    const res = await apiFetch("/api/me/cvs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), data: parsed })
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    const body = await res.json();
    if (!res.ok) {
        showError(body.error || "Failed to create CV");
        return;
    }
    await loadMyCvs(body.cv.id);
    showToast(`Created CV "${body.cv.title}"`);
}

async function saveCurrentCv() {
    if (!currentUser || !currentCvId) return;
    let parsed;
    try {
        parsed = parseEditorJson();
    } catch (err) {
        showError(`Fix JSON before saving: ${err.message}`);
        return;
    }

    const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(currentCvId)}`, {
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
        showError(body.error || "Failed to save CV");
        return;
    }
    const idx = userCvsCache.findIndex((c) => c.id === currentCvId);
    if (idx >= 0) userCvsCache[idx] = body.cv;
    showToast(`Saved "${body.cv.title}"`);
}

async function renameCurrentCv() {
    if (!currentUser || !currentCvId) return;
    const found = userCvsCache.find((c) => c.id === currentCvId);
    const nextTitle = prompt("Rename CV:", found?.title || "");
    if (!nextTitle || !nextTitle.trim()) return;

    const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(currentCvId)}`, {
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
        showError(body.error || "Failed to rename CV");
        return;
    }
    await loadMyCvs(body.cv.id);
    showToast(`Renamed to "${body.cv.title}"`);
}

async function deleteCurrentCv() {
    if (!currentUser || !currentCvId) return;
    const found = userCvsCache.find((c) => c.id === currentCvId);
    if (!confirm(`Delete CV "${found?.title || currentCvId}"?`)) return;

    const res = await apiFetch(`/api/me/cvs/${encodeURIComponent(currentCvId)}`, {
        method: "DELETE"
    });
    if (res.status === 401) {
        showAuthScreen();
        return;
    }
    if (!res.ok) {
        showError("Failed to delete CV");
        return;
    }
    showToast(`Deleted "${found?.title || "CV"}"`);
    const loadedAnother = await loadMyCvs();
    if (!loadedAnother) {
        await loadDefaultTemplateOrStarter();
    }
}

newCvBtn.addEventListener("click", createNewCv);
saveCvBtn.addEventListener("click", saveCurrentCv);
renameCvBtn.addEventListener("click", renameCurrentCv);
deleteCvBtn.addEventListener("click", deleteCurrentCv);

// ========================
// Editor Events & Tools
// ========================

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
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        formatJson();
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (currentUser && currentCvId) {
            saveCurrentCv();
        } else if (currentUser) {
            createNewCv();
        } else {
            exportCurrentCV();
        }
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
        const res = await apiFetch("/api/exports", {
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

// ========================
// Assets & Templates
// ========================

async function loadAssetsList() {
    try {
        const res = await apiFetch("/api/assets");
        if (!res.ok) return;
        const { cvs = [], adverts = [] } = await res.json();

        assetSelect.innerHTML = '<option value="">Load template...</option>';
        for (const name of cvs) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            assetSelect.appendChild(opt);
        }

        advertSelect.innerHTML = '<option value="">None (universal tuning)</option>';
        for (const name of adverts) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            advertSelect.appendChild(opt);
        }
    } catch {
        // Ignore
    }
}

async function loadDefaultTemplateOrStarter() {
    const options = Array.from(assetSelect.options).map((o) => o.value).filter(Boolean);
    if (options.length > 0) {
        const preferred = options.includes("my_base_cv.json") ? "my_base_cv.json" : options[0];
        await loadAssetCV(preferred);
        return;
    }
    setEditorValue(STARTER_CV, true);
}

async function loadAssetCV(filename) {
    if (!filename) return;
    try {
        setStatus("Loading...", "loading");
        const res = await apiFetch(`/api/assets/cv/${encodeURIComponent(filename)}`);
        const data = await res.json();
        if (!res.ok) {
            showError(data.error || `Failed to load ${filename}`);
            setStatus("Error", "error");
            return;
        }
        setEditorValue(data.cv, true);
        showToast(`Loaded template ${filename}`);
    } catch (err) {
        showError(`Failed to load ${filename}: ${err.message}`);
        setStatus("Error", "error");
    }
}

assetSelect.addEventListener("change", () => {
    if (assetSelect.value) {
        loadAssetCV(assetSelect.value);
        assetSelect.value = "";
    }
});

// ========================
// LLM Tune Modal
// ========================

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
        const res = await apiFetch(`/api/assets/advert/${encodeURIComponent(filename)}`);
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
        const res = await apiFetch("/api/cv/tune", {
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
        showToast("CV tuned successfully (click Save CV or + New CV to store)");
    } catch (err) {
        tuneStatus.textContent = `Request failed: ${err.message}`;
        setStatus("Tune failed", "error");
    } finally {
        runTuneBtn.disabled = false;
    }
});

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
// Boot
// ========================

async function boot() {
    try {
        const provRes = await apiFetch("/api/auth/providers");
        if (provRes.ok) {
            const prov = await provRes.json();
            authEnabled = Boolean(prov.authEnabled);
            googleAuthSection.classList.toggle("hidden", !prov.google);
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
