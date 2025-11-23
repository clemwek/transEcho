# Gemini Live Translator Extension

A Chrome Extension (Manifest V3) that captures audio from the active tab, transcribes it, and translates it using Google Gemini.

## Features
1.  **Tab Audio Capture:** Records audio directly from YouTube, Vimeo, or any active tab.
2.  **Dual AI Modes:**
    * **Local:** Uses Chrome Built-in AI (Gemini Nano) for translation (Privacy focused, offline capable).
    * **Remote:** Uses Gemini Developer API (Access to bigger models like Gemini 1.5 Pro).
3.  **Future Proof:** Simply change the `modelName` in options to use future Gemini versions (e.g., 2.0).

## Setup

### 1. Install Unpacked
1.  Download/Clone this folder.
2.  Open Chrome and go to `chrome://extensions`.
3.  Enable **Developer Mode** (top right).
4.  Click **Load unpacked** and select this folder.

### 2. Configure Remote Mode (Recommended)
1.  Get a free API key from [Google AI Studio](https://aistudio.google.com/).
2.  Right-click the extension icon -> **Options**.
3.  Paste your API Key.
4.  Set model to `gemini-1.5-flash` (fastest) or `gemini-1.5-pro`.

### 3. Configure Local Mode (Experimental)
1.  You must be on a recent version of Chrome (Canary/Dev recommended).
2.  Enable flags in `chrome://flags`:
    * `Enables optimization guide on device` -> Enabled
    * `Prompt API for Gemini Nano` -> Enabled
3.  Wait for the component to download in `chrome://components`.

## Usage
1.  Open a video in a tab (e.g., a YouTube video in French).
2.  Click the Extension icon.
3.  Select "English" as Target Language.
4.  Click **Start Capture**.
5.  Watch the transcription and translation appear in real-time chunks.

## Architecture Notes
-   **Audio:** Captured via `chrome.tabCapture` in an `offscreen` document.
-   **Transcription:** Audio chunks are sent to Gemini 1.5 Flash (Remote) for speech-to-text.
-   **Translation:** Text is processed by `ai/translator.js` which routes to either Nano or Cloud API.