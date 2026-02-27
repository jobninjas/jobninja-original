/**
 * Base ATS Handler - Generic implementation for standard forms.
 * All ATS-specific handlers inherit from this.
 */
class BaseATSHandler {
    constructor() {
        this.name = "Generic";
    }

    /**
     * Platform detection
     */
    isCompatible(hostname) {
        return true;
    }

    /**
     * Field Discovery
     */
    getFields() {
        // Find visible inputs, textareas, and selects
        return Array.from(document.querySelectorAll('input:not([type="hidden"]), textarea, select'))
            .filter(el => {
                const style = window.getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
            });
    }

    /**
     * Cross-Framework Value Injection
     */
    fillField(el, value) {
        if (!el || !value) return;

        if (el.type === 'checkbox' || el.type === 'radio') {
            this.handleSelection(el, value);
        } else if (el.tagName === 'SELECT') {
            this.handleDropdown(el, value);
        } else {
            this.handleText(el, value);
        }

        this.triggerEvents(el);
    }

    handleText(el, value) {
        // Native value setting
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;

        const setter = el.tagName === 'TEXTAREA' ? nativeTextAreaValueSetter : nativeInputValueSetter;
        setter.call(el, value);
    }

    handleSelection(el, value) {
        const isYes = ['yes', 'true', 'authorized', 'willing'].some(term => String(value).toLowerCase().includes(term));
        const shouldBeChecked = (el.value.toLowerCase() === value.toLowerCase()) || (isYes && ['yes', 'true', '1'].includes(el.value.toLowerCase()));

        if (el.checked !== shouldBeChecked) {
            el.click(); // Using click triggers React/Vue state updates better
        }
    }

    handleDropdown(el, value) {
        const options = Array.from(el.options);
        const match = options.find(o =>
            o.text.toLowerCase().includes(String(value).toLowerCase()) ||
            o.value.toLowerCase().includes(String(value).toLowerCase())
        );
        if (match) {
            el.value = match.value;
        }
    }

    triggerEvents(el) {
        // Standard DOM events
        ['input', 'change', 'blur'].forEach(name => {
            el.dispatchEvent(new Event(name, { bubbles: true }));
        });
    }
}

window.BaseATSHandler = BaseATSHandler;
