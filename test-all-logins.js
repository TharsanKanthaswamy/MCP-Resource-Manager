import bcrypt from 'bcryptjs';
import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({
    host: 'localhost',
    port: 5432,
    database: 'mcp_resources',
    user: 'postgres',
    password: 'password'
});

async function testLogins() {
    const testPassword = 'changeme123';

    console.log('Testing all user logins with password: changeme123\n');

    const result = await pool.query('SELECT user_id, email, password_hash FROM users');

    for (const user of result.rows) {
        const isValid = bcrypt.compareSync(testPassword, user.password_hash);
        const status = isValid ? '✅ WORKS' : '❌ FAILS';
        console.log(`${status} - ${user.email}`);
    }

    await pool.end();
    console.log('\nTest complete!');
}

testLogins().catch(console.error);
