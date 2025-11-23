/**
 * ai/translator.js
 * Handles Local (Nano) and Remote (API) translation strategies.
 */

export class GeminiLocalTranslator {
    async translate(text, targetLangName) {
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                type: 'TRANSLATE_WITH_LOCAL_AI',
                target: 'offscreen',
                text: text,
                targetLang: targetLangName
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.warn("Translation skipped: Offscreen closed.");
                    resolve("");
                    return;
                }

                if (response && response.success) {
                    resolve(response.data || "");
                } else {
                    console.error("Local Translation Error:", response?.error);
                    resolve("");
                }
            });
        });
    }
}

export class GeminiRemoteTranslator {
    constructor(apiKey, modelName) {
        this.apiKey = apiKey;
        this.modelName = modelName;
        this.baseUrl = "https://generativelanguage.googleapis.com/v1beta/models";
    }

    async translate(text, targetLangName) {
        if (!this.apiKey) return "[Missing API Key]";

        const url = `${this.baseUrl}/${this.modelName}:generateContent?key=${this.apiKey}`;

        const payload = {
            contents: [{
                parts: [{
                    text: `You are a translator. Translate the following text into ${targetLangName}. Output ONLY the translation. If the text is cut off, translate what you have. Text: "${text}"`
                }]
            }],
            safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
            ]
        };

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                console.error("Remote Translation API Error:", data);
                return "";
            }

            const candidate = data.candidates?.[0];
            if (!candidate) {
                console.warn("No translation candidates returned.");
                return "";
            }

            if (candidate.finishReason !== "STOP") {
                console.warn(`Translation stopped due to: ${candidate.finishReason}`);
            }

            const translated = candidate.content?.parts?.[0]?.text;
            return translated || "";

        } catch (e) {
            console.error("Remote Translation FAILED:", e);

            if (e.message && e.message.includes("429")) {
                console.warn("⚠️ RATE LIMIT HIT: You are sending requests too fast for the Free Tier.");
            }

            return "";
        }
    }
}

export async function getTranslator(settings) {
    if (settings.translationMode === "local") {
        return new GeminiLocalTranslator();
    } else {
        const model = settings.remoteModel || "gemini-1.5-flash";
        return new GeminiRemoteTranslator(settings.apiKey, model);
    }
}
