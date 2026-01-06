
const pkg = require('react-resizable-panels');
console.log('Exports:', Object.keys(pkg));
try {
  const PanelGroup = require('react-resizable-panels').PanelGroup;
  console.log('PanelGroup:', PanelGroup ? 'Found' : 'Missing');
} catch (e) {
  console.log('Error:', e.message);
}
