const urlBase4ToInt8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
};

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', event => {
        if (event.data && event.data.type === "PUSH_RECEIVED") {
            const payload = event.data.payload;
            const feed = document.getElementById('live-feed');

            if (feed.querySelector('em')) {
                feed.innerHTML = '';
            }

            const item = document.createElement('div');
            item.style.borderBottom = '1px solid #ddd';
            item.style.padding = '0.5rem 0';
            item.innerHTML = `
                <strong>${payload.title}</strong>: ${payload.body}
                <br><small style="color: #666;">Payload Data: ${JSON.stringify(payload.customData)}</small>
            `;
            feed.prepend(item);
        }
    });
}

document.getElementById('subscribe-btn').addEventListener('click', async() => {
    const userId = document.getElementById('current-user-id').value.trim();
    if (!userId) {
        return alert("Please enter a user id first");
    }
    if (window.isSecureContext === false) {
        return alert('Push notifications require HTTPS or localhost.');
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return alert('Push notifications are not supported by browser');
    }

    try {
        const registration = await navigator.serviceWorker.register('/sw.js');
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            return alert('Permission denied.');
        }

        const keyResponse = await fetch('/vapid-public-key');
        if (!keyResponse.ok) {
            throw new Error('Unable to retrieve the VAPID public key.');
        }
        const { publicKey } = await keyResponse.json();

        const subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase4ToInt8Array(publicKey)
        });

        const res = await fetch('/subscribe', {
            method: 'POST',
            body: JSON.stringify({ userId, subscription }),
            headers: { 'Content-Type': 'application/json' }
        });

        const result = await res.json();
        alert(result.message);
    } catch (error) {
        console.error('Subscription failed: ', error);
        alert(`Subscription failed: ${error.message}`);
    }

});

document.getElementById('trigger-btn').addEventListener('click', async () => {
    const targetUserId = document.getElementById('target-user-id').value.trim();
    const body = document.getElementById('message-text').value.trim();

    try {
        const res = await fetch('/send-notification', {
            method: 'POST',
            body: JSON.stringify({
                targetUserId,
                title: `Alert for ${targetUserId}`,
                body,
                customData: {
                    orderId: 402,
                    status: 'SHIPPED',
                    receivedAt: new Date().toLocaleTimeString()
                }
            }),
            headers: { 'Content-Type': 'application/json' }
        });

        const responseText = await res.text();
        let result;
        try {
            result = JSON.parse(responseText);
        } catch {
            throw new Error(`Server returned a non-JSON response (${res.status}).`);
        }

        if (!res.ok) {
            throw new Error(result.error || `Request failed (${res.status}).`);
        }

        alert(result.message);
    } catch (error) {
        console.error('Sending notification failed:', error);
        alert(`Error: ${error.message}`);
    }
});