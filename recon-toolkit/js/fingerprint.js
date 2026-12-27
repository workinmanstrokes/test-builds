// Guess the tech behind a domain from public DNS records and readable HTTP headers.
// These are clues, not proof: each finding says which record it came from.
import { parseV4, inV4 } from './ip.js';

const NS = [
  [/cloudflare\.com$/, 'Cloudflare DNS', 'dns'], [/awsdns/, 'Amazon Route 53', 'dns'], [/domaincontrol\.com$/, 'GoDaddy DNS', 'dns'],
  [/googledomains\.com$|ns-cloud-.*\.googledomains|google\.com$/, 'Google Cloud DNS', 'dns'], [/azure-dns\./, 'Azure DNS', 'dns'],
  [/nsone\.net$/, 'NS1', 'dns'], [/dnsimple/, 'DNSimple', 'dns'], [/digitalocean\.com$/, 'DigitalOcean DNS', 'dns'],
  [/vercel-dns\.com$/, 'Vercel DNS', 'dns'], [/netlify/, 'Netlify DNS', 'dns'], [/registrar-servers\.com$/, 'Namecheap DNS', 'dns'],
  [/ultradns/, 'UltraDNS', 'dns'], [/akam\.net$|akamaiedge|akamai/, 'Akamai DNS', 'dns'], [/dynect\.net$/, 'Oracle Dyn', 'dns'],
  [/wixdns\.net$/, 'Wix', 'host'], [/squarespacedns|squarespace/, 'Squarespace', 'host'], [/hostgator|bluehost|siteground|hostinger|dreamhost/, 'Shared web host', 'host'],
];
const MX = [
  [/google(mail)?\.com$|aspmx/, 'Google Workspace mail'], [/protection\.outlook\.com$|outlook\.com$/, 'Microsoft 365 mail'],
  [/zoho\./, 'Zoho Mail'], [/protonmail\.ch$|proton\.me$/, 'Proton Mail'], [/mimecast/, 'Mimecast'], [/pphosted\.com$/, 'Proofpoint'],
  [/messagingengine\.com$/, 'Fastmail'], [/secureserver\.net$/, 'GoDaddy mail'], [/amazonaws\.com$|amazonses/, 'Amazon SES'],
  [/barracudanetworks/, 'Barracuda'], [/mailgun\.org$/, 'Mailgun'], [/icloud\.com$/, 'iCloud Mail'], [/yandex/, 'Yandex Mail'],
];
const TXT = [
  [/^google-site-verification=/, 'Google Search Console'], [/^MS=ms\d+/i, 'Microsoft 365 tenant'], [/^facebook-domain-verification=/, 'Meta Business'],
  [/^apple-domain-verification=/, 'Apple'], [/^atlassian-domain-verification=/, 'Atlassian'], [/^stripe-verification=/, 'Stripe'],
  [/^docusign=/, 'DocuSign'], [/^adobe-idp-site-verification=/, 'Adobe'], [/^ZOOM_verify_/i, 'Zoom'], [/^slack-domain-verification=/, 'Slack'],
  [/^hubspot-developer-verification=|hubspot/i, 'HubSpot'], [/^globalsign-domain-verification=/, 'GlobalSign'], [/^dropbox-domain-verification=/, 'Dropbox'],
  [/^openai-domain-verification=/, 'OpenAI'], [/^anthropic-domain-verification/, 'Anthropic'], [/^miro-verification=/, 'Miro'],
  [/^notion-domain-verification/i, 'Notion'], [/^cisco-ci-domain-verification=/, 'Cisco Webex'], [/^onetrust-domain-verification=/, 'OneTrust'],
  [/^_?github-(pages-)?challenge|^github-verification/i, 'GitHub'], [/^shopify-verification|myshopify/i, 'Shopify'],
];
const SPF = [
  [/_spf\.google\.com/, 'Google Workspace (sends mail)'], [/spf\.protection\.outlook\.com/, 'Microsoft 365 (sends mail)'],
  [/sendgrid\.net/, 'SendGrid'], [/mailgun\.org/, 'Mailgun'], [/amazonses\.com/, 'Amazon SES'], [/servers\.mcsv\.net/, 'Mailchimp'],
  [/_spf\.salesforce\.com/, 'Salesforce'], [/mail\.zendesk\.com/, 'Zendesk'], [/spf\.mandrillapp\.com/, 'Mandrill'],
  [/_spf\.intercom\.io|intercom/, 'Intercom'], [/zoho/, 'Zoho'], [/sparkpostmail/, 'SparkPost'], [/postmarkapp/, 'Postmark'], [/hubspotemail/, 'HubSpot'],
  [/freshdesk/, 'Freshdesk'], [/helpscout/, 'Help Scout'], [/klaviyo/, 'Klaviyo'], [/spf\.brevo|sendinblue/, 'Brevo'],
];
const CNAME = [
  [/cloudfront\.net$/, 'Amazon CloudFront'], [/elb\.amazonaws\.com$/, 'AWS load balancer'], [/s3[.-].*amazonaws\.com$/, 'Amazon S3'],
  [/herokudns\.com$|herokuapp\.com$/, 'Heroku'], [/github\.io$/, 'GitHub Pages'], [/netlify\.(app|com)$/, 'Netlify'],
  [/vercel-dns\.com$|vercel\.app$|now\.sh$/, 'Vercel'], [/azurewebsites\.net$|azureedge\.net$|trafficmanager\.net$|azurefd\.net$/, 'Microsoft Azure'],
  [/myshopify\.com$|shopify/, 'Shopify'], [/wpengine\.com$/, 'WP Engine'], [/fastly\.net$|fastlylb/, 'Fastly'],
  [/edgekey\.net$|edgesuite\.net$|akamaiedge\.net$/, 'Akamai'], [/squarespace\.com$/, 'Squarespace'], [/wixdns\.net$|wix\.com$/, 'Wix'],
  [/ghs\.googlehosted\.com$|googlehosted/, 'Google hosted'], [/pages\.dev$/, 'Cloudflare Pages'], [/webflow\.io$|proxy-ssl\.webflow\.com$/, 'Webflow'],
  [/zendesk\.com$/, 'Zendesk'], [/hubspot/, 'HubSpot'], [/firebaseapp\.com$|web\.app$/, 'Firebase Hosting'], [/fly\.dev$/, 'Fly.io'],
  [/render\.com$|onrender\.com$/, 'Render'], [/b-cdn\.net$/, 'Bunny CDN'], [/cdn77/, 'CDN77'], [/incapdns\.net$/, 'Imperva'],
];
const CF_V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20',
  '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const IPS = [
  [n => CF_V4.some(c => inV4(n, c)), 'Cloudflare proxy (hides the real server)'],
  [n => ['185.199.108.0/22'].some(c => inV4(n, c)), 'GitHub Pages'],
  [n => inV4(n, '76.76.21.0/24'), 'Vercel'],
  [n => inV4(n, '75.2.60.5/32') || inV4(n, '99.83.190.102/32'), 'Netlify load balancer'],
  [n => inV4(n, '151.101.0.0/16'), 'Fastly'],
  [n => inV4(n, '199.36.158.100/32'), 'Firebase Hosting'],
  [n => inV4(n, '23.227.38.0/23'), 'Shopify'],
  [n => inV4(n, '198.185.159.0/24') || inV4(n, '198.49.23.0/24'), 'Squarespace'],
];

