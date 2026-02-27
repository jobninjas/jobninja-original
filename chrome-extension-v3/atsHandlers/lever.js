/**
 * Lever Specific Handler
 */
class LeverHandler extends BaseATSHandler {
    constructor() {
        super();
        this.name = "Lever";
    }

    isCompatible(hostname) {
        return hostname.includes('lever.co');
    }

    getFields() {
        // Lever uses 'application-question' classes
        return Array.from(document.querySelectorAll('input:not([type="hidden"]), textarea, select'))
            .filter(el => el.offsetParent !== null);
    }

    fillField(el, value) {
        // Lever uses standard inputs but values must be dispatched properly for React
        super.fillField(el, value);
    }
}

window.LeverHandler = LeverHandler;
