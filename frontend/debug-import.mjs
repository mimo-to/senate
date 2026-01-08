import * as P from 'react-resizable-panels';
console.log('Exports:', Object.keys(P));
try {
  const { PanelGroup } = P;
  console.log('PanelGroup:', PanelGroup);
} catch (e) {
  console.log('Error accessing PanelGroup');
}
