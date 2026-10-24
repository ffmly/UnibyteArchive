import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

export function hasFirebaseAdminConfig() {
    return Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY && !process.env.FIREBASE_PRIVATE_KEY.includes('PASTE_KEY_HERE'));
}

function initializeAdmin() {
    if (getApps().length) return getApps()[0];

    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;

    if (!hasFirebaseAdminConfig() || !projectId || !clientEmail || !privateKey) {
        throw new Error('Missing Firebase Admin environment variables. See .env.example.');
    }

    return initializeApp({
        credential: cert({
            projectId,
            clientEmail,
            privateKey,
        }),
    });
}

export function getAdminDb() {
    initializeAdmin();
    return getFirestore();
}

export function getAdminAuth() {
    initializeAdmin();
    return getAuth();
}

export { FieldValue };
