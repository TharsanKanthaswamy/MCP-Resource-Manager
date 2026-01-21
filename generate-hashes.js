import bcrypt from 'bcryptjs';

const password = 'changeme123';

// Generate 4 different hashes (each will be unique due to salt)
console.log('Generating bcrypt hashes for password: changeme123\n');

for (let i = 1; i <= 4; i++) {
    const hash = bcrypt.hashSync(password, 10);
    console.log(`Hash ${i}: ${hash}`);
}

console.log('\nAll hashes generated successfully!');
