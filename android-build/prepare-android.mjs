import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const capBin = path.resolve(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');
const androidDir = path.resolve(root, 'android');

function runCap(args) {
  const res = spawnSync(process.execPath, [capBin, ...args], {
    stdio: 'inherit',
    cwd: root,
  });
  if (res.error) {
    console.error(res.error);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

if (!fs.existsSync(androidDir)) {
  runCap(['add', 'android']);
}

runCap(['sync', 'android']);

// Apply Sayfa brand icons & adaptive launcher background color
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const squareIcon = path.resolve(root, 'public', 'pwa-512x512.png');
const maskableIcon = path.resolve(root, 'public', 'pwa-maskable-512x512.png');

const mipmapDensities = [
  'mipmap-mdpi',
  'mipmap-hdpi',
  'mipmap-xhdpi',
  'mipmap-xxhdpi',
  'mipmap-xxxhdpi',
];

for (const density of mipmapDensities) {
  const dir = path.join(resDir, density);
  if (!fs.existsSync(dir)) continue;

  if (fs.existsSync(squareIcon)) {
    fs.copyFileSync(squareIcon, path.join(dir, 'ic_launcher.png'));
    fs.copyFileSync(squareIcon, path.join(dir, 'ic_launcher_round.png'));
  }
  if (fs.existsSync(maskableIcon)) {
    fs.copyFileSync(maskableIcon, path.join(dir, 'ic_launcher_foreground.png'));
  }
}

const bgXmlPath = path.join(resDir, 'values', 'ic_launcher_background.xml');
fs.mkdirSync(path.dirname(bgXmlPath), { recursive: true });
fs.writeFileSync(
  bgXmlPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#2563EB</color>
</resources>
`,
  'utf8'
);

// Replace any adaptive foreground xml that might conflict with PNG
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
if (fs.existsSync(anydpiDir)) {
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');
}

console.log('Android Capacitor project prepared with Sayfa icons.');
