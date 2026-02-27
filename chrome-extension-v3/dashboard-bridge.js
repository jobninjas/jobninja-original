/**
 * JobNinja AI - Dashboard Auth Bridge
 * Runs on http://localhost:3000 to sync auth tokens to the extension.
 */

(function () {
    console.log('[JobNinja Bridge] Bridge Active');

    function sync() {
        // Dashboard uses 'auth_token' in localStorage
        const token = localStorage.getItem('auth_token');
        if (token) {
            chrome.runtime.sendMessage({
                type: 'SYNC_AUTH_TOKEN',
                token: token
            }, (response) => {
                if (response?.success) {
                    console.log('[JobNinja Bridge] Token synced to extension.');
                }
            });
        }
    }

    // Attempt sync immediately
    sync();

    // Listen for changes
    window.addEventListener('storage', (e) => {
        if (e.key === 'auth_token') sync();
    });
})();
