/**
 * Seed script: uploads existing exams.json data to Firebase Firestore.
 * Run with: node scripts/seed-firestore.js
 */

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Load .env.local manually
const envPath = path.join(__dirname, '..', '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
envContent.split('\n').forEach(line => {
    const [key, ...rest] = line.split('=');
    if (key && rest.length) {
        process.env[key.trim()] = rest.join('=').trim().replace(/^"|"$/g, '');
    }
});

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        }),
    });
}

const db = admin.firestore();

async function seed() {
    const dataPath = path.join(__dirname, '..', 'src', 'data', 'exams.json');
    const raw = fs.readFileSync(dataPath, 'utf8');
    const exams = JSON.parse(raw);

    console.log(`Seeding ${exams.length} modules to Firestore...`);

    // Check if already seeded
    const existing = await db.collection('exams').limit(1).get();
    if (!existing.empty) {
        console.log('⚠️  Firestore "exams" collection already has data. Skipping to avoid duplicates.');
        console.log('   Delete the collection in Firebase Console first if you want to re-seed.');
        process.exit(0);
    }

    const batch = db.batch();
    exams.forEach((item, i) => {
        const ref = db.collection('exams').doc();
        batch.set(ref, { ...item, createdAt: i });
    });

    await batch.commit();
    console.log(`✅ Successfully seeded ${exams.length} modules to Firestore!`);
    process.exit(0);
}

seed().catch(err => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
});
