/**
 * Workday Specific Handler
 * Robust handling for custom Workday UI components (ARIA comboboxes).
 */
class WorkdayHandler extends BaseATSHandler {
    constructor() {
        super();
        this.name = "Workday";
    }

    isCompatible(hostname) {
        return hostname.includes('workday.com') || hostname.includes('myworkdayjobs.com');
    }

    getFields() {
        // Workday uses many non-standard ARIA roles
        const workdaySelectors = [
            'input:not([type="hidden"])',
            'textarea',
            'select',
            '[role="combobox"]',
            '[role="checkbox"]',
            '[role="radio"]',
            '[data-automation-id="searchBox"]'
        ];
        return Array.from(document.querySelectorAll(workdaySelectors.join(',')))
            .filter(el => el.offsetParent !== null);
    }

    async fillField(el, value) {
        const role = el.getAttribute('role');
        const dataId = el.getAttribute('data-automation-id');

        // 1. Handle Custom Workday Dropdown (Combobox)
        if (role === 'combobox' || dataId === 'searchBox') {
            await this.handleCustomDropdown(el, value);
            return;
        }

        // 2. Handle ARIA Checkboxes/Radios
        if (role === 'checkbox' || role === 'radio') {
            const isChecked = el.getAttribute('aria-checked') === 'true';
            const shouldBeChecked = ['yes', 'true', '1'].includes(String(value).toLowerCase());
            if (isChecked !== shouldBeChecked) {
                el.click();
            }
            return;
        }

        super.fillField(el, value);
    }

    async handleCustomDropdown(el, value) {
        try {
            // Click to expand
            el.click();

            // Wait for Workday animation/loading
            await new Promise(r => setTimeout(r, 400));

            // Select matching option
            const options = Array.from(document.querySelectorAll('[role="option"], [data-automation-id="promptOption"]'));
            const match = options.find(opt =>
                opt.innerText.toLowerCase().includes(String(value).toLowerCase())
            );

            if (match) {
                match.click();
            } else {
                // Close if no match found
                el.click();
            }
        } catch (e) {
            console.error('[WorkdayHandler] Dropdown failed:', e);
        }
    }
}

window.WorkdayHandler = WorkdayHandler;