const HDR = [
  ['server', v => v, 'Web server'], ['x-powered-by', v => v, 'Runtime'], ['cf-ray', () => 'Cloudflare', 'CDN'],
  ['x-vercel-id', () => 'Vercel', 'Host'], ['x-nf-request-id', () => 'Netlify', 'Host'], ['x-amz-cf-id', () => 'Amazon CloudFront', 'CDN'],
  ['x-served-by', v => /cache-/.test(v) ? 'Fastly' : v, 'CDN'], ['x-github-request-id', () => 'GitHub', 'Host'],
  ['x-shopify-stage', () => 'Shopify', 'Platform'], ['x-wix-request-id', () => 'Wix', 'Platform'], ['x-drupal-cache', () => 'Drupal', 'CMS'],
  ['x-generator', v => v, 'Generator'], ['x-aspnet-version', v => `ASP.NET ${v}`, 'Runtime'], ['x-litespeed-cache', () => 'LiteSpeed', 'Web server'],
  ['fly-request-id', () => 'Fly.io', 'Host'], ['x-render-origin-server', () => 'Render', 'Host'], ['x-firebase-hosting', () => 'Firebase', 'Host'],
  ['x-akamai-transformed', () => 'Akamai', 'CDN'], ['x-azure-ref', () => 'Azure Front Door', 'CDN'], ['x-cache', v => /cloudfront/i.test(v) ? 'Amazon CloudFront' : null, 'CDN'],
];
export const SEC_HEADERS = [
  ['strict-transport-security', 'HSTS', 'Forces https on return visits'],
  ['content-security-policy', 'CSP', 'Limits where scripts can load from'],
  ['x-frame-options', 'Frame options', 'Stops clickjacking in iframes'],
  ['x-content-type-options', 'No-sniff', 'Stops MIME type guessing'],
  ['referrer-policy', 'Referrer policy', 'Controls what the Referer header leaks'],
  ['permissions-policy', 'Permissions policy', 'Locks down camera, mic and the like'],
];

