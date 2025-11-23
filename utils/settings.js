export const DEFAULTS = {
    apiKey: "",
    translationMode: "remote",
    remoteModel: "gemini-2.5-flash-lite",
    targetLanguage: "es",
    languageName: "Spanish"
};

export const LOCAL_SUPPORTED_LANGS = ['en', 'es', 'ja'];

export const LANGUAGES = [
    { code: "en", name: "English" },
    { code: "es", name: "Spanish" },
    { code: "fr", name: "French" },
    { code: "de", name: "German" },
    { code: "sw", name: "Swahili" },
    { code: "ja", name: "Japanese" }
];

export async function getSettings() {
    return new Promise((resolve) => {
        chrome.storage.sync.get(DEFAULTS, (items) => resolve(items));
    });
}

export async function saveSettings(settings) {
    return new Promise((resolve) => {
        chrome.storage.sync.set(settings, resolve);
    });
}
