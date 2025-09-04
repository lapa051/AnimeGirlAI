/**
 * Groq Speech-to-Text Application
 * 
 * A complete speech-to-text web application using Groq's Whisper API
 * Features: Audio recording, real-time transcription, error handling
 * 
 * @author Your Name
 * @version 1.0.0
 */

class SpeechToTextApp {
    constructor() {
        // Configuration
        this.config = {
            groqApiUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
            whisperModel: 'whisper-large-v3-turbo',
            audioMimeType: 'audio/webm;codecs=opus',
            recordingInterval: 1000, // milliseconds
            errorAutoHideDelay: 10000, // milliseconds
            audioSettings: {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: 44100
            }
        };

        // DOM element references
        this.elements = {};
        
        // Application state
        this.state = {
            isRecording: false,
            mediaRecorder: null,
            audioChunks: [],
            recordingStartTime: null,
            recordingTimer: null,
            currentStream: null
        };

        // Initialize application
        this.init();
    }

    /**
     * Initialize the application
     */
    init() {
        this.initializeElements();
        this.setupEventListeners();
        this.checkMicrophonePermission();
        this.loadSavedApiKey();
    }

    /**
     * Initialize DOM element references
     */
    initializeElements() {
        const elementIds = [
            'apiKey', 'toggleApiKey', 'recordButton', 'buttonText',
            'statusText', 'recordingTime', 'transcriptionContainer',
            'loadingIndicator', 'errorContainer', 'errorMessage',
            'clearButton', 'audioControls', 'audioPlayback'
        ];

        elementIds.forEach(id => {
            this.elements[id] = document.getElementById(id);
            if (!this.elements[id]) {
                console.error(`Element with id '${id}' not found`);
            }
        });
    }

    /**
     * Set up all event listeners
     */
    setupEventListeners() {
        // API key visibility toggle
        this.elements.toggleApiKey?.addEventListener('click', () => {
            this.toggleApiKeyVisibility();
        });

        // API key input handling
        this.elements.apiKey?.addEventListener('input', () => {
            this.handleApiKeyInput();
        });

        // Record button click
        this.elements.recordButton?.addEventListener('click', () => {
            this.handleRecordButtonClick();
        });

        // Clear transcription button
        this.elements.clearButton?.addEventListener('click', () => {
            this.clearTranscription();
        });

        // Handle page visibility changes
        document.addEventListener('visibilitychange', () => {
            this.handleVisibilityChange();
        });

        // Handle beforeunload to clean up resources
        window.addEventListener('beforeunload', () => {
            this.cleanup();
        });
    }

    /**
     * Toggle API key input visibility
     */
    toggleApiKeyVisibility() {
        if (!this.elements.apiKey || !this.elements.toggleApiKey) return;

        const isPassword = this.elements.apiKey.type === 'password';
        this.elements.apiKey.type = isPassword ? 'text' : 'password';
        this.elements.toggleApiKey.textContent = isPassword ? '🙈' : '👁️';
    }

    /**
     * Handle API key input changes
     */
    handleApiKeyInput() {
        this.saveApiKey();
        this.updateRecordButtonState();
    }

    /**
     * Handle record button clicks
     */
    async handleRecordButtonClick() {
        if (this.state.isRecording) {
            await this.stopRecording();
        } else {
            await this.startRecording();
        }
    }

    /**
     * Handle page visibility changes
     */
    handleVisibilityChange() {
        if (document.hidden && this.state.isRecording) {
            this.stopRecording();
        }
    }