const add = (out, label, why, cat) => { if (!out.some(f => f.label === label)) out.push({ label, why, cat }); };
const match = (list, s) => list.find(([re]) => re.test(s));

export function fromDNS({ ns = [], mx = [], txt = [], cname = [], a = [] }) {
  const out = [];
  for (const n of ns) { const m = match(NS, n); if (m) add(out, m[1], `NS ${n}`, m[2] === 'host' ? 'Hosting' : 'DNS'); }
  for (const n of mx) { const host = n.split(/\s+/).pop(); const m = match(MX, host); if (m) add(out, m[1], `MX ${host}`, 'Email'); }
  for (const t of txt) {
    const m = match(TXT, t); if (m) add(out, m[1], `TXT ${t.slice(0, 40)}${t.length > 40 ? '…' : ''}`, 'Services');
    if (/^v=spf1/i.test(t)) for (const [re, label] of SPF) if (re.test(t)) add(out, label, 'SPF include', 'Email');
  }
  for (const c of cname) { const m = match(CNAME, c); if (m) add(out, m[1], `CNAME ${c}`, 'Hosting'); }
  for (const ip of a) { const n = parseV4(ip); if (n == null) continue; const m = IPS.find(([f]) => f(n)); if (m) add(out, m[1], `A ${ip}`, 'Hosting'); }
  return out;
}
export function fromHeaders(pairs) {
  const out = []; const map = Object.fromEntries(pairs);
  for (const [k, f, cat] of HDR) if (map[k]) { const v = f(map[k]); if (v) add(out, v, `${k} header`, cat); }
  return out;
}

// SPF / DMARC quick grades. Plain words, not a security audit.
export function gradeSPF(txt) {
  const spf = txt.filter(t => /^v=spf1/i.test(t));
  if (!spf.length) return { level: 'bad', text: 'No SPF record. Anyone can claim to send mail as this domain.' };
  if (spf.length > 1) return { level: 'warn', text: 'More than one SPF record. Receivers treat that as broken.', raw: spf.join('\n') };
  const r = spf[0]; const lookups = (r.match(/\b(include|a|mx|ptr|exists|redirect)[:=]/gi) || []).length;
  let lvl = 'good', text = 'Hard fail (-all) for unknown senders.';
  if (/\+all/.test(r)) { lvl = 'bad'; text = '+all lets every server on the internet send as this domain.'; }
  else if (/\?all/.test(r)) { lvl = 'warn'; text = 'Neutral (?all): unknown senders are not rejected.'; }
  else if (/~all/.test(r)) { lvl = 'ok'; text = 'Soft fail (~all): unknown senders are flagged, usually not rejected.'; }
  else if (!/-all|redirect=/.test(r)) { lvl = 'warn'; text = 'No "all" rule at the end.'; }
  if (lookups > 10) { lvl = 'warn'; text += ` About ${lookups} DNS lookups, over the limit of 10.`; }
  return { level: lvl, text, raw: r };
}
export function gradeDMARC(txt) {
  const d = txt.find(t => /^v=DMARC1/i.test(t));
  if (!d) return { level: 'bad', text: 'No DMARC record, so spoofed mail is not blocked by policy.' };
  const tag = k => (d.match(new RegExp(`(?:^|;)\\s*${k}=([^;]+)`, 'i')) || [])[1]?.trim();
  const p = (tag('p') || 'none').toLowerCase(), pct = tag('pct'), rua = tag('rua');
  const level = p === 'reject' ? 'good' : p === 'quarantine' ? 'ok' : 'warn';
  const text = { reject: 'p=reject: spoofed mail gets rejected.', quarantine: 'p=quarantine: spoofed mail goes to spam.', none: 'p=none: monitoring only, spoofed mail still lands.' }[p] || `p=${p}`;
  return { level, text: text + (pct && pct !== '100' ? ` Applies to ${pct}% of mail.` : '') + (rua ? ' Sends aggregate reports.' : ''), raw: d };
}
