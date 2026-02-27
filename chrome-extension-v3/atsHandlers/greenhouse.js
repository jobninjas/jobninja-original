/**
 * Greenhouse Specific Handler
 */
class GreenhouseHandler extends BaseATSHandler {
    constructor() {
        super();
        this.name = "Greenhouse";
    }

    isCompatible(hostname) {
        return hostname.includes('greenhouse.io') || document.querySelector('#grnhse_app') !== null;
    }

    getFields() {
        // Greenhouse uses standard fields but often nests them in specific patterns
        return super.getFields();
    }

    fillField(el, value) {
        // Greenhouse specific fix for custom select dropdowns (Chosen.js etc)
        if (el.tagName === 'SELECT' && el.style.display === 'none') {
            const container = el.closest('.select-wrapper') || el.parentElement;
            const customTrigger = container.querySelector('.chosen-single, .select2-selection');
            if (customTrigger) {
                // For Greenhouse we prefer setting the value and triggering change
                el.value = this.findBestOption(el, value);
                this.triggerEvents(el);
                return;
            }
        }

        super.fillField(el, value);
    }

    findBestOption(el, value) {
        const options = Array.from(el.options);
        const match = options.find(o =>
            o.text.toLowerCase().includes(String(value).toLowerCase())
        );
        return match ? match.value : el.value;
    }
}

window.GreenhouseHandler = GreenhouseHandler;
