// main.js - Core logic for Mobile STT using Groq API (Whisper model)

// DOM elements
const apiKeyInput = document.getElementById('apiKey');
const startBtn = document.getElementById('startRecord');
const stopBtn = document.getElementById('stopRecord');
const statusP = document.getElementById('status');
const transcriptArea = document.getElementById('transcript');

// Variables
let mediaRecorder;
let audioChunks = [];
let audioStream;

// Browser compatibility checks on load
window.addEventListener('load', () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        statusP.textContent = 'Error: This browser does not support microphone access. Try Chrome on Android or Safari on iOS 14.5+.';
        startBtn.disabled = true;
        return;
    }
    if (typeof MediaRecorder === 'undefined') {
        statusP.textContent = 'Error: MediaRecorder API not supported in this browser.';
        startBtn.disabled = true;
        return;
    }
});

// Start recording
startBtn.addEventListener('click', async () => {
    try {
        // Clear previous data
        audioChunks = [];
        transcriptArea.value = '';
        statusP.textContent = 'Requesting microphone access...';

        // Get microphone stream (audio only, optimized for mobile)
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Create MediaRecorder with webm/opus (supported by Groq)
        mediaRecorder = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
        
        // Collect audio data
        mediaRecorder.addEventListener('dataavailable', (event) => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        });
        
        // Handle stop and process
        mediaRecorder.addEventListener('stop', processAudio);
        
        // Start recording
        mediaRecorder.start();
        startBtn.disabled = true;
        stopBtn.disabled = false;
        statusP.textContent = 'Recording... (Speak clearly)';
    } catch (err) {
        handleError('Microphone access denied or unavailable: ' + err.message);
    }
});

// Stop recording
stopBtn.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        // Stop tracks to release mic
        if (audioStream) {
            audioStream.getTracks().forEach(track => track.stop());
        }
        stopBtn.disabled = true;
        statusP.textContent = 'Processing audio...';
    } else {
        handleError('No active recording to stop.');
    }
});

// Process and send audio to Groq API
async function processAudio() {
    try {
        const apiKey = apiKeyInput.value.trim();
        if (!apiKey) {
            throw new Error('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');
        }

        if (audioChunks.length === 0) {
            throw new Error('No audio recorded. Try again.');
        }

        // Create blob (webm format, supported by Groq)
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });

        // Check size (Groq limit: 25MB)
        if (audioBlob.size > 25 * 1024 * 1024) {
            throw new Error('Audio file too large (max 25MB). Record shorter audio.');
        }

        // Prepare form data
        const formData = new FormData();
        formData.append('file', audioBlob, 'recording.webm');
        formData.append('model', 'whisper-large-v3');
        formData.append('response_format', 'text'); // Simple text output

        // Send to Groq API
        const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`
            },
            body: formData
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API error: ${response.status} - ${errorText || 'Unknown error. Check API key, quotas, or network.'}`);
        }

        const transcribedText = await response.text();
        transcriptArea.value = transcribedText.trim() || 'No transcription available (silent audio?).';
        statusP.textContent = 'Transcription complete!';
    } catch (err) {
        handleError(err.message);
    } finally {
        // Reset for next use
        audioChunks = [];
        startBtn.disabled = false;
        audioStream = null;
    }
}

// Unified error handler
function handleError(message) {
    statusP.textContent = 'Error: ' + message;
    console.error(message); // For debugging
    // Reset buttons if needed
    startBtn.disabled = false;
    stopBtn.disabled = true;
          }
