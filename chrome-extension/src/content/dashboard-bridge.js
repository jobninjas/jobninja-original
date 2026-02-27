/**
 * dashboard-bridge.js
 * Injected into jobninjas.ai (and localhost) to sync the authentication token
 * from the web application to the Chrome extension.
 */

(function () {
    console.log('[JobNinja Bridge] Initializing auth sync bridge...');

    function syncToken() {
        const token = localStorage.getItem('token');
        const userDataStr = localStorage.getItem('user');

        if (token && userDataStr) {
            try {
                const userData = JSON.parse(userDataStr);
                console.log('[JobNinja Bridge] Found auth token, syncing to extension...');

                chrome.runtime.sendMessage({
                    type: 'SYNC_SESSION',
                    payload: {
                        token: token,
                        userData: userData
                    }
                }, (response) => {
                    if (chrome.runtime.lastError) {
                        console.error('[JobNinja Bridge] Sync failed:', chrome.runtime.lastError.message);
                    } else {
                        console.log('[JobNinja Bridge] Sync successful.');
                    }
                });
            } catch (e) {
                console.error('[JobNinja Bridge] Error parsing user data:', e);
            }
        }
    }

    // Run immediately
    syncToken();

    // Also watch for changes in localStorage (in case of login/logout)
    window.addEventListener('storage', (e) => {
        if (e.key === 'token' || e.key === 'user') {
            syncToken();
        }
    });

    // Custom event listener for manual triggers from the app if needed
    window.addEventListener('JOBNINJA_SYNC_AUTH', () => {
        syncToken();
    });
})();
