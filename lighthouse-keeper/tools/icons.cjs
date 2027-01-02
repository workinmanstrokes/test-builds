const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const svg = fs.readFileSync(__dirname + '/../icons/icon.svg', 'utf8');
  const shot = async (size, pad, file) => {
    await p.setViewportSize({ width: size, height: size });
    const inner = Math.round(size * (1 - pad * 2));
    await p.setContent(`<html><body style="margin:0;background:#0a1a31;display:grid;place-items:center;width:${size}px;height:${size}px;overflow:hidden">${svg.replace('<svg ', `<svg width="${pad ? size : inner}" height="${pad ? size : inner}" `)}</body></html>`);
    await p.screenshot({ path: __dirname + '/../icons/' + file });
  };
  await shot(192, 0, 'icon-192.png');
  await shot(512, 0, 'icon-512.png');
  await shot(180, 0, 'apple-touch-icon.png');
  // maskable: full bleed sea, art scaled into the safe circle
  await p.setViewportSize({ width: 512, height: 512 });
  await p.setContent(`<html><body style="margin:0;width:512px;height:512px;background:linear-gradient(#0a1a31,#123459 60%,#1b4a6e);display:grid;place-items:center;overflow:hidden">${svg.replace('<svg ', '<svg width="410" height="410" style="border-radius:60px" ')}</body></html>`);
  await p.screenshot({ path: __dirname + '/../icons/icon-maskable-512.png' });
  await b.close();
})();
