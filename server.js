const express = require('express');
const webpush = require('web-push');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'env') });

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// const publicVapidKey = 'BHMxbsI07lGOetRN6NUfg5cUrYcXa8eOhNFTa9tHE1GgKvpXRGyFOKYuDnXF6pUc-rpEbjw0o2cGg3JJbIobX-E';
// const privateVapidKey = 'vfUIt1dbaFtVB4AYJXPyGBnbZW8MfyQC7oUjGUL7ZL8';

webpush.setVapidDetails(
    'mailto:shirley.matthaeus@gmail.com',
    process.env.PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
);

const userSubscriptions = new Map();

app.get('/vapid-public-key', (req, res) => {
    res.json({ publicKey: process.env.PUBLIC_VAPID_PUBLIC_KEY });
});

app.post('/subscribe', (req, res) => {
    const { userId, subscription } = req.body;
    if (!userId || !subscription) {
        return res.status(400).json({ error: 'userId and subscription are required.'})
    }
    const existing = userSubscriptions.get(userId) || [];
    const filtered = existing.filter((sub) => sub.endpoint !== subscription.endpoint);
    filtered.push(subscription);

    userSubscriptions.set(userId, filtered);
    console.log(`Saved subscription for user: ${userId}`);
    res.status(201).json({ message: `Subscribed as user: ${userId}`});
});

app.post('/send-notification', async (req, res) => {
    const { targetUserId, title, body, customData } = req.body;
    const subscriptions = userSubscriptions.get(targetUserId);

    if (!subscriptions || subscriptions.length === 0) {
        return res.status(400).json({ error: `No active subscriptions found for user: ${targetUserId}`});
    }

    const payload = JSON.stringify({
        title: title || 'Direct message',
        body: body || 'You have a new message',
        customData: customData || { timestamp: new Date().toLocaleDateString() }
    });

    const validSubscriptions = [];
    const promises = subscriptions.map(sub => 
        webpush.sendNotification(sub, payload)
        .then( () => validSubscriptions.push(sub))
        .catch(err => {
            console.error(`Removing expired subscription for ${targetUserId}`, err.statusCode);
        })
    );

    await Promise.all(promises);
    userSubscriptions.set(targetUserId, validSubscriptions);
    res.status(200).json({ message: `Sent to ${targetUserId}`});
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on port http://localhost:${PORT}`));