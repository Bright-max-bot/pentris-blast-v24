//# 26-matchmaking.js - 6-digit matchmaking over the signalling relay
/* ---------- 6-digit matchmaking ----------
   The host publishes its connection offer to a public message topic named after the code;
   the friend reads it, replies on the same topic, and from then on the phones talk directly.
   Only this short handshake touches the internet. */
const SIGNAL = { base: 'https://ntfy.sh', since: '10m', es: null, expiry: 0 };
const topicFor = code => 'pentrisblast-v1-' + code;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function sigClose() { if (SIGNAL.es) { SIGNAL.es.close(); SIGNAL.es = null; } clearTimeout(SIGNAL.expiry); }
function sigOpen(code, onText) {
  sigClose();
  return new Promise((resolve, reject) => {
    const seen = new Set(), es = new EventSource(SIGNAL.base + '/' + topicFor(code) + '/sse?since=' + SIGNAL.since);
    SIGNAL.es = es;
    const timer = setTimeout(() => reject(new Error('no connection to matchmaking')), 7000);
    es.onopen = () => { clearTimeout(timer); resolve(); };
    es.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d.event !== 'message' || seen.has(d.id)) return;
        seen.add(d.id); onText(String(d.message || ''));
      } catch (err) { /* ignore keepalives and malformed events */ }
    };
  });
}
async function sigPublish(code, text) {
  const r = await fetch(SIGNAL.base + '/' + topicFor(code), { method: 'POST', body: text });
  if (!r.ok) throw new Error('publish failed');
}
function watchConnection(statusId) {
  clearTimeout(connTimer);
  connTimer = setTimeout(() => { if (!net.open) vsStatus(statusId, 'Could not connect. Check the relay service, internet, and pairing code, then try again.', true); }, 15000);
}
async function vsHostPin() {
  initAudio(); mp.role = 'host'; showVsView('hostnum');
  $('hostPin').textContent = '------'; vsStatus('pinStatus', 'Creating your code...');
  try {
    const pc = await newPeer();
    bindChannel(pc.createDataChannel('pb', { ordered: true }));
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc, 8000);
    const offer = await packCode({ t: 'o', s: pc.localDescription.sdp });
    const code = String(100000 + (Math.random() * 900000 | 0)); net.code = code;
    await sigOpen(code, async text => {
      if (text.charAt(0) !== 'A' || net.pc !== pc || pc.remoteDescription) return;
      try {
        const msg = await unpackCode(text.slice(2));
        if (msg.t !== 'a') return;
        await pc.setRemoteDescription({ type: 'answer', sdp: msg.s });
        sigClose(); vsStatus('pinStatus', 'Friend found. Connecting...'); watchConnection('pinStatus');
      } catch (err) { /* not a valid reply, keep waiting */ }
    });
    await sigPublish(code, 'O|' + offer);
    $('hostPin').textContent = code.slice(0, 3) + ' ' + code.slice(3);
    vsStatus('pinStatus', 'Waiting for your friend to enter the code...');
    SIGNAL.expiry = setTimeout(() => {
      sigClose(); closeNet(); $('hostPin').textContent = '------';
      vsStatus('pinStatus', 'This code expired. Go back and host again.', true);
    }, 8 * 60 * 1000);
  } catch (e) {
    sigClose(); closeNet();
    vsStatus('pinStatus', 'Could not reach the matchmaking service. Check your internet, or use long-code pairing.', true);
  }
}
async function vsJoinPin() {
  const code = $('joinPin').value.replace(/\D/g, '');
  if (code.length !== 6) { vsStatus('joinPinStatus', 'Enter all 6 digits.', true); return; }
  initAudio(); mp.role = 'guest'; vsStatus('joinPinStatus', 'Looking for the match...');
  let offer = null;
  try {
    await sigOpen(code, text => { if (text.charAt(0) === 'O') offer = text.slice(2); });
    for (let i = 0; i < 20 && !offer; i++) await sleep(200);   // cached offers replay right after connecting
    sigClose();
    if (!offer) { vsStatus('joinPinStatus', 'No match found for that code. Check the digits and make sure your friend is still on the host screen.', true); return; }
    const msg = await unpackCode(offer);
    if (msg.t !== 'o') throw new Error('wrong code');
    const pc = await newPeer(); net.code = code;
    pc.ondatachannel = e => bindChannel(e.channel);
    await pc.setRemoteDescription({ type: 'offer', sdp: msg.s });
    await pc.setLocalDescription(await pc.createAnswer());
    await iceDone(pc, 8000);
    await sigPublish(code, 'A|' + await packCode({ t: 'a', s: pc.localDescription.sdp }));
    vsStatus('joinPinStatus', 'Connecting...'); watchConnection('joinPinStatus');
  } catch (e) {
    sigClose(); closeNet();
    vsStatus('joinPinStatus', 'Could not connect. Check your internet connection and the code.', true);
  }
}
async function copyField(id) {
  const el = $(id), text = el.value; if (!text) return;
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); toast('Copied'); return; } } catch (e) { /* fall through */ }
  el.focus(); el.select(); el.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  toast(ok ? 'Copied' : 'Press and hold the code to copy it');
}
function shareField(id) { const text = $(id).value; if (text && navigator.share) navigator.share({ title: 'Pentris Blast match code', text }).catch(() => {}); }
function pasteInto(id) {
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(t => { $(id).value = t; }).catch(() => toast('Press and hold the box, then choose Paste'));
  else toast('Press and hold the box, then choose Paste');
}
$('vsHostLong').onclick = vsHostLong;
$('vsJoinLong').onclick = () => { $('joinCode').value = ''; $('joinReply').value = ''; vsStatus('joinStatus', ''); showVsView('join'); };
$('vsHost').onclick = vsHostPin;
$('vsJoin').onclick = () => { $('joinPin').value = ''; vsStatus('joinPinStatus', ''); showVsView('joinnum'); setTimeout(() => $('joinPin').focus(), 60); };
$('joinPinGo').onclick = vsJoinPin;
$('joinPin').addEventListener('input', e => {
  const d = e.target.value.replace(/\D/g, '').slice(0, 6);
  e.target.value = d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d;
});
$('hostGo').onclick = vsHostConnect;
$('joinGo').onclick = vsJoinCreate;
$('vsStart').onclick = () => { initAudio(); const seed = (Math.random() * 4294967296) >>> 0; sendEv({ t: 'go', seed }); startMatch(seed); };
$('vsDisconnect').onclick = () => { sendRaw({ t: 'bye' }); setTimeout(closeNet, 100); showVsView('choose'); };
document.querySelectorAll('[data-vs-back]').forEach(b => { b.onclick = () => { closeNet(); sigClose(); clearTimeout(connTimer); showVsView('choose'); }; });
document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copyField(b.dataset.copy); });
document.querySelectorAll('[data-share]').forEach(b => { b.hidden = !navigator.share; b.onclick = () => shareField(b.dataset.share); });
document.querySelectorAll('[data-paste]').forEach(b => { b.onclick = () => pasteInto(b.dataset.paste); });
$('vsName').addEventListener('input', e => { settings.name = e.target.value.slice(0, 14); Store.touch(); });
$('specRematch').onclick = () => { if (mp.rm.me) return; mp.rm.me = true; sendEv({ t: 'rm' }); updateSpec(); maybeRematch(); };
$('specLeave').onclick = () => confirmLeave();
$('rematchBtn').onclick = () => { if (mp.rm.me) return; mp.rm.me = true; sendEv({ t: 'rm' }); renderOver(); maybeRematch(); };
$('mVsBtn').onclick = () => {
  refreshBlockArt();
  $('vsName').value = settings.name || '';
  if (typeof RTCPeerConnection !== 'function') { toast('Versus is not supported in this browser'); return; }
  showVsView(net.open ? 'ready' : vsView === 'ready' ? 'choose' : vsView);
  openModal('versus');
};

