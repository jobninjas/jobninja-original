/**
 * AddressAutofiller.js - Production-ready content script for JobNinjas.
 * Automates address filling using high-fidelity DOM interaction.
 */

class AddressAutofiller {
    constructor() {
        this.profile = null;
        this.observer = null;
        this.hasProcessed = new Set();
        this.keywords = {
            streetAddress: ['street address', 'address line 1', 'address1'],
            apartment: ['apt', 'suite', 'unit', 'address line 2', 'address2'],
            city: ['city', 'town', 'location'],
            state: ['state', 'province', 'region'],
            zipCode: ['zip', 'postal', 'postcode'],
            country: ['country', 'nation']
        };
    }

    /**
     * Entry point: Load profile and start observing DOM
     */
    async start() {
        // 1. Read profile from storage
        const data = await chrome.storage.local.get('userProfile');
        this.profile = data.userProfile;

        if (!this.profile) {
            console.warn('[jobNinjas] No userProfile found in storage.');
            return;
        }

        // 2. Initial scan
        await this.run();

        // 3. MutationObserver for dynamic React/Workday forms
        this.observer = new MutationObserver(async (mutations) => {
            if (mutations.some(m => m.addedNodes.length > 0)) {
                await this.run();
            }
        });

        this.observer.observe(document.body, { childList: true, subtree: true });
    }

    /**
     * Main logic loop
     */
    async run() {
        const fields = this.detectAddressFields();
        for (const field of fields) {
            // Avoid duplicate processing in the same scan session
            if (this.hasProcessed.has(field.element)) continue;

            await this.processField(field);
            this.hasProcessed.add(field.element);
        }
    }

    /**
     * Identify fields using label text and keyword mapping
     */
    detectAddressFields() {
        const detected = [];
        const selectors = 'input:not([type="hidden"]), select, [role="combobox"], [role="listbox"], [data-automation-id*="select"]';
        const elements = document.querySelectorAll(selectors);

        elements.forEach(el => {
            const labelText = this.getLabelText(el).toLowerCase();

            for (const [key, patterns] of Object.entries(this.keywords)) {
                if (patterns.some(p => labelText.includes(p))) {
                    // Specific logic for Line 1 vs Line 2
                    if (key === 'streetAddress' && labelText.includes('2')) continue;
                    if (key === 'apartment' && !labelText.includes('2') && !labelText.includes('apt') && !labelText.includes('suite')) continue;

                    detected.push({ type: key, element: el });
                    break;
                }
            }
        });
        return detected;
    }

    /**
     * Dispatch fills based on field type and current element state
     */
    async processField(field) {
        const el = field.element;
        const value = this.profile[field.type];

        if (!value || !this.isEmpty(el)) return;

        const isDropdown = el.tagName === 'SELECT' ||
            ['combobox', 'listbox'].includes(el.getAttribute('role')) ||
            el.getAttribute('data-automation-id')?.includes('select');

        if (isDropdown && (field.type === 'state' || field.type === 'country')) {
            await this.fillDropdown(el, value);
        } else {
            await this.fillTextInput(el, value);
        }
    }

    /**
     * Robust check for empty state across different input types
     */
    isEmpty(el) {
        const text = (el.value || el.innerText || '').toLowerCase();
        return !text || text.trim() === '' || text.includes('select');
    }

    /**
     * Fill text inputs with React-compatible event sequence
     */
    async fillTextInput(el, value) {
        try {
            el.focus();

            // Handle React internal state updates
            const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            if (nativeSetter) {
                nativeSetter.call(el, value);
            } else {
                el.value = value;
            }

            // Dispatch event sequence
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            el.dispatchEvent(new Event('blur', { bubbles: true }));
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Hybrid dropdown filler (Standard <select> + Custom Divs)
     */
    async fillDropdown(el, targetText) {
        try {
            // 1. Standard HTML Select
            if (el.tagName === 'SELECT') {
                const options = Array.from(el.options);
                const match = options.find(o => o.text.toLowerCase().includes(targetText.toLowerCase()));
                if (match) {
                    el.value = match.value;
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                    return true;
                }
                return false;
            }

            // 2. Custom React Dropdown
            el.click(); // Open
            await new Promise(r => setTimeout(r, 500)); // Wait for menu

            // Search globally for the option (often in Portals)
            const options = Array.from(document.querySelectorAll('div, li, [role="option"]'))
                .filter(opt => {
                    const text = opt.innerText.trim().toLowerCase();
                    return text === targetText.toLowerCase() || (text.includes(targetText.toLowerCase()) && text.length < 50);
                });

            if (options.length > 0) {
                const choice = options[0];
                choice.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                choice.click();
                choice.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                return true;
            }
        } catch (e) {
            return false;
        }
    }

    /**
     * Strategy-based label extraction
     */
    getLabelText(el) {
        if (el.id) {
            const l = document.querySelector(`label[for="${el.id}"]`);
            if (l) return l.innerText;
        }
        const wrapped = el.closest('label');
        if (wrapped) return wrapped.innerText;

        const container = el.closest('.form-group, [class*="container"], [class*="group"]');
        if (container) {
            const l = container.querySelector('label, [class*="label"], [class*="title"]');
            if (l) return l.innerText;
        }

        return el.getAttribute('aria-label') || '';
    }
}

// Auto-instantiate
if (!window.jobNinjasAddressSetter) {
    window.jobNinjasAddressSetter = new AddressAutofiller();
    window.jobNinjasAddressSetter.start();
}
