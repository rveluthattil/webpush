const express = require('express');
const path = require('path');
const { Redis } = require('@upstash/redis');
require('dotenv').config({ path: path.join(__dirname, 'env') });

async function startServer() {
    const webpush = await import('web-push');
    const app = express();
    app.use(express.json());
    app.use(express.static(path.join(__dirname, 'public')));

    const redis = new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN
    });

    webpush.setVapidDetails(
        'mailto:shirley.matthaeus@gmail.com',
        process.env.PUBLIC_VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY,
    );

    app.get('/vapid-public-key', (req, res) => {
        res.json({ publicKey: process.env.PUBLIC_VAPID_PUBLIC_KEY });
    });

    app.post('/subscribe', async (req, res) => {
        const { userId, subscription } = req.body;
        if (!userId || !subscription) {
            return res.status(400).json({ error: 'userId and subscription are required.'})
        }
        const key = `subs:${userId}`;
        const existing = (await redis.get(key)) || [];

        const filtered = existing.filter((sub) => sub.endpoint !== subscription.endpoint);
        filtered.push(subscription);

        await redis.set(key, filtered);
        console.log(`Saved subscription for user: ${userId}`);
        res.status(201).json({ message: `Subscribed as user: ${userId}`});
    });

    app.post('/send-notification', async (req, res) => {
        const { targetUserId, title, body, customData } = req.body;

        const key = `subs:${targetUserId}`;
        const subscriptions = await redis.get(key);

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
            .then(() => validSubscriptions.push(sub))
            .catch(err => {
                console.error(`Removing expired subscription for ${targetUserId}`, err.statusCode);
            })
        );

        await Promise.all(promises);
        await redis.set(key, validSubscriptions);
        res.status(200).json({ message: `Sent to ${targetUserId}`});
    });

    const PORT = 3000;
    app.listen(PORT, () => console.log(`Server running on port http://localhost:${PORT}`));
}

startServer().catch(error => {
    console.error('Unable to start server:', error);
    process.exitCode = 1;
});