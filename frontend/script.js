// ===== IMAGE CONVERTER FRONTEND JAVASCRIPT WITH IMPROVEMENTS =====
class ImageConverter {
    constructor() {
        // Configuration
        this.config = {
            apiBaseUrl: 'http://localhost:5000',
            maxFileSize: 16 * 1024 * 1024, // 16MB
            allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/bmp', 'image/tiff', 'image/webp'],
            progressUpdateInterval: 100,
            messageTimeout: 4000
        };

        // State management
        this.state = {
            currentFile: null,
            isProcessing: false,
            conversionResult: null,
            progressInterval: null
        };

        // Initialize the application
        this.init();
    }

    // Initialize all components and event listeners
    init() {
        console.log('🚀 Initializing ImageCraft...');
        
        try {
            this.setupDropzone();
            this.setupEventListeners();
            this.setupRangeInputs();
            this.setupKeyboardShortcuts();
            this.checkApiHealth();
            this.hideLoadingOverlay();
            
            console.log('✅ ImageCraft initialized successfully');
        } catch (error) {
            console.error('❌ Initialization error:', error);
            this.showError('Failed to initialize application');
        }
    }

    // Setup Dropzone for file uploads
    setupDropzone() {
        // Disable Dropzone auto-discover
        Dropzone.autoDiscover = false;

        // Configure Dropzone
        this.dropzone = new Dropzone('#dropzone', {
            url: '#', // We'll handle upload manually
            maxFiles: 1,
            maxFilesize: this.config.maxFileSize / (1024 * 1024), // Convert to MB
            acceptedFiles: this.config.allowedTypes.join(','),
            clickable: true,
            previewTemplate: this.getDropzoneTemplate(),
            autoProcessQueue: false,
            addRemoveLinks: true,
            dictDefaultMessage: '',
            dictFileTooBig: 'File is too large. Maximum size is 16MB',
            dictInvalidFileType: 'Invalid file type. Please upload an image file',
            dictRemoveFile: 'Remove'
        });

        // Dropzone event listeners
        this.dropzone.on('addedfile', (file) => this.handleFileAdded(file));
        this.dropzone.on('removedfile', (file) => this.handleFileRemoved(file));
        this.dropzone.on('error', (file, errorMessage) => this.handleDropzoneError(file, errorMessage));
        this.dropzone.on('dragenter', () => this.handleDragEnter());
        this.dropzone.on('dragleave', () => this.handleDragLeave());
        this.dropzone.on('drop', () => this.handleDragLeave());
    }

    // Setup event listeners for UI interactions
    setupEventListeners() {
        // Format change handler
        document.getElementById('output-format').addEventListener('change', (e) => {
            this.handleFormatChange(e.target.value);
        });

        // Convert button
        document.getElementById('convert-btn').addEventListener('click', () => {
            this.convertImage();
        });

        // Reset options button
        document.getElementById('reset-options').addEventListener('click', () => {
            this.resetOptions();
        });

        // Download button
        document.getElementById('download-btn').addEventListener('click', () => {
            this.downloadResult();
        });

        // Convert another image button
        document.getElementById('convert-another').addEventListener('click', () => {
            this.resetConverter();
        });

        // Prevent default browser drag and drop behavior
        window.addEventListener('dragover', (e) => e.preventDefault());
        window.addEventListener('drop', (e) => e.preventDefault());
    }

