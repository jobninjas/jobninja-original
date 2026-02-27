/**
 * JobNinja AI - Popup Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
    const rescanBtn = document.getElementById('re-scan');
    const authStatus = document.getElementById('status-auth');

    // Check token status
    const { auth_token } = await chrome.storage.local.get('auth_token');
    if (auth_token) {
        authStatus.innerText = 'Authenticated';
        authStatus.style.color = '#10b981';
    } else {
        authStatus.innerText = 'Not Logged In';
        authStatus.style.color = '#ef4444';
    }

    rescanBtn.onclick = async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
                // Trigger a scan in the content script context
                window.dispatchEvent(new CustomEvent('JOBNINJA_RESCAN'));
            }
        });
    };
});
