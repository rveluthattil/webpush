self.addEventListener('push', event => {
    const data = event.data ? event.data.json() : {};

    const title = data.title || 'New Notification';
    const options = {
        body: data.body || '',
        data: data.customData || {} // Attach custom data to the notification itself
    };

    // 1. Show the OS-level notification
    const showNotificationPromise = self.registration.showNotification(title, options);

    // 2. Find any open tabs of this web app and pass the data directly to the page
    const sendToOpenTabsPromise = self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
    }).then(windowClients => {
        windowClients.forEach(client => {
            client.postMessage({
                type: 'PUSH_RECEIVED',
                payload: data
            });
        });
    });

    // Keep the service worker alive until both tasks finish
    event.waitUntil(Promise.all([showNotificationPromise, sendToOpenTabsPromise]));
});

// Handle clicking the OS notification: focus an existing tab if open, otherwise open a new one
self.addEventListener('notificationclick', event => {
    event.notification.close();

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
        // If a tab is already open, focus it
        for (const client of windowClients) {
            if ('focus' in client) {
                return client.focus();
            }
        }
        // Otherwise open a new window
        if (self.clients.openWindow) {
            return self.clients.openWindow('/');
        }
    })
  );
});
