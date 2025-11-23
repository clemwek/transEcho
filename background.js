import { getSettings } from './utils/settings.js';
import { TranscriptionClient } from './ai/transcriber.js';
import { getTranslator } from './ai/translator.js';

let isCapturing = false;
let currentStreamId = null;
let popupWindowId = null;

chrome.action.onClicked.addListener(async (tab) => {
    if (popupWindowId) {
        try {
            await chrome.windows.update(popupWindowId, { focused: true });
            return;
        } catch (e) {
            popupWindowId = null;
        }
    }

    const win = await chrome.windows.create({
        url: 'popup.html',
        type: 'popup',
        width: 350,
        height: 600
    });

    popupWindowId = win.id;
});

chrome.windows.onRemoved.addListener((id) => {
    if (id === popupWindowId) popupWindowId = null;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'START_CAPTURE') {
        startCapture(message.tabId).then(sendResponse).catch(err => sendResponse({ error: err.message }));
        return true;
    } else if (message.type === 'STOP_CAPTURE') {
        stopCapture().then(sendResponse);
        return true;
    } else if (message.type === 'AUDIO_CHUNK') {
        processAudioChunk(message.data);
    }
});

async function startCapture(tabId) {
    if (isCapturing) return;
    isCapturing = true;

    try {
        if (await chrome.offscreen.hasDocument()) {
            console.log("[Background] Killing zombie offscreen document...");
            await chrome.offscreen.closeDocument();
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
        currentStreamId = streamId;

        await setupOffscreenDocument('offscreen.html');

        setTimeout(() => {
            chrome.runtime.sendMessage({
                type: 'INIT_RECORDING',
                target: 'offscreen',
                data: { streamId }
            });
        }, 1000);

        chrome.action.setBadgeText({ text: "REC" });
        chrome.action.setBadgeBackgroundColor({ color: "#FF0000" });

    } catch (err) {
        console.error("Capture failed:", err);
        isCapturing = false;
        chrome.runtime.sendMessage({ type: 'ERROR', message: err.message });
    }
}

async function stopCapture() {
    if (!isCapturing) return;
    isCapturing = false;
    chrome.action.setBadgeText({ text: "" });

    chrome.runtime.sendMessage({ type: 'STOP_RECORDING', target: 'offscreen' });

    await chrome.offscreen.closeDocument().catch(() => { });
}

async function setupOffscreenDocument(path) {
    const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT']
    });

    if (existingContexts.length > 0) {
        return;
    }

    try {
        await chrome.offscreen.createDocument({
            url: path,
            reasons: ['USER_MEDIA'],
            justification: 'Recording tab audio for translation'
        });
    } catch (error) {
        if (error.message.startsWith('Only a single offscreen document')) {
            console.log("Offscreen document already active.");
            return;
        }
        throw error;
    }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'START_CAPTURE') {
        startCapture(message.tabId).then(sendResponse);
        return true;
    } else if (message.type === 'STOP_CAPTURE') {
        stopCapture().then(sendResponse);
        return true;
    } else if (message.type === 'AUDIO_CHUNK') {
        processAudioChunk(message.data, message.mimeType);
    }
});

async function processAudioChunk(base64Audio, mimeType) {
    if (!isCapturing) return;

    const settings = await getSettings();
    const safeMime = mimeType || 'audio/webm';

    console.log(`[1/5] Processing Audio Chunk (${safeMime})`);

    if (!settings.apiKey) {
        console.warn("No API Key");
        return;
    }

    try {
        const transcriber = new TranscriptionClient(settings.apiKey, settings.remoteModel);
        const originalText = await transcriber.transcribeAudioChunk(base64Audio, safeMime);

        console.log(`[2/5] Transcription Result: "${originalText}"`);

        if (!originalText || originalText.trim() === "") {
            console.warn("❌ Transcription was empty. Stopping here.");
            return;
        }

        chrome.runtime.sendMessage({ type: 'TRANSCRIPT_UPDATE', text: originalText });

        if (!isCapturing) return;

        console.log(`[3/5] Starting Translation to ${settings.languageName}...`);

        const translator = await getTranslator(settings);
        let translatedText = await translator.translate(originalText, settings.languageName);
        console.log(`[4/5] Raw Translation Output: '${translatedText}'`);

        if (!translatedText) translatedText = "";

        if (translatedText.trim().length > 0) {
            console.log(`[5/5] ✅ Translation Success: "${translatedText}"`);
            chrome.runtime.sendMessage({ type: 'TRANSLATION_UPDATE', text: translatedText });
        } else {
            console.warn("⚠️ Translation was empty string. (Check ai/translator.js logs for API errors)");
        }

    } catch (error) {
        console.error("CRITICAL ERROR in processAudioChunk:", error);
        chrome.runtime.sendMessage({ type: 'ERROR', message: error.message });
    }
}