const http = require('http');

console.log('Testing Mock Provider Endpoint...');

const data = JSON.stringify({
  provider: 'mock'
});

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/api/models',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, (res) => {
  console.log(`STATUS: ${res.statusCode}`);
  console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
  
  let body = '';
  res.on('data', (chunk) => body += chunk);
  res.on('end', () => {
    console.log('BODY:');
    console.log(body);
    if (res.statusCode === 200 && body.startsWith('{')) {
        console.log('SUCCESS: Valid JSON received.');
        process.exit(0);
    } else {
        console.error('FAILURE: Unexpected response.');
        process.exit(1);
    }
  });
});

req.on('error', (e) => {
  console.error(`problem with request: ${e.message}`);
  process.exit(1);
});

req.write(data);
req.end();
