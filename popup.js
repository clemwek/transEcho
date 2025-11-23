import { getSettings, saveSettings, LANGUAGES, LOCAL_SUPPORTED_LANGS } from './utils/settings.js';

const btnToggle = document.getElementById('toggleCapture');
const selectLang = document.getElementById('targetLang');
const divTranscript = document.getElementById('transcript');
const divTranslation = document.getElementById('translation');
const spanStatus = document.getElementById('status');
const btnOptions = document.getElementById('openOptions');
const modeBadge = document.getElementById('modeIndicator');

const btnClose = document.getElementById('btnClose');

if (btnClose) {
    btnClose.addEventListener('click', () => {
        window.close();
    });
}

btnToggle.addEventListener('click', async () => {
    if (!isRunning) {
        let tabs = await chrome.tabs.query({ audible: true, windowType: 'normal' });
        let targetTab = tabs[0];
        if (!targetTab) {
            const activeTabs = await chrome.tabs.query({ active: true, windowType: 'normal', lastFocusedWindow: true });
            targetTab = activeTabs[0];
        }
        if (!targetTab) {
            const anyTabs = await chrome.tabs.query({ active: true, windowType: 'normal' });
            targetTab = anyTabs[0];
        }

        if (!targetTab) {
            alert("No usable tab found. Please open YouTube in the main window.");
            return;
        }

        if (targetTab.url.startsWith("chrome://") || targetTab.url.startsWith("edge://") || targetTab.url.startsWith("about:")) {
            alert("Security Restriction: Cannot capture Chrome system pages. Please try on YouTube.");
            return;
        }

        console.log(`[Popup] Targeting Tab: "${targetTab.title}" (ID: ${targetTab.id})`);

        chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: targetTab.id });
        setUIState(true);

    } else {
        chrome.runtime.sendMessage({ type: 'STOP_CAPTURE' });
        setUIState(false);
    }
});

let isRunning = false;
const SAFE_LOCAL_LANGS = LOCAL_SUPPORTED_LANGS || ['en', 'es', 'ja'];

async function init() {
    const settings = await getSettings();
    const isLocalMode = settings.translationMode === 'local';

    if (modeBadge) {
        modeBadge.innerText = isLocalMode ? "LOCAL" : "REMOTE";
        modeBadge.style.background = isLocalMode ? "#e8f0fe" : "#fce8e6";
        modeBadge.style.color = isLocalMode ? "#1a73e8" : "#c5221f";
    }

    selectLang.innerHTML = ''; // Clear existing
    let currentSelectionValid = true;

    LANGUAGES.forEach(lang => {
        const opt = document.createElement('option');
        opt.value = lang.code;

        const isSupported = !isLocalMode || SAFE_LOCAL_LANGS.includes(lang.code);

        if (isSupported) {
            opt.innerText = lang.name;
        } else {
            opt.innerText = `${lang.name} (Remote Only)`;
            opt.disabled = true;
        }

        if (lang.code === settings.targetLanguage) {
            if (isSupported) {
                opt.selected = true;
            } else {
                currentSelectionValid = false;
            }
        }

        selectLang.appendChild(opt);
    });

    if (isLocalMode && !currentSelectionValid) {
        selectLang.value = 'en';
        await saveSettings({ targetLanguage: 'en', languageName: 'English' });
        if (spanStatus) spanStatus.innerText = "Reset to English (Local limit)";
    }
}

if (selectLang) {
    selectLang.addEventListener('change', async (e) => {
        const code = e.target.value;
        const name = LANGUAGES.find(l => l.code === code).name;
        await saveSettings({ targetLanguage: code, languageName: name });
    });
}

if (btnOptions) {
    btnOptions.addEventListener('click', () => chrome.runtime.openOptionsPage());
}

chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'TRANSCRIPT_UPDATE') {
        if (divTranscript) {
            divTranscript.innerText += msg.text + " ";
            divTranscript.scrollTop = divTranscript.scrollHeight;
        }
    } else if (msg.type === 'TRANSLATION_UPDATE') {
        if (divTranslation && msg.text) {
            // Ensure there is a space before adding new text
            divTranslation.innerText += " " + msg.text;
            divTranslation.scrollTop = divTranslation.scrollHeight;
        }
    } else if (msg.type === 'ERROR') {
        if (spanStatus) {
            spanStatus.innerText = "Error: " + msg.message;
            spanStatus.style.color = "red";
        }
    }
});

function setUIState(running) {
    isRunning = running;
    if (running) {
        if (btnToggle) {
            btnToggle.innerText = "Stop Capture";
            btnToggle.classList.add('stop');
        }
        if (spanStatus) {
            spanStatus.innerText = "Capturing...";
            spanStatus.style.color = "green";
        }
        if (divTranscript) divTranscript.innerText = "";
        if (divTranslation) divTranslation.innerText = "";
    } else {
        if (btnToggle) {
            btnToggle.innerText = "Start Capture";
            btnToggle.classList.remove('stop');
        }
        if (spanStatus) {
            spanStatus.innerText = "Stopped";
            spanStatus.style.color = "black";
        }
    }
}

init();