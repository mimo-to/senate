import axios from 'axios';

const BASE_URL = 'http://localhost:3001/api';

async function verify() {
    console.log('--- STARTING VERIFICATION ---');

    // 1. Test Models Endpoint (No Auth)
    try {
        console.log('1. Testing /models without Key...');
        await axios.post(`${BASE_URL}/models`, { provider: 'openai' });
        console.error('FAIL: Should have failed 401');
    } catch (e: any) {
        if (e.response?.status === 401) console.log('PASS: Got 401 as expected for missing key.');
        else console.error('FAIL:', e.message);
    }

    // 2. Test Models Endpoint (Invalid Key - Expect Adapter Error)
    try {
        console.log('2. Testing /models with Invalid Key...');
        await axios.post(`${BASE_URL}/models`, { provider: 'openai' }, {
            headers: { 'Authorization': 'Bearer sk-invalid-key' }
        });
        // Note: OpenAI Adapter calls /models. With invalid key, OpenAI API returns 401. 
        // Adapter catches and throws UNAUTHORIZED.
        console.error('FAIL: Should have failed 401/400 from adapter');
    } catch (e: any) {
        if (e.response?.data?.error?.code === 'UNAUTHORIZED') {
            console.log('PASS: Got Standardized UNAUTHORIZED Error from Adapter.');
        } else {
            // Depending on how strict the getModels validation is. I implemented it to just return static list?
            // Ah, I implemented: 
            // await axios.get('.../models')... catch... handleError... return [] unreachable?
            // Actually my code in OpenAIProvider.getModels:
            // try { await ... } catch (error) { this.handleError(error); return []; }
            // handleError throws. So it should propagate to index.ts catch block -> 400.
            console.log('RECEIVED:', e.response?.data);
            if (e.response?.status === 400 && e.response?.data?.error?.code === 'UNAUTHORIZED') {
                console.log('PASS: Adapter validated key via OpenAI API and returned standard error.');
            } else {
                console.error('FAIL: Unexpected error format.', e.response?.data);
            }
        }
    }

    // 3. Test Provider Guard (Invalid Provider)
    try {
        console.log('3. Testing Invalid Provider...');
        await axios.post(`${BASE_URL}/models`, { provider: 'claude' }, {
            headers: { 'Authorization': 'Bearer sk-dummy' }
        });
        console.error('FAIL: Should have failed');
    } catch (e: any) {
        // Index.ts: if (!provider) || catch -> getProvider throws INVALID_PROVIDER
        if (e.response?.data?.error?.code === 'INVALID_PROVIDER') {
            console.log('PASS: Got INVALID_PROVIDER error.');
        } else {
            console.error('FAIL:', e.response?.data);
        }
    }

    console.log('--- VERIFICATION COMPLETE ---');
}

verify();
