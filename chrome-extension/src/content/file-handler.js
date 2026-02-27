(function () {
    /**
     * file-handler.js - Handles resume uploads using DataTransfer API
     */

    class FileHandler {
        /**
         * Attempts to upload a resume to a file input field.
         * @param {HTMLInputElement} input - The file input element.
         * @param {string} base64Data - Base64 encoded file content.
         * @param {string} fileName - Name of the file.
         * @param {string} mimeType - MIME type of the file.
         */
        static async uploadFile(input, base64Data, fileName, mimeType = 'application/pdf') {
            try {
                // Convert base64 to Blob
                const response = await fetch(`data:${mimeType};base64,${base64Data}`);
                const blob = await response.blob();

                // Create a File object
                const file = new File([blob], fileName, { type: mimeType });

                // Use DataTransfer to simulate file selection
                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(file);

                input.files = dataTransfer.files;

                // Dispatch events for framework compatibility
                input.dispatchEvent(new Event('change', { bubbles: true }));
                input.dispatchEvent(new Event('input', { bubbles: true }));

                return true;
            } catch (e) {
                return false;
            }
        }

        /**
         * Detects resume upload fields on the page.
         */
        static detectUploadFields() {
            return Array.from(document.querySelectorAll('input[type="file"]')).filter(input => {
                const container = input.closest('div, section, label') || input.parentElement;
                const text = (container.innerText + (input.name || '') + (input.id || '')).toLowerCase();
                return text.includes('resume') || text.includes('cv') || text.includes('upload');
            });
        }
    }

    window.FileHandler = FileHandler;
})();
