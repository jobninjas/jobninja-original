/**
 * JobNinja AI - Content Script (Production Version)
 */

(function () {
    console.log('[JobNinja] Smart Engine Activated');

    const processedElements = new Set();
    let isAutofilling = false;
    let currentHandler = null;

    /**
     * HANDLER SELECTION (ATS-SPECIFIC)
     */
    function initHandler() {
        const hostname = window.location.hostname;
        const handlers = [
            new window.WorkdayHandler(),
            new window.GreenhouseHandler(),
            new window.LeverHandler(),
            new window.BaseATSHandler() // Fallback
        ];

        currentHandler = handlers.find(h => h.isCompatible(hostname));
        console.log(`[JobNinja] Using ${currentHandler.name} Handler`);
    }

    /**
     * EXTRACT FULL CONTEXT
     * Requirement: label, aria-label, placeholder, closest div innerText, section heading
     */
    function extractContext(el) {
        const parts = [];

        // 1. Label detection
        const label = document.querySelector(`label[for="${el.id}"]`) || el.closest('label');
        if (label) parts.push(`Label: ${label.innerText.trim()}`);

        // 2. Attributes
        if (el.getAttribute('aria-label')) parts.push(`Aria: ${el.getAttribute('aria-label')}`);
        if (el.placeholder) parts.push(`Placeholder: ${el.placeholder}`);
        if (el.name) parts.push(`Name: ${el.name}`);

        // 3. Closest container context
        const container = el.closest('div, td, section, .form-group');
        if (container) {
            // Get text excluding the element's own value
            const containerText = container.innerText.split('\n')[0].trim();
            if (containerText.length > 2) parts.push(`Context: ${containerText}`);
        }

        // 4. Section Heading detection
        let prev = el.parentElement;
        while (prev) {
            const h = prev.querySelector('h1, h2, h3, h4, legend, .section-title');
            if (h) {
                parts.push(`Section: ${h.innerText.trim()}`);
                break;
            }
            prev = prev.parentElement;
        }

        return parts.join(' | ');
    }

    /**
     * SCAN AND ANALYZE
     */
    async function scanForm() {
        if (isAutofilling) return;
        if (!currentHandler) initHandler();

        // Use ATS-specific field discovery
        const inputs = currentHandler.getFields();

        for (const el of inputs) {
            // Skip hidden or already processed
            if (processedElements.has(el)) continue;

            const context = extractContext(el);
            if (!context || context.length < 5) continue;

            processedElements.add(el);
            el.style.border = '2px solid #3b82f6'; // Thinking (Blue)

            chrome.runtime.sendMessage({
                type: 'ANALYZE_QUESTION',
                payload: {
                    question: context,
                    type: el.tagName.toLowerCase(),
                    inputType: el.type || 'text',
                    hostname: window.location.hostname
                }
            }, (response) => {
                if (response?.success) {
                    handleAIResponse(el, response.data);
                } else {
                    el.style.border = '';
                }
            });
        }
    }

    function handleAIResponse(el, data) {
        const { answer, confidence } = data;

        if (confidence > 0.85) {
            currentHandler.fillField(el, answer);
            el.style.border = '2px solid #10b981'; // Success (Green)
        } else if (confidence >= 0.6) {
            el.style.border = '2px solid #f59e0b'; // Confirm (Yellow)
            showConfirmationPopup(el, answer);
        } else {
            console.log('[JobNinja] Confidence too low, skipping.');
            el.style.border = '';
        }
    }

    /**
     * MUTATION OBSERVER
     */
    const observer = new MutationObserver((mutations) => {
        const addedNodes = mutations.some(m => m.addedNodes.length > 0);
        if (addedNodes) {
            setTimeout(scanForm, 1000);
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    // Initial scan
    if (document.readyState === 'complete') scanForm();
    else window.addEventListener('load', scanForm);

    // Manual Re-scan listener
    window.addEventListener('JOBNINJA_RESCAN', () => {
        console.log('[JobNinja] Manual re-scan triggered');
        processedElements.clear();
        scanForm();
    });

    /**
     * CONFIRMATION UI
     */
    function showConfirmationPopup(el, suggestedValue) {
        const popup = document.createElement('div');
        popup.className = 'jn-floating-confirm';
        popup.innerHTML = `
            <div style="padding: 10px; background: white; border: 1px solid #ccc; position: absolute; z-index: 10000; box-shadow: 0 4px 6px rgba(0,0,0,0.1); border-radius: 8px; font-family: sans-serif;">
                <p style="margin: 0 0 8px 0; font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.5px;">AI Ninja Suggestion</p>
                <p style="margin: 0 0 10px 0; font-weight: bold; color: #111;">${suggestedValue}</p>
                <div style="display: flex; gap: 5px;">
                    <button id="jn-yes" style="background: #10b981; color: white; border: none; padding: 4px 10px; border-radius: 4px; cursor: pointer; font-weight: 600;">Fill</button>
                    <button id="jn-no" style="background: #f3f4f6; color: #374151; border: none; padding: 4px 10px; border-radius: 4px; cursor: pointer;">Ignore</button>
                </div>
            </div>
        `;

        const rect = el.getBoundingClientRect();
        popup.style.position = 'absolute';
        popup.style.top = `${rect.top + window.scrollY - 10}px`;
        popup.style.left = `${rect.right + window.scrollX + 15}px`;

        document.body.appendChild(popup);

        popup.querySelector('#jn-yes').onclick = () => {
            currentHandler.fillField(el, suggestedValue);
            el.style.border = '2px solid #10b981';
            document.body.removeChild(popup);
        };
        popup.querySelector('#jn-no').onclick = () => {
            el.style.border = '';
            document.body.removeChild(popup);
        };
    }
})();
