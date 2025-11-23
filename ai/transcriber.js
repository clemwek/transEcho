/**
 * In a real production app, this would stream audio to a WebSocket
 * or accumulate chunks for the Gemini API (Multimodal).
 * * For this implementation, we effectively define the interface.
 * To keep the extension lightweight (no heavy WASM), we will assume 
 * we are sending audio to Gemini Remote for transcription, 
 * or using a placeholder for local simulation.
 */

export class TranscriptionClient {
    constructor(apiKey, modelName) {
        this.apiKey = apiKey;
        this.modelName = (modelName || "gemini-1.5-flash").trim().replace(/^models\//, '');
    }

    async transcribeAudioChunk(base64Audio, mimeType) {
        if (!this.apiKey) return "[Missing API Key]";

        const safeMime = (mimeType || 'audio/webm').split(';')[0];

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;

        const payload = {
            contents: [{
                parts: [
                    { text: "Generate a transcript of the speech in this audio." },
                    {
                        inline_data: {
                            mime_type: safeMime,
                            data: base64Audio
                        }
                    }
                ]
            }]
        };

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (data.error) {
                console.error("Gemini API Error Details:", JSON.stringify(data.error, null, 2));
                return "";
            }

            return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } catch (e) {
            console.error("Transcription Request Failed:", e);
            return "";
        }
    }
}