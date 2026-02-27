(function () {
    /**
     * autofill-engine.js - Intelligent Field Detection and Matching
     */

    class JobNinjasEngine {
        constructor() {
            this.matchingConfig = {
                firstName: [/first\s*name/i, /given\s*name/i, /\bfname\b/i, /legal.*first/i],
                lastName: [/last\s*name/i, /family\s*name/i, /surname/i, /\blname\b/i, /legal.*last/i],
                fullName: [/\bfull\s*name\b/i, /candidate.*name/i, /your\s*name/i],
                email: [/email/i, /e-mail/i, /mail\s*address/i],
                phone: [/phone/i, /mobile/i, /contact\s*number/i, /telephone/i, /cell/i],
                linkedin: [/linkedin/i, /linked\s*in/i],
                github: [/github/i, /git\s*hub/i],
                portfolio: [/portfolio/i, /website/i, /personal\s*link/i, /blog/i],
                location: [/location/i, /city/i, /reside/i, /address/i, /postal/i],
                skills: [/skills/i, /technologies/i, /stack/i, /expertise/i],
                experienceSummary: [/summary/i, /experience/i, /about\s*you\b/i, /bio\b/i, /objective/i]
            };
        }

        /**
         * Entry point: Scans page for fields and attempts to fill them.
         */
        async autofill(profile) {
            if (!profile) return { success: false, reason: 'NO_PROFILE' };

            const fields = this.detectFields();
            let filledCount = 0;

            // Notify sidepanel about total fields detected
            chrome.runtime.sendMessage({ type: 'AUTOFILL_TOTAL', total: fields.length });

            for (const field of fields) {
                const label = this.getLabelForField(field);
                const mapping = this.matchLabelToProfile(label);

                if (mapping && profile[mapping]) {
                    const success = await this.fillField(field, profile[mapping], mapping);
                    if (success) {
                        filledCount++;
                        // Notify sidepanel about field progress
                        chrome.runtime.sendMessage({
                            type: 'FIELD_FILLED',
                            label: label || mapping
                        });
                    }
                }
            }

            return { success: true, filled: filledCount };
        }

        /**
         * Detects all relevant form inputs on the page.
         */
        detectFields() {
            return Array.from(document.querySelectorAll(
                'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select'
            ));
        }

        /**
         * Robust label extraction using multiple strategies.
         */
        getLabelForField(field) {
            const strategies = [
                () => field.getAttribute('aria-label'),
                () => field.placeholder,
                () => field.name,
                () => field.id,
                () => {
                    const labelEl = document.querySelector(`label[for="${field.id}"]`);
                    return labelEl ? labelEl.innerText : null;
                },
                () => {
                    const closestLabel = field.closest('label');
                    return closestLabel ? closestLabel.innerText : null;
                },
                () => {
                    const parent = field.parentElement;
                    return parent ? parent.innerText.split('\n')[0] : null; // Get first line of parent text
                }
            ];

            for (const strategy of strategies) {
                const val = strategy();
                if (val && val.trim().length > 1) return val.trim();
            }
            return '';
        }

        /**
         * Maps extracted label text to profile keys using fuzzy regex matching.
         */
        matchLabelToProfile(label) {
            if (!label) return null;
            const cleanLabel = label.toLowerCase();

            for (const [key, patterns] of Object.entries(this.matchingConfig)) {
                if (patterns.some(pattern => pattern.test(cleanLabel))) {
                    return key;
                }
            }
            return null;
        }

        /**
         * Fills a field and triggers necessary events for React/Vue/Angular compatibility.
         */
        async fillField(element, value, type) {
            if (element.disabled || element.readOnly) return false;

            try {
                element.focus();

                if (element.tagName === 'SELECT') {
                    return this.handleSelect(element, value);
                } else if (element.type === 'checkbox' || element.type === 'radio') {
                    return this.handleCheckable(element, value);
                }

                // Standard Input/Textarea
                const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
                const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;

                const setter = element.tagName === 'TEXTAREA' ? nativeTextAreaValueSetter : nativeInputValueSetter;
                setter.call(element, value);

                // Dispatch events sequence
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
                element.dispatchEvent(new Event('blur', { bubbles: true }));

                return true;
            } catch (e) {
                return false;
            }
        }

        handleSelect(select, value) {
            const options = Array.from(select.options);
            const target = value.toLowerCase();

            // 1. Exact match
            let index = options.findIndex(o => o.text.toLowerCase() === target || o.value.toLowerCase() === target);

            // 2. Fuzzy match
            if (index === -1) {
                index = options.findIndex(o => o.text.toLowerCase().includes(target) || target.includes(o.text.toLowerCase()));
            }

            if (index !== -1) {
                select.selectedIndex = index;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }
            return false;
        }

        handleCheckable(element, value) {
            const isTrue = ['yes', 'true', '1'].includes(String(value).toLowerCase());
            if (isTrue && !element.checked) {
                element.click();
                return true;
            }
            return false;
        }

        /**
         * Detects and clicks common "Next" or "Continue" buttons for multi-step forms.
         */
        findAndClickNext() {
            const nextSelectors = [
                'button:not([disabled])',
                '[role="button"]:not([disabled])',
                'input[type="submit"]',
                'input[type="button"]'
            ];

            const nextKeywords = [/next/i, /continue/i, /save\s*&\s*continue/i, /proceed/i];

            const buttons = Array.from(document.querySelectorAll(nextSelectors.join(',')));
            const nextBtn = buttons.find(btn => {
                const text = btn.innerText || btn.value || '';
                return nextKeywords.some(kw => kw.test(text));
            });

            if (nextBtn) {
                nextBtn.click();
                return true;
            }
            return false;
        }
    }

    // Attach to window for accessibility from content.js
    window.JobNinjasEngine = JobNinjasEngine;
})();