    // Setup keyboard shortcuts
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Ctrl/Cmd + Enter to convert
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                if (this.state.currentFile && !this.state.isProcessing) {
                    this.convertImage();
                }
            }

            // Escape to close messages
            if (e.key === 'Escape') {
                this.hideError();
                this.hideSuccess();
            }

            // R to reset options
            if (e.key === 'r' && e.ctrlKey) {
                e.preventDefault();
                this.resetOptions();
            }
        });
    }

    // Setup range inputs with real-time value updates
    setupRangeInputs() {
        const rangeInputs = [
            { id: 'quality', valueId: 'quality-value', suffix: '' },
            { id: 'brightness', valueId: 'brightness-value', suffix: 'x', decimals: 1 },
            { id: 'contrast', valueId: 'contrast-value', suffix: 'x', decimals: 1 },
            { id: 'blur', valueId: 'blur-value', suffix: 'px', decimals: 1 }
        ];

        rangeInputs.forEach(({ id, valueId, suffix = '', decimals = 0 }) => {
            const input = document.getElementById(id);
            const valueDisplay = document.getElementById(valueId);
            
            if (input && valueDisplay) {
                // Set initial value
                const value = parseFloat(input.value);
                valueDisplay.textContent = decimals > 0 ? value.toFixed(decimals) : value;
                
                // Update value on input with debounce
                input.addEventListener('input', (e) => {
                    const value = parseFloat(e.target.value);
                    const formatted = decimals > 0 ? value.toFixed(decimals) : value;
                    valueDisplay.textContent = formatted;
                });
            }
        });
    }

    // Handle file added to dropzone
    handleFileAdded(file) {
        console.log('📁 File added:', file.name, `(${this.formatFileSize(file.size)})`);
        
        // Validate file
        if (!this.validateFile(file)) {
            this.dropzone.removeFile(file);
            return;
        }

        // Store current file
        this.state.currentFile = file;

        // Show file preview
        this.showFilePreview(file);

        // Show options section
        this.showSection('options-section');

        // Hide previous errors
        this.hideError();
        this.showSuccess(`Image loaded: ${file.name}`);
    }

    // Show file preview
    showFilePreview(file) {
        const previewContainer = document.getElementById('file-preview');
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const fileInfo = `
                <img src="${e.target.result}" alt="Preview" class="preview-image-thumb">
                <div class="preview-details">
                    <div class="preview-filename">📄 ${file.name}</div>
                    <div class="preview-info">
                        Size: <strong>${this.formatFileSize(file.size)}</strong> | 
                        Type: <strong>${file.type.split('/')[1].toUpperCase()}</strong>
                    </div>
                </div>
            `;
            previewContainer.innerHTML = fileInfo;
            previewContainer.style.display = 'flex';
        };
        reader.readAsDataURL(file);
    }

    // Handle file removed from dropzone
    handleFileRemoved(file) {
        console.log('🗑️ File removed:', file.name);
        
        this.state.currentFile = null;
        document.getElementById('file-preview').style.display = 'none';
        this.hideSection('options-section');
        this.hideSection('results-section');
        this.hideSection('progress-section');
    }

    // Handle dropzone errors
    handleDropzoneError(file, errorMessage) {
        console.error('❌ Dropzone error:', errorMessage);
        
        let userMessage = 'An error occurred';
        
        if (typeof errorMessage === 'string') {
            userMessage = errorMessage;
        } else if (file && file.size > this.config.maxFileSize) {
            userMessage = `File too large. Maximum size is 16MB (Your file: ${this.formatFileSize(file.size)})`;
        } else {
            userMessage = 'Invalid file type or size';
        }
        
        this.showError(userMessage);
    }

    // Handle drag enter
    handleDragEnter() {
        document.getElementById('dropzone').classList.add('dragover');
    }

    // Handle drag leave
    handleDragLeave() {
        document.getElementById('dropzone').classList.remove('dragover');
    }

    // Validate uploaded file
    validateFile(file) {
        // Check file size
        if (file.size > this.config.maxFileSize) {
            this.showError(`❌ File too large (${this.formatFileSize(file.size)}). Maximum is 16MB`);
            return false;
        }

        // Check file type
        if (!this.config.allowedTypes.includes(file.type)) {
            this.showError('❌ Invalid file type. Please upload an image file (PNG, JPG, JPEG, GIF, BMP, TIFF, WebP)');
            return false;
        }

        return true;
    }

    // Handle format change
    handleFormatChange(format) {
        const qualityGroup = document.getElementById('quality').closest('.option-group');
        
        // Show/hide quality option based on format
        if (['jpeg', 'webp'].includes(format.toLowerCase())) {
            qualityGroup.style.display = 'flex';
        } else {
            qualityGroup.style.display = 'none';
        }
    }

    // Convert image
    async convertImage() {
        if (!this.state.currentFile) {
            this.showError('❌ Please select an image file first');
            return;
        }

        if (this.state.isProcessing) {
            this.showWarning('⏳ Conversion already in progress...');
            return;
        }

        try {
            this.state.isProcessing = true;
            this.showLoadingOverlay();
            this.showSection('progress-section');
            this.hideSection('results-section');

            // Disable convert button
            const convertBtn = document.getElementById('convert-btn');
            convertBtn.disabled = true;
            convertBtn.textContent = '⏳ Processing...';

            // Get conversion options
            const options = this.getConversionOptions();
            
            // Validate options
            this.validateConversionOptions(options);

            // Create form data
            const formData = new FormData();
            formData.append('file', this.state.currentFile);
            
            // Append options to form data
            Object.entries(options).forEach(([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    formData.append(key, value);
                }
            });

            // Start progress simulation
            this.startProgressSimulation();

            // Make API call with timeout
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout

            const response = await fetch(`${this.config.apiBaseUrl}/api/convert`, {
                method: 'POST',
                body: formData,
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            // Stop progress simulation
            this.stopProgressSimulation();

            if (!response.ok) {
                throw await this.handleApiError(response);
            }

            const result = await response.json();
            
            if (!result || !result.file_id) {
                throw new Error('Invalid response from server');
            }

            this.state.conversionResult = result;

            // Show success
            this.showSuccess('✅ Image converted successfully!');
            this.showResults(result);

        } catch (error) {
            this.stopProgressSimulation();
            console.error('❌ Conversion error:', error);
            
            if (error.name === 'AbortError') {
                this.showError('❌ Conversion timed out. Please try again with a smaller file.');
            } else {
                this.showError(`❌ ${error.message || 'Conversion failed. Please check your image and try again.'}`);
            }
        } finally {
            this.state.isProcessing = false;
            this.hideLoadingOverlay();
            this.hideSection('progress-section');
            
            // Re-enable convert button
            const convertBtn = document.getElementById('convert-btn');
            convertBtn.disabled = false;
            convertBtn.textContent = '✨ Convert Image';
        }
    }

    // Handle API errors
    async handleApiError(response) {
        try {
            const errorData = await response.json();
            return new Error(errorData.error || `Server error: ${response.status}`);
        } catch {
            return new Error(`Server error: ${response.status} ${response.statusText}`);
        }
    }

    // Validate conversion options
    validateConversionOptions(options) {
        // Validate dimensions
        if ((options.width || options.height) && (!options.width || !options.height)) {
            // Optional: Show warning if only one dimension is provided
            // this.showWarning('⚠️ Both width and height are recommended for best results');
        }

        // Validate quality
        const quality = parseInt(options.quality);
        if (quality < 1 || quality > 100) {
            throw new Error('Quality must be between 1 and 100');
        }
    }

    // Get conversion options from form
    getConversionOptions() {
        return {
            format: document.getElementById('output-format').value || 'jpeg',
            quality: document.getElementById('quality').value || '85',
            width: document.getElementById('width').value || null,
            height: document.getElementById('height').value || null,
            grayscale: document.getElementById('grayscale').checked || false,
            rotation: document.getElementById('rotation').value || '0',
            brightness: document.getElementById('brightness').value || '1',
            contrast: document.getElementById('contrast').value || '1',
            blur: document.getElementById('blur').value || '0'
        };
    }

    // Start progress simulation
    startProgressSimulation() {
        let progress = 0;
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        const progressStatus = document.getElementById('progress-status');

        const statuses = [
            'Uploading image...',
            'Validating image...',
            'Processing image...',
            'Applying filters...',
            'Converting format...',
            'Optimizing output...',
            'Finalizing...'
        ];

        this.state.progressInterval = setInterval(() => {
            // Use exponential growth that slows down as it approaches 95
            progress += Math.random() * (95 - progress) * 0.05;
            
            if (progress > 94) {
                progress = 94; // Cap at 94% until actual completion
            }

            progressFill.style.width = `${progress}%`;
            progressText.textContent = `${Math.round(progress)}%`;
            
            // Update status based on progress
            const statusIndex = Math.min(
                Math.floor(progress / 15),
                statuses.length - 1
            );
            progressStatus.textContent = statuses[statusIndex];

        }, this.config.progressUpdateInterval);
    }

    // Stop progress simulation
    stopProgressSimulation() {
        if (this.state.progressInterval) {
            clearInterval(this.state.progressInterval);
            this.state.progressInterval = null;
        }

        // Complete progress
        const progressFill = document.getElementById('progress-fill');
        const progressText = document.getElementById('progress-text');
        const progressStatus = document.getElementById('progress-status');

        progressFill.style.width = '100%';
        progressText.textContent = '100%';
        progressStatus.textContent = '✅ Complete!';
    }

    // Show conversion results
    showResults(result) {
        console.log('📊 Showing results:', result);

        // Populate original image info
        this.populateImageInfo('original-info', result.original_info, this.state.currentFile);

        // Populate converted image info
        this.populateImageInfo('converted-info', result.processed_info, null, result.file_size);

        // Create image preview
        this.createImagePreview(result);

        // Show results section
        this.showSection('results-section');
    }

    // Populate image information
    populateImageInfo(containerId, imageInfo, file = null, fileSize = null) {
        const container = document.getElementById(containerId);
        
        const infoItems = [
            { label: 'Dimensions', value: `${imageInfo.width} × ${imageInfo.height} px` },
            { label: 'Format', value: (imageInfo.format || 'N/A').toUpperCase() },
            { label: 'Color Mode', value: imageInfo.mode || 'N/A' }
        ];

        // Add file size if available
        if (file) {
            infoItems.push({ label: 'File Size', value: this.formatFileSize(file.size) });
        } else if (fileSize) {
            infoItems.push({ label: 'File Size', value: this.formatFileSize(fileSize) });
        }

        container.innerHTML = infoItems.map(item => `
            <div class="info-item">
                <span class="info-label">${item.label}:</span>
                <span class="info-value">${item.value}</span>
            </div>
        `).join('');
    }

    // Create image preview
    createImagePreview(result) {
        const previewContainer = document.getElementById('image-preview');
        
        // Show the original image in preview
        const reader = new FileReader();
        reader.onload = (e) => {
            previewContainer.innerHTML = `
                <div class="comparison-container">
                    <div class="comparison-item" style="text-align: center; padding: 1rem;">
                        <h4>Original Image</h4>
                        <img src="${e.target.result}" alt="Original Image" class="comparison-image" style="max-width: 100%; max-height: 300px; border-radius: 0.75rem; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
                    </div>
                </div>
                <p style="margin-top: 1rem; text-align: center; color: var(--gray-600); font-size: 0.875rem;">
                    ℹ️ Preview shows the original image. Download to see the converted version.
                </p>
            `;
        };
        reader.readAsDataURL(this.state.currentFile);
    }

    // Download converted image
    async downloadResult() {
        if (!this.state.conversionResult) {
            this.showError('❌ No conversion result available');
            return;
        }

        try {
            const downloadUrl = `${this.config.apiBaseUrl}${this.state.conversionResult.download_url}`;
            
            // Create temporary download link
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = this.state.conversionResult.filename || 'converted-image';
            link.style.display = 'none';
            
            document.body.appendChild(link);
            link.click();
            
            // Clean up
            setTimeout(() => {
                document.body.removeChild(link);
            }, 100);

            this.showSuccess('✅ Download started successfully!');
        } catch (error) {
            console.error('❌ Download error:', error);
            this.showError('❌ Download failed. Please try again.');
        }
    }

    // Reset options to default values
    resetOptions() {
        document.getElementById('output-format').value = 'jpeg';
        document.getElementById('quality').value = '85';
        document.getElementById('width').value = '';
        document.getElementById('height').value = '';
        document.getElementById('grayscale').checked = false;
        document.getElementById('rotation').value = '0';
        document.getElementById('brightness').value = '1';
        document.getElementById('contrast').value = '1';
        document.getElementById('blur').value = '0';

        // Update range value displays
        document.getElementById('quality-value').textContent = '85';
        document.getElementById('brightness-value').textContent = '1.0';
        document.getElementById('contrast-value').textContent = '1.0';
        document.getElementById('blur-value').textContent = '0';

        // Handle format change
        this.handleFormatChange('jpeg');

        this.showSuccess('✅ Options reset to defaults');
    }

    // Reset entire converter
    resetConverter() {
        // Clear dropzone
        this.dropzone.removeAllFiles();
        
        // Reset state
        this.state.currentFile = null;
        this.state.conversionResult = null;
        this.state.isProcessing = false;

        // Hide sections
        this.hideSection('options-section');
        this.hideSection('progress-section');
        this.hideSection('results-section');

        // Reset options
        this.resetOptions();

        // Hide messages
        this.hideError();
        this.hideSuccess();

        console.log('🔄 Converter reset');
    }

    // Show section with animation
    showSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) {
            section.style.display = 'block';
            section.classList.add('fade-in-up');
            
            // Scroll to section after a short delay for smoother animation
            setTimeout(() => {
                section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 150);
        }
    }

    // Hide section
    hideSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) {
            section.style.display = 'none';
            section.classList.remove('fade-in-up');
        }
    }

    // Show loading overlay
    showLoadingOverlay() {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) {
            overlay.classList.add('active');
        }
    }

    // Hide loading overlay
    hideLoadingOverlay() {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) {
            overlay.classList.remove('active');
        }
    }

    // Show error message
    showError(message) {
        const errorElement = document.getElementById('error-message');
        const errorText = errorElement.querySelector('.error-text');
        
        errorText.textContent = message;
        errorElement.style.display = 'flex';

        // Auto hide after timeout
        setTimeout(() => this.hideError(), this.config.messageTimeout);

        console.error('❌', message);
    }

    // Hide error message
    hideError() {
        const errorElement = document.getElementById('error-message');
        errorElement.style.display = 'none';
    }

    // Show success message
    showSuccess(message) {
        const successElement = document.getElementById('success-message');
        const successText = successElement.querySelector('.success-text');
        
        successText.textContent = message;
        successElement.style.display = 'flex';

        // Auto hide after timeout
        setTimeout(() => this.hideSuccess(), this.config.messageTimeout);

        console.log('✅', message);
    }

    // Hide success message
    hideSuccess() {
        const successElement = document.getElementById('success-message');
        successElement.style.display = 'none';
    }

    // Show warning message
    showWarning(message) {
        const warningElement = document.getElementById('warning-message');
        if (warningElement) {
            const warningText = warningElement.querySelector('.warning-text');
            warningText.textContent = message;
            warningElement.style.display = 'flex';

            // Auto hide after timeout
            setTimeout(() => this.hideWarning(), this.config.messageTimeout);
        }

        console.warn('⚠️', message);
    }

    // Hide warning message
    hideWarning() {
        const warningElement = document.getElementById('warning-message');
        if (warningElement) {
            warningElement.style.display = 'none';
        }
    }

    // Format file size in human readable format
    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        const value = parseFloat((bytes / Math.pow(k, i)).toFixed(2));
        return `${value} ${sizes[i]}`;
    }

    // Get custom dropzone template
    getDropzoneTemplate() {
        return `
            <div class="dz-preview dz-file-preview">
                <div class="dz-image">
                    <img data-dz-thumbnail />
                </div>
                <div class="dz-details">
                    <div class="dz-size"><span data-dz-size></span></div>
                    <div class="dz-filename"><span data-dz-name></span></div>
                </div>
                <div class="dz-progress">
                    <span class="dz-upload" data-dz-uploadprogress></span>
                </div>
                <div class="dz-error-message"><span data-dz-errormessage></span></div>
                <div class="dz-success-mark">✓</div>
                <div class="dz-error-mark">✗</div>
                <div class="dz-remove" data-dz-remove>Remove</div>
            </div>
        `;
    }

    // Check API health
    async checkApiHealth() {
        try {
            const response = await fetch(`${this.config.apiBaseUrl}/`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(5000)
            });
            
            if (response.ok) {
                const data = await response.json();
                console.log('🏥 API Health: Connected', data);
                return true;
            }
            throw new Error(`API responded with status: ${response.status}`);
        } catch (error) {
            console.warn('⚠️ API health check failed:', error.message);
            this.showWarning('⚠️ Backend API is not accessible. Make sure the Python server is running.');
            return false;
        }
    }
}

// ===== GLOBAL UTILITY FUNCTIONS =====

// Hide error message function
function hideError() {
    if (window.imageConverter) {
        window.imageConverter.hideError();
    }
}

// Hide success message function
function hideSuccess() {
    if (window.imageConverter) {
        window.imageConverter.hideSuccess();
    }
}

// Hide warning message function
function hideWarning() {
    if (window.imageConverter) {
        window.imageConverter.hideWarning();
    }
}

// Global error handler
window.addEventListener('error', (event) => {
    console.error('🚨 Global error:', event.error);
});

// Global unhandled promise rejection handler
window.addEventListener('unhandledrejection', (event) => {
    console.error('🚨 Unhandled promise rejection:', event.reason);
});

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', () => {
    console.log('🎯 DOM Content Loaded - Starting ImageCraft');
    
    // Initialize the Image Converter
    window.imageConverter = new ImageConverter();
});

// ===== EXPORT FOR TESTING =====
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ImageConverter;
}