    /**
     * Check microphone permissions
     */
    async checkMicrophonePermission() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(track => track.stop());
            this.updateRecordButtonState();
            this.updateStatus('Ready to record');
            return true;
        } catch (error) {
            console.error('Microphone permission error:', error);
            this.showError('Microphone access denied. Please allow microphone access to use this app.');
            this.updateStatus('Microphone access required');
            return false;
        }
    }

    /**
     * Update record button state based on API key presence
     */
    updateRecordButtonState() {
        if (!this.elements.recordButton || !this.elements.apiKey) return;

        const hasApiKey = this.elements.apiKey.value.trim().length > 0;
        this.elements.recordButton.disabled = !hasApiKey;
        
        if (!hasApiKey) {
            this.updateStatus('Enter your Groq API key to continue');
        }
    }

    /**
     * Start audio recording
     */
    async startRecording() {
        if (!this.validateApiKey()) return;

        try {
            // Get microphone access
            this.state.currentStream = await navigator.mediaDevices.getUserMedia({ 
                audio: this.config.audioSettings
            });

            // Create MediaRecorder instance
            this.state.mediaRecorder = new MediaRecorder(this.state.currentStream, {
                mimeType: this.config.audioMimeType
            });

            // Reset audio chunks
            this.state.audioChunks = [];

            // Set up MediaRecorder event handlers
            this.setupMediaRecorderEvents();

            // Start recording
            this.state.mediaRecorder.start(this.config.recordingInterval);
            this.state.isRecording = true;

            // Update UI
            this.updateRecordingUI();
            this.startRecordingTimer();
            this.hideError();

        } catch (error) {
            console.error('Error starting recording:', error);
            this.showError('Failed to start recording. Please check microphone permissions.');
            this.cleanup();
        }
    }

    /**
     * Set up MediaRecorder event handlers
     */
    setupMediaRecorderEvents() {
        if (!this.state.mediaRecorder) return;

        this.state.mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                this.state.audioChunks.push(event.data);
            }
        };

        this.state.mediaRecorder.onstop = () => {
            this.processRecording();
        };

        this.state.mediaRecorder.onerror = (event) => {
            console.error('MediaRecorder error:', event.error);
            this.showError('Recording error occurred. Please try again.');
            this.cleanup();
        };
    }

    /**
     * Stop audio recording
     */
    async stopRecording() {
        if (!this.state.mediaRecorder || !this.state.isRecording) return;

        try {
            this.state.mediaRecorder.stop();
            this.state.isRecording = false;
            
            this.stopRecordingTimer();
            this.updateIdleUI();
            this.cleanupStream();

        } catch (error) {
            console.error('Error stopping recording:', error);
            this.showError('Error stopping recording. Please try again.');
            this.cleanup();
        }
    }

    /**
     * Start recording timer
     */
    startRecordingTimer() {
        if (!this.elements.recordingTime) return;

        this.state.recordingStartTime = Date.now();
        this.elements.recordingTime.classList.remove('hidden');
        
        this.state.recordingTimer = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.state.recordingStartTime) / 1000);
            const minutes = Math.floor(elapsed / 60);
            const seconds = elapsed % 60;
            this.elements.recordingTime.textContent = 
                `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }, 1000);
    }

    /**
     * Stop recording timer
     */
    stopRecordingTimer() {
        if (this.state.recordingTimer) {
            clearInterval(this.state.recordingTimer);
            this.state.recordingTimer = null;
        }
        
        if (this.elements.recordingTime) {
            this.elements.recordingTime.classList.add('hidden');
        }
    }

    /**
     * Update UI for recording state
     */
    updateRecordingUI() {
        if (!this.elements.recordButton || !this.elements.buttonText) return;

        this.elements.recordButton.classList.add('recording', 'bg-red-500', 'hover:bg-red-600');
        this.elements.recordButton.classList.remove('bg-blue-500', 'hover:bg-blue-600');
        this.elements.buttonText.textContent = '⏹️ Stop Recording';
        this.updateStatus('Recording... Click to stop');
    }

    /**
     * Update UI for idle state
     */
    updateIdleUI() {
        if (!this.elements.recordButton || !this.elements.buttonText) return;

        this.elements.recordButton.classList.remove('recording', 'bg-red-500', 'hover:bg-red-600');
        this.elements.recordButton.classList.add('bg-blue-500', 'hover:bg-blue-600');
        this.elements.buttonText.textContent = '🎤 Start Recording';
        this.updateStatus('Processing audio...');
    }

    /**
     * Process recorded audio
     */
    async processRecording() {
        if (this.state.audioChunks.length === 0) {
            this.showError('No audio data recorded. Please try again.');
            this.updateStatus('Ready to record');
            return;
        }

        try {
            // Create audio blob
            const audioBlob = new Blob(this.state.audioChunks, { type: 'audio/webm' });
            
            // Show audio playback controls
            this.showAudioPlayback(audioBlob);
            
            // Show loading indicator
            this.showLoading();

            // Send to Groq API
            await this.transcribeAudio(audioBlob);

        } catch (error) {
            console.error('Error processing recording:', error);
            this.showError('Failed to process recording. Please try again.');
        } finally {
            this.hideLoading();
            this.updateStatus('Ready to record');
        }
    }

    /**
     * Show audio playback controls
     */
    showAudioPlayback(audioBlob) {
        if (!this.elements.audioPlayback || !this.elements.audioControls) return;

        const audioUrl = URL.createObjectURL(audioBlob);
        this.elements.audioPlayback.src = audioUrl;
        this.elements.audioControls.classList.remove('hidden');

        // Clean up URL when audio is loaded
        this.elements.audioPlayback.onloadstart = () => {
            // Keep the URL for playback
        };
    }

    /**
     * Transcribe audio using Groq API
     */
    async transcribeAudio(audioBlob) {
        const apiKey = this.elements.apiKey?.value.trim();
        
        if (!apiKey) {
            this.showError('Please enter your Groq API key.');
            return;
        }

        try {
            // Create FormData for the API request
            const formData = new FormData();
            formData.append('file', audioBlob, 'recording.webm');
            formData.append('model', this.config.whisperModel);
            formData.append('response_format', 'json');

            // Make API request to Groq
            const response = await fetch(this.config.groqApiUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                },
                body: formData
            });

            // Handle response
            await this.handleTranscriptionResponse(response);

        } catch (error) {
            console.error('Transcription error:', error);
            this.handleTranscriptionError(error);
        }
    }

    /**
     * Handle transcription API response
     */
    async handleTranscriptionResponse(response) {
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `API request failed: ${response.status} ${response.statusText}`);
        }

        const result = await response.json();
        
        if (result.text) {
            this.displayTranscription(result.text);
        } else {
            throw new Error('No transcription text received from API.');
        }
    }

    /**
     * Handle transcription errors
     */
    handleTranscriptionError(error) {
        if (error.message.includes('401')) {
            this.showError('Invalid API key. Please check your Groq API key.');
        } else if (error.message.includes('429')) {
            this.showError('Rate limit exceeded. Please wait a moment and try again.');
        } else if (error.message.includes('413')) {
            this.showError('Audio file too large. Please record a shorter audio.');
        } else if (error.message.includes('400')) {
            this.showError('Invalid audio format. Please try recording again.');
        } else {
            this.showError(`Transcription failed: ${error.message}`);
        }
    }

    /**
     * Display transcription results
     */
    displayTranscription(text) {
        if (!this.elements.transcriptionContainer || !this.elements.clearButton) return;

        // Update transcription container
        this.elements.transcriptionContainer.innerHTML = `
            <p class="text-gray-800 text-left whitespace-pre-wrap leading-relaxed">${this.escapeHtml(text)}</p>
        `;
        this.elements.transcriptionContainer.classList.remove('text-center');
        
        // Show clear button
        this.elements.clearButton.classList.remove('hidden');
        
        // Hide error if any
        this.hideError();
        
        this.updateStatus('Transcription complete');
    }

    /**
     * Clear transcription results
     */
    clearTranscription() {
        if (!this.elements.transcriptionContainer || !this.elements.clearButton || !this.elements.audioControls) return;

        this.elements.transcriptionContainer.innerHTML = '<p>Your transcribed text will appear here...</p>';
        this.elements.transcriptionContainer.classList.add('text-center');
        this.elements.clearButton.classList.add('hidden');
        this.elements.audioControls.classList.add('hidden');

        // Clean up audio URL
        if (this.elements.audioPlayback?.src) {
            URL.revokeObjectURL(this.elements.audioPlayback.src);
            this.elements.audioPlayback.src = '';
        }
    }

    /**
     * Validate API key
     */
    validateApiKey() {
        const apiKey = this.elements.apiKey?.value.trim();
        if (!apiKey) {
            this.showError('Please enter your Groq API key before recording.');
            return false;
        }
        return true;
    }

    /**
     * Save API key to localStorage
     */
    saveApiKey() {
        try {
            const apiKey = this.elements.apiKey?.value.trim();
            if (apiKey && typeof(Storage) !== "undefined") {
                localStorage.setItem('groqApiKey', apiKey);
            }
        } catch (error) {
            console.warn('Could not save API key to localStorage:', error);
        }
    }

    /**
     * Load saved API key from localStorage
     */
    loadSavedApiKey() {
        try {
            if (typeof(Storage) !== "undefined") {
                const savedKey = localStorage.getItem('groqApiKey');
                if (savedKey && this.elements.apiKey) {
                    this.elements.apiKey.value = savedKey;
                    this.updateRecordButtonState();
                }
            }
        } catch (error) {
            console.warn('Could not load API key from localStorage:', error);
        }
    }

    /**
     * Update status message
     */
    updateStatus(message) {
        if (this.elements.statusText) {
            this.elements.statusText.textContent = message;
        }
    }

    /**
     * Show loading indicator
     */
    showLoading() {
        if (this.elements.loadingIndicator) {
            this.elements.loadingIndicator.classList.remove('hidden');
        }
    }

    /**
     * Hide loading indicator
     */
    hideLoading() {
        if (this.elements.loadingIndicator) {
            this.elements.loadingIndicator.classList.add('hidden');
        }
    }

    /**
     * Show error message
     */
    showError(message) {
        if (!this.elements.errorMessage || !this.elements.errorContainer) return;

        this.elements.errorMessage.textContent = message;
        this.elements.errorContainer.classList.remove('hidden');
        
        // Auto-hide error after specified delay
        setTimeout(() => {
            this.hideError();
        }, this.config.errorAutoHideDelay);
    }

    /**
     * Hide error message
     */
    hideError() {
        if (this.elements.errorContainer) {
            this.elements.errorContainer.classList.add('hidden');
        }
    }

    /**
     * Escape HTML to prevent XSS
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Clean up media stream
     */
    cleanupStream() {
        if (this.state.currentStream) {
            this.state.currentStream.getTracks().forEach(track => {
                track.stop();
            });
            this.state.currentStream = null;
        }
    }

    /**
     * Clean up all resources
     */
    cleanup() {
        // Stop recording if active
        if (this.state.isRecording) {
            this.stopRecording();
        }

        // Clean up timers
        this.stopRecordingTimer();

        // Clean up media stream
        this.cleanupStream();

        // Reset state
        this.state.mediaRecorder = null;
        this.state.audioChunks = [];
        this.state.isRecording = false;
    }

    /**
     * Get application version
     */
    getVersion() {
        return '1.0.0';
    }

    /**
     * Get application info
     */
    getInfo() {
        return {
            name: 'Groq Speech-to-Text App',
            version: this.getVersion(),
            author: 'Your Name',
            description: 'A complete speech-to-text application using Groq Whisper API'
        };
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // Create global instance for debugging purposes
    window.speechToTextApp = new SpeechToTextApp();
    
    console.log('Speech-to-Text App initialized successfully!');
    console.log('App Info:', window.speechToTextApp.getInfo());
});
