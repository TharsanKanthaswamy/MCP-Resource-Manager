import { generateToken } from './dist/auth/jwt.js';

const user = {
    userId: 'user:tharsan',
    email: 'tharsan@example.com',
    role: 'admin'
};

const token = generateToken(user);
console.log('Generated Token for Tharsan (admin):', token.substring(0, 15) + '...');

async function testCreate() {
    // We'll try to simulate a user message to the chat API which handles creation logic
    // Or if there is a direct endpoint, we'd use that. 
    // Based on project structure, requests usually go through MCPHandler directly or via Chat.
    // Let's try hitting the /api/chat endpoint which uses MCPHandler.

    console.log('\n🔄 Sending "create file" request to /api/chat...');

    try {
        const response = await fetch('http://localhost:3002/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Cookie': `auth_token=${token}`
            },
            body: JSON.stringify({
                userId: 'user:tharsan',
                message: "Create a new file called debug_test.txt with content 'This is a test'"
            })
        });

        console.log(`Response Status: ${response.status}`);
        const text = await response.text();
        console.log('Response Body:', text);

    } catch (error) {
        console.error('❌ Connection failed:', error);
    }
}

testCreate();
