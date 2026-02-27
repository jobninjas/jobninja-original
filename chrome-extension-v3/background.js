/**
 * JobNinja AI - Background Service Worker
 */

const API_BASE_URL = 'http://localhost:8000/api';

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'ANALYZE_QUESTION') {
        handleAnalyze(request.payload, sendResponse);
        return true; // Keep channel open for async response
    }

    if (request.type === 'STORE_CORRECTION') {
        handlePost('/store-correction', request.payload, sendResponse);
        return true;
    }

    if (request.type === 'SYNC_AUTH_TOKEN') {
        chrome.storage.local.set({ auth_token: request.token }, () => {
            console.log('[JobNinja] Auth token synced.');
            sendResponse({ success: true });
        });
        return true;
    }
});

async function handleAnalyze(payload, sendResponse) {
    try {
        const { auth_token } = await chrome.storage.local.get('auth_token');

        const response = await fetch(`${API_BASE_URL}/analyze-question`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(auth_token && { 'token': auth_token })
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) throw new Error(`API error: ${response.statusText}`);

        const data = await response.json();
        sendResponse({ success: true, data });
    } catch (error) {
        console.error('[JobNinja] Analysis failed:', error);
        sendResponse({ success: false, error: error.message });
    }
}

async function handlePost(endpoint, payload, sendResponse) {
    try {
        const { auth_token } = await chrome.storage.local.get('auth_token');
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(auth_token && { 'token': auth_token })
            },
            body: JSON.stringify(payload)
        });
        const data = await response.json();
        sendResponse({ success: true, data });
    } catch (error) {
        sendResponse({ success: false, error: error.message });
    }
}
