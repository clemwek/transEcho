let currentRecorder = null;
let currentStream = null;
let recordingTimer = null;
let audioContext = null;

const CHUNK_DURATION = 15000;

console.log("[Offscreen] Service loaded.");

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.target !== 'offscreen') return;

    if (msg.type === 'INIT_RECORDING') {
        stopEverything();

        startRecordingLoop(msg.data.streamId)
            .then(() => sendResponse({ status: "started" }))
            .catch(err => {
                console.error("Start failed:", err);
                sendResponse({ status: "error", message: err.message });
            });

        return true; // Async response
    }
    else if (msg.type === 'STOP_RECORDING') {
        stopEverything();
        sendResponse({ status: "stopped" });
    }
    else if (msg.type === 'TRANSLATE_WITH_LOCAL_AI') {
        handleLocalTranslation(msg.text, msg.targetLang)
            .then(res => sendResponse({ success: true, data: res }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }
});

function stopEverything() {
    console.log("[Offscreen] Stopping all active capture...");

    if (recordingTimer) clearTimeout(recordingTimer);
    recordingTimer = null;

    if (currentRecorder && currentRecorder.state !== 'inactive') {
        currentRecorder.stop();
    }
    currentRecorder = null;

    if (currentStream) {
        currentStream.getTracks().forEach(t => t.stop());
    }
    currentStream = null;
    if (audioContext) {
        audioContext.close();
    }
    audioContext = null;
}

async function startRecordingLoop(streamId) {
    console.log(`[Offscreen] Starting new capture for stream: ${streamId}`);

    const media = await navigator.mediaDevices.getUserMedia({
        audio: {
            mandatory: {
                chromeMediaSource: 'tab',
                chromeMediaSourceId: streamId
            }
        },
        video: false
    });

    currentStream = media;

    audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(media);
    source.connect(audioContext.destination);
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

    const runSegment = () => {
        if (!currentStream || !currentStream.active) return;

        const recorder = new MediaRecorder(currentStream, { mimeType });
        currentRecorder = recorder;

        const chunks = [];
        recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

        recorder.onstop = () => {
            if (chunks.length === 0) return;

            const blob = new Blob(chunks, { type: mimeType });
            const reader = new FileReader();
            reader.readAsDataURL(blob);
            reader.onloadend = () => {
                const base64Data = reader.result.split(',')[1];

                chrome.runtime.sendMessage({
                    type: 'AUDIO_CHUNK',
                    data: base64Data,
                    mimeType: mimeType
                });
            };
        };

        recorder.start();

        recordingTimer = setTimeout(() => {
            if (recorder.state === 'recording') recorder.stop();
            if (currentStream && currentStream.active) {
                runSegment();
            }
        }, CHUNK_DURATION);
    };

    runSegment();
}

async function handleLocalTranslation(text, targetLang) {
    const ModelClass = self.LanguageModel || (self.ai && self.ai.languageModel);
    if (!ModelClass) throw new Error("Local AI not supported.");

    const validLangs = ['en', 'es', 'ja'];
    const safeTarget = validLangs.includes(targetLang) ? targetLang : 'en';

    // STRICT PROMPT ENGINEERING
    // 1. Role: Subtitle Generator (Implies brevity and single output)
    // 2. Style: Colloquial/Natural (Matches your Option 3 preference)
    // 3. Constraints: forceful "Negative Constraints" to stop options.
    const strictSystemPrompt = `
      You are a real-time subtitle generator. 
      Task: Translate the input text into ${targetLang}.
      Style: Natural, colloquial, and emotive. Emphasize annoyance or attitude if present in the source.
      Rules:
      1. Output ONLY the final translated text.
      2. Do NOT provide "Option 1", "Option 2", etc.
      3. Do NOT include preamble like "Here is the translation".
      4. Do NOT use markdown bolding or lists.
    `;

    try {
        const session = await ModelClass.create({
            expectedOutputs: [{ type: "text", languages: [safeTarget] }],
            initialPrompts: [
                { role: "system", content: strictSystemPrompt }
            ]
        });

        let result = await session.prompt(text);
        session.destroy();
        // We use Regex to clean common conversational fluff just in case.

        // Remove "Option 1:" headers if they appear
        if (result.includes("Option 1")) {
            // Try to grab the first chunk of text that looks like the translation
            // This is a rough heuristic, but usually Option 1 is the first block.
            // However, since you prefer Option 3 (Colloquial), if the model ignores the prompt
            // and gives options, we try to take the longest one (usually the most descriptive) 
            // or just clean the raw output. 

            // For now, let's just strip the "Option X" labels to clean it up slightly,
            // but the prompt above should prevent this 99% of the time.
            result = result.replace(/\*\*Option \d.*?\*\*/g, "").trim();
        }

        // Remove "Here is..." prefixes
        result = result.replace(/Here is the translation.*?:/i, "").trim();

        return result;

    } catch (err) {
        console.error("Local AI Error:", err);
        return "";
    }
}