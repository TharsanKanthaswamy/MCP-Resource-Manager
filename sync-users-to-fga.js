import dotenv from 'dotenv';
import pg from 'pg';
const { Pool } = pg;

// Load env
dotenv.config();

const pool = new Pool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

const FGA_API_URL = process.env.FGA_API_URL || 'http://localhost:8080';
const FGA_STORE_ID = process.env.FGA_STORE_ID;

if (!FGA_STORE_ID) {
    console.error('❌ FGA_STORE_ID not found in .env');
    process.exit(1);
}

// Config
const allResourceTypes = ['file', 'appointment', 'project', 'expense', 'task', 'customer'];
const roleToRelation = {
    'viewer': 'viewer',
    'editor': 'editor',
    'admin': 'owner'
};

async function sync() {
    console.log('🔄 Syncing users to OpenFGA...');

    try {
        // 1. Get users
        const res = await pool.query('SELECT user_id, role, username FROM users');
        const users = res.rows;
        console.log(`📊 Found ${users.length} users in database.`);

        // 2. Process each
        for (const user of users) {
            // Map role
            const relation = roleToRelation[user.role] || user.role;
            const resourceTypes = user.role === 'viewer' ? [] : allResourceTypes;

            console.log(`👤 Syncing ${user.username} (${user.role}) -> ${relation}`);

            // Prepare writes
            const writes = resourceTypes.map(type => ({
                user: user.user_id,
                relation: relation,
                object: `resource:${type}_*`
            }));

            if (writes.length > 0) {
                const fgaRes = await fetch(`${FGA_API_URL}/stores/${FGA_STORE_ID}/write`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ writes: { tuple_keys: writes } })
                });

                if (fgaRes.ok) {
                    console.log(`   ✅ Wrote ${writes.length} permission tuples`);
                } else {
                    const errText = await fgaRes.text();
                    // Ignore "duplicate tuple" errors
                    if (errText.includes('write_failed_due_to_invalid_input')) {
                        console.log(`   ⚠️  Permissions already exist (skipped)`);
                    } else {
                        console.error(`   ❌ Failed: ${errText}`);
                    }
                }
            } else {
                console.log(`   ℹ️  Viewer role (no wildcard permissions needed)`);
            }
        }

        console.log('\n✅ Sync complete!');
    } catch (err) {
        console.error('❌ Sync failed:', err);
    } finally {
        await pool.end();
    }
}

sync();
