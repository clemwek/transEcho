import { getSettings, saveSettings } from './utils/settings.js';

const elMode = document.getElementById('mode');
const elKey = document.getElementById('apiKey');
const elModel = document.getElementById('modelName');
const elFetchBtn = document.getElementById('fetchModels');
const elSpinner = document.getElementById('spinner');
const elFetchError = document.getElementById('fetchError');
const elMsg = document.getElementById('msg');
const elSave = document.getElementById('save');

async function load() {
    const s = await getSettings();
    elMode.value = s.translationMode;
    elKey.value = s.apiKey;
    setOrAddModel(s.remoteModel);
}

function setOrAddModel(modelValue) {
    if (!modelValue) return;
    const cleanValue = modelValue.replace(/^models\//, '');

    let exists = false;
    for (let i = 0; i < elModel.options.length; i++) {
        if (elModel.options[i].value === cleanValue) {
            elModel.selectedIndex = i;
            exists = true;
            break;
        }
    }

    if (!exists) {
        const opt = document.createElement('option');
        opt.value = cleanValue;
        opt.innerText = `${cleanValue} (Saved)`;
        elModel.appendChild(opt);
        elModel.value = cleanValue;
    }
}

elFetchBtn.addEventListener('click', async () => {
    const apiKey = elKey.value.trim();
    if (!apiKey) {
        showError("Please enter an API Key first.");
        return;
    }

    elFetchBtn.disabled = true;
    elSpinner.style.display = 'inline-block';
    elFetchError.style.display = 'none';

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();

        if (data.error) throw new Error(data.error.message);
        if (!data.models) throw new Error("No models found.");

        const validModels = data.models
            .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes("generateContent"))
            .map(m => m.name.replace("models/", ""))
            .sort();

        elModel.innerHTML = "";
        validModels.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m;
            opt.innerText = m;
            elModel.appendChild(opt);
        });

        if (validModels.includes("gemini-1.5-flash")) {
            elModel.value = "gemini-1.5-flash";
        } else if (validModels.includes("gemini-1.5-flash-8b")) {
            elModel.value = "gemini-1.5-flash-8b";
        }

        showError("");
    } catch (err) {
        console.error(err);
        showError("Error: " + err.message);
    } finally {
        elFetchBtn.disabled = false;
        elSpinner.style.display = 'none';
    }
});

elSave.addEventListener('click', async () => {
    await saveSettings({
        translationMode: elMode.value,
        apiKey: elKey.value.trim(),
        remoteModel: elModel.value
    });

    elMsg.style.display = 'block';
    setTimeout(() => elMsg.style.display = 'none', 2000);
});

function showError(msg) {
    elFetchError.innerText = msg;
    elFetchError.style.display = msg ? 'block' : 'none';
}

load();