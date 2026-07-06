const fs = require('fs');
let code = fs.readFileSync('src/components/SwarmLiveView.tsx', 'utf8');
code = code.replace(
/let clean = response\.trim\(\);\s*if \(clean\.startsWith\('```json'\)\) clean = clean\.slice\(7\);\s*if \(clean\.startsWith\('```'\)\) clean = clean\.slice\(3\);\s*if \(clean\.endsWith\('```'\)\) clean = clean\.slice\(0, -3\);/,
`let clean = response.trim();
          const jsonBlockMatch = clean.match(/\\x60\\x60\\x60(?:json)?\\s*([\\s\\S]*?)\\s*\\x60\\x60\\x60/);
          if (jsonBlockMatch) {
            clean = jsonBlockMatch[1];
          }`
);
fs.writeFileSync('src/components/SwarmLiveView.tsx', code);
