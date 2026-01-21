import fetch from 'node-fetch';

const FGA_API_URL = 'http://localhost:8080';

async function setup() {
    console.log('🔄 Setting up OpenFGA...');

    try {
        // 1. Create Store
        console.log('1. Creating Store...');
        const createStoreRes = await fetch(`${FGA_API_URL}/stores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'mcp-store' })
        });

        if (!createStoreRes.ok) throw new Error(await createStoreRes.text());
        const storeData = await createStoreRes.json();
        const storeId = storeData.id;
        console.log(`   ✅ Store ID: ${storeId}`);

        // 2. Write Authorization Model
        console.log('2. Writing Authorization Model...');
        const typeDefinitions = [
            { type: 'user', relations: {} },
            {
                type: 'resource',
                relations: {
                    owner: { this: {} },
                    editor: { this: {} },
                    viewer: { this: {} }
                }
            }
        ];

        const writeModelRes = await fetch(`${FGA_API_URL}/stores/${storeId}/authorization-models`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                type_definitions: typeDefinitions,
                schema_version: '1.1'
            })
        });

        if (!writeModelRes.ok) throw new Error(await writeModelRes.text());
        const modelData = await writeModelRes.json();
        const modelId = modelData.authorization_model_id;
        console.log(`   ✅ Model ID: ${modelId}`);

        console.log('\n✅ Setup Complete!');
        console.log(`FGA_STORE_ID=${storeId}`);
        console.log(`FGA_MODEL_ID=${modelId}`);

    } catch (error) {
        console.error('❌ Setup failed:', error);
    }
}

setup();
