const fs = require('fs');
const path = 'C:/Users/hasu/Downloads/markDown1782633232523.md';
let content = fs.readFileSync(path, 'utf8');

const ids = ['chat-ui-diary', 'chat-ui-environment', 'chat-ui-user-status', 'chat-ui-npc-status', 'chat-ui-memory'];
let idx = 0;

content = content.replace(/id="chat-ui-diary"/g, () => {
  const replacement = 'id="' + ids[idx++] + '"';
  return replacement;
});

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed ' + idx + ' IDs:', ids.slice(0, idx));

// Verify
const allIds = content.match(/id="chat-ui-[^"]+"/g);
console.log('Result:', allIds);