/**
 * special-autofiller.js
 * Optimized for Cisco/Workday perfection.
 * Handles Phone Device Type, Country Code, and Phone Number with extreme reliability.
 */

class CiscoSpecialAutofiller {
    constructor(userData) {
        this.userData = userData;
        this.profile = null;
        this.observer = null;
        this.hasProcessed = new Set();
    }

    async start() {
        console.log('[jobNinjas] Specialized Cisco Autofiller Started');

        // Load latest profile from storage
        const storage = await chrome.storage.local.get(['userProfile', 'user_data']);
        this.profile = storage.userProfile || (storage.user_data ? JSON.parse(storage.user_data) : null);

        this.run();
        this.observer = new MutationObserver(() => this.run());
        this.observer.observe(document.body, { childList: true, subtree: true });
    }

    stop() {
        if (this.observer) this.observer.disconnect();
    }

    async run() {
        const fields = this.detectFields();
        for (const field of fields) {
            if (this.hasProcessed.has(field.element)) continue;
            await this.processField(field);
        }
    }

    detectFields() {
        const detected = [];
        const elements = document.querySelectorAll('input:not([type="hidden"]), select, [role="combobox"], [role="listbox"], [role="radio"], [data-automation-id*="select"], [data-automation-id*="input"], [data-automation-id*="combobox"]');

        elements.forEach(el => {
            const context = this.getLabelText(el).toLowerCase();

            if (context.includes('phone device type')) {
                detected.push({ type: 'deviceType', element: el });
            } else if (context.includes('country phone code')) {
                detected.push({ type: 'countryCode', element: el });
            } else if (context.includes('phone number') && !context.includes('code') && !context.includes('device')) {
                detected.push({ type: 'phoneNumber', element: el });
            } else if (context.includes('city')) {
                detected.push({ type: 'city', element: el });
            } else if (context.includes('cisco employee id') || context.includes('cisco email address')) {
                detected.push({ type: 'ciscoId', element: el });
            }
        });

        return detected;
    }

    async processField(field) {
        const el = field.element;
        if (!this.isEmpty(el)) return;

        let success = false;
        switch (field.type) {
            case 'deviceType':
                const deviceType = this.profile?.person?.phoneDeviceType || this.profile?.phoneDeviceType || 'Mobile';
                success = await this.fillDropdown(el, deviceType);
                break;
            case 'countryCode':
                const countryCode = this.profile?.person?.countryPhoneCode || this.profile?.countryPhoneCode || this.profile?.country || this.userData?.country || 'United States (+1)';
                success = await this.fillDropdown(el, countryCode);
                break;
            case 'phoneNumber':
                const phone = String(this.profile?.phone || this.profile?.phoneNumber || this.userData?.phone || '9999999999').replace(/\D/g, '');
                success = await this.fillInput(el, phone);
                break;
            case 'city':
                const city = this.profile?.city || this.userData?.city || 'Springfield';
                success = await this.fillInput(el, city);
                break;
            case 'ciscoId':
                success = await this.fillRadio(el, 'No');
                break;
        }

        if (success) {
            this.hasProcessed.add(el);
            console.log(`[jobNinjas] Filled Successfully: ${field.type}`);

            // Notify extension to update sidebar checklist
            chrome.runtime.sendMessage({
                type: 'FIELD_FILLED',
                label: this.getLabelText(el),
                fieldType: field.type,
                source: 'special-autofiller'
            });
        }
    }

    isEmpty(el) {
        const tagName = el.tagName.toLowerCase();
        const text = (el.innerText || el.value || '').toLowerCase();
        if (tagName === 'input') {
            if (el.type === 'radio' || el.type === 'checkbox') return !el.checked;
            return !el.value || el.value.trim() === '';
        }
        return text.includes('select') || text.trim() === '';
    }

    async fillInput(el, value) {
        try {
            el.focus();

            // Comprehensive React/Workday state trigger
            const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            if (nativeSetter) {
                nativeSetter.call(el, value);
            } else {
                el.value = value;
            }

            // Real simulated events to clear validation errors
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));

            // More aggressive sequencing for Workday
            await this.sleep(50);
            el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: value.slice(-1) }));
            el.dispatchEvent(new KeyboardEvent('keypress', { bubbles: true, key: value.slice(-1) }));
            el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: value.slice(-1) }));

            await this.sleep(50);
            el.dispatchEvent(new Event('blur', { bubbles: true }));

            return true;
        } catch (e) {
            return false;
        }
    }

    async fillDropdown(el, targetText) {
        try {
            // Standard Select
            if (el.tagName === 'SELECT') {
                const options = Array.from(el.options);
                const match = options.find(o => o.text.toLowerCase().includes(targetText.toLowerCase()));
                if (match) {
                    el.value = match.value;
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                    return true;
                }
            }

            // Custom Workday Dropdown
            // 1. Open Menu
            const clickTarget = el.querySelector('[data-automation-id*="select"]') || el;
            clickTarget.click();
            await this.sleep(600); // Wait for portal animation

            // 2. Locate Option (Workday uses global overlays)
            // Look for any list item or div that looks like an option
            const options = Array.from(document.querySelectorAll('div, li, [role="option"], [data-automation-id*="option"]'))
                .filter(opt => {
                    const text = opt.innerText.trim().toLowerCase();
                    // Match country name or mobile
                    return text.includes(targetText.toLowerCase()) && text.length < 60;
                });

            if (options.length > 0) {
                const choice = options[0];
                console.log(`[jobNinjas] Selecting option: ${choice.innerText}`);

                // Clicking option in Workday usually requires a mousedown
                choice.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                choice.click();
                choice.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));

                return true;
            }
        } catch (e) {
            console.error('[jobNinjas] Dropdown fill error', e);
        }
        return false;
    }

    async fillRadio(el, choice) {
        try {
            const container = el.closest('div[role="radiogroup"], fieldset, [class*="group"]') || el.parentElement.parentElement;
            const radios = Array.from(container.querySelectorAll('input[type="radio"], [role="radio"]'));
            const target = radios.find(rad => this.getLabelText(rad).toLowerCase().includes(choice.toLowerCase()));

            if (target) {
                const clickTarget = target.closest('label') || target;
                clickTarget.click();
                return true;
            }
        } catch (e) {
            return false;
        }
        return false;
    }

    getLabelText(el) {
        let label = '';
        if (el.id) {
            const l = document.querySelector(`label[for="${el.id}"]`);
            if (l) label = l.innerText;
        }
        if (!label) {
            const l = el.closest('label');
            if (l) label = l.innerText;
        }
        if (!label) label = el.getAttribute('aria-label') || '';
        if (!label) {
            const container = el.closest('[data-automation-id*="container"], [class*="group"], .form-group');
            if (container) {
                const l = container.querySelector('[class*="label"], [class*="title"], label, b');
                if (l) label = l.innerText;
            }
        }
        return label.trim();
    }

    sleep(ms) {
        return new Promise(r => setTimeout(r, ms));
    }
}

window.CiscoSpecialAutofiller = CiscoSpecialAutofiller;
