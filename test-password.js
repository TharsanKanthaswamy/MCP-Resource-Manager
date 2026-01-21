import bcrypt from 'bcryptjs';

const password = 'changeme123';
const hash = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

console.log('Testing password verification...');
console.log('Password:', password);
console.log('Hash:', hash);

const isValid = bcrypt.compareSync(password, hash);
console.log('Match:', isValid);

if (isValid) {
    console.log('✅ Password verification WORKS!');
} else {
    console.log('❌ Password verification FAILED!');
    console.log('Generating new hash for testing...');
    const newHash = bcrypt.hashSync(password, 10);
    console.log('New hash:', newHash);
    const testNew = bcrypt.compareSync(password, newHash);
    console.log('New hash works:', testNew);
}
