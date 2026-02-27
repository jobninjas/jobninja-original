/**
 * RadioDefaultSetter.js
 * Automatically selects 'No' for unselected Yes/No radio groups.
 * Designed for production reliability on modern web frameworks.
 */

class RadioDefaultSetter {
    constructor() {
        this.observer = null;
        this.processedGroupNames = new Set();
    }

    /**
     * Start observing DOM changes and perform initial scan
     */
    start() {
        console.log('[jobNinjas] Radio Default Setter Active');
        this.run();

        // Handle dynamic content loading
        this.observer = new MutationObserver((mutations) => {
            let shouldRun = false;
            for (const mutation of mutations) {
                if (mutation.addedNodes.length > 0) {
                    shouldRun = true;
                    break;
                }
            }
            if (shouldRun) this.run();
        });

        this.observer.observe(document.body, { childList: true, subtree: true });
    }

    /**
     * Stop the observer
     */
    stop() {
        if (this.observer) this.observer.disconnect();
    }

    /**
     * Main execution loop
     */
    run() {
        const groups = this.getRadioGroups();

        for (const [name, inputs] of Object.entries(groups)) {
            this.processGroup(name, inputs);
        }
    }

    /**
     * Groups all radio inputs on the page by their name attribute
     */
    getRadioGroups() {
        const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
        const groups = {};

        radios.forEach(radio => {
            const name = radio.name;
            if (!name) return;
            if (!groups[name]) groups[name] = [];
            groups[name].push(radio);
        });

        return groups;
    }

    /**
     * Analyzes and fills a radio group if it meets the Yes/No criteria
     */
    processGroup(groupName, inputs) {
        // 1. Check if anything in the group is already selected
        const isAlreadySelected = inputs.some(input => input.checked);
        if (isAlreadySelected) return;

        // 2. Identify if this is a "Yes/No" group
        let noOption = null;
        let hasYes = false;

        inputs.forEach(input => {
            const label = this.getLabelForRadio(input).toLowerCase().trim();
            if (label === 'no' || label === 'false') {
                noOption = input;
            } else if (label === 'yes' || label === 'true') {
                hasYes = true;
            }
        });

        // 3. Fill "No" if it's a valid Yes/No group and we found the No option
        if (hasYes && noOption) {
            console.log(`[jobNinjas] Defaulting 'No' for radio group: ${groupName}`);
            this.selectRadio(noOption);
        }
    }

    /**
     * Safely selects a radio button using click and event dispatching
     */
    selectRadio(element) {
        try {
            // Focus for accessibility
            element.focus();

            // Use click() to trigger framework listeners (React/Angular)
            // Use label click if available for better framework compliance
            const label = element.closest('label') || document.querySelector(`label[for="${element.id}"]`);
            if (label) {
                label.click();
            } else {
                element.click();
            }

            // Final state force if click didn't work (safety net)
            if (!element.checked) {
                element.checked = true;
            }

            // Dispatch events for React state updates
            const events = ['input', 'change'];
            events.forEach(eventName => {
                element.dispatchEvent(new Event(eventName, { bubbles: true }));
            });

            // Trigger blur to signal completion
            element.dispatchEvent(new Event('blur', { bubbles: true }));

        } catch (e) {
            console.warn('[jobNinjas] Failed to select radio button', e);
        }
    }

    /**
     * Robust label extraction for radio buttons
     */
    getLabelForRadio(element) {
        // Strategy 1: Explicit <label for="...">
        if (element.id) {
            const label = document.querySelector(`label[for="${element.id}"]`);
            if (label) return label.innerText;
        }

        // Strategy 2: Wrapped in <label>
        const parentLabel = element.closest('label');
        if (parentLabel) return parentLabel.innerText;

        // Strategy 3: Adjacent sibling text
        const nextSibling = element.nextElementSibling;
        if (nextSibling && (nextSibling.tagName === 'LABEL' || nextSibling.tagName === 'SPAN')) {
            return nextSibling.innerText;
        }

        // Strategy 4: Placeholder/Aria as fallback
        return element.getAttribute('aria-label') || element.title || '';
    }
}

// Initial launch
if (!window.jobNinjasRadioSetter) {
    window.jobNinjasRadioSetter = new RadioDefaultSetter();
    window.jobNinjasRadioSetter.start();
}
