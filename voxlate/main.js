// ══════════════════════════════════════════════════
//  VOXLATE — main.js  (PWA + Voice + History)
// ══════════════════════════════════════════════════

const API_KEY = "781ecb3fb3msh61947cdbd7c9e0fp10733bjsn16fc8f66cc05";

// ── DOM ───────────────────────────────────────────
const fromLang     = document.getElementById('fromLang');
const toLang       = document.getElementById('toLang');
const swapBtn      = document.getElementById('swapBtn');
const micBtn       = document.getElementById('micBtn');
const micLbl       = document.getElementById('micLbl');
const micStage     = document.getElementById('micStage');
const waveform     = document.getElementById('waveform');
const sourceText   = document.getElementById('sourceText');
const resultText   = document.getElementById('resultText');
const srcPanel     = document.getElementById('srcPanel');
const resPanel     = document.getElementById('resPanel');
const translateBtn = document.getElementById('translateBtn');
const clearBtn     = document.getElementById('clearBtn');
const copySource   = document.getElementById('copySource');
const copyResult   = document.getElementById('copyResult');
const speakBtn     = document.getElementById('speakBtn');
const editToggle   = document.getElementById('editToggle');
const historyList  = document.getElementById('historyList');
const histClear    = document.getElementById('histClear');
const statusDot    = document.getElementById('statusDot');
const statusLabel  = document.getElementById('statusLabel');
const toast        = document.getElementById('toast');
const srcLen       = document.getElementById('srcLen');
const resLen       = document.getElementById('resLen');
// Install
const installBanner= document.getElementById('installBanner');
const installBtn   = document.getElementById('installBtn');
const closeBanner  = document.getElementById('closeBanner');
const iosTip       = document.getElementById('iosTip');
const closeIosTip  = document.getElementById('closeIosTip');
// Mobile bottom bar
const bbMic        = document.getElementById('bbMic');
const bbTranslate  = document.getElementById('bbTranslate');

// ── Lang → BCP-47 ─────────────────────────────────
const speechMap = {
  uz:'uz-UZ', ru:'ru-RU', kk:'kk-KZ', en:'en-US',
  tr:'tr-TR', ar:'ar-SA', de:'de-DE', fr:'fr-FR',
  zh:'zh-CN', ja:'ja-JP', ko:'ko-KR', es:'es-ES',
  it:'it-IT', pt:'pt-BR', hi:'hi-IN'
};

// ── State ─────────────────────────────────────────
let history      = [];
let isRecording  = false;
let deferredPrompt = null;
let editMode     = false;

// ══ PWA — Service Worker ══════════════════════════
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// ══ PWA — Install prompt (Android / Desktop) ══════
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBanner.classList.add('visible');
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBanner.classList.remove('visible');
  if (outcome === 'accepted') showToast('✅ VOXLATE o\'rnatildi!');
});

closeBanner.addEventListener('click', () => installBanner.classList.remove('visible'));

// ── iOS detection ─────────────────────────────────
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInStandalone = window.navigator.standalone === true;

if (isIOS && !isInStandalone) {
  // Show iOS tip after short delay
  setTimeout(() => iosTip.classList.add('visible'), 1200);
}
closeIosTip.addEventListener('click', () => iosTip.classList.remove('visible'));

// PWA installed event
window.addEventListener('appinstalled', () => {
  installBanner.classList.remove('visible');
  showToast('🎉 VOXLATE o\'rnatildi!');
});

// ══ Speech Recognition ════════════════════════════
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

if (SR) {
  recognition = new SR();
  recognition.continuous     = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    isRecording = true;
    micBtn.classList.add('recording');
    bbMic.classList.add('recording');
    micStage.classList.add('recording');
    waveform.classList.add('active');
    micLbl.textContent = '● TINGLANYAPTI…';
    micLbl.classList.add('live');
    micBtn.textContent = '⏹';
    bbMic.textContent  = '⏹';
    setStatus('live', 'Tinglanyapti');
  };

  recognition.onresult = (e) => {
    let interim = '', final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      e.results[i].isFinal ? (final += t) : (interim += t);
    }
    const txt = final || interim;
    sourceText.textContent = txt;
    updateSrcLen();
    srcPanel.classList.toggle('filled', !!txt.trim());
  };

  recognition.onend = () => {
    stopRec();
    if (sourceText.textContent.trim()) translate();
  };

  recognition.onerror = (e) => {
    stopRec();
    const m = {
      'not-allowed': 'Mikrofon ruxsati rad etildi 🚫',
      'no-speech'  : 'Ovoz aniqlanmadi, qayta urinib ko\'ring',
      'network'    : 'Tarmoq xatoligi'
    };
    showToast(m[e.error] || 'Xatolik: ' + e.error);
    setStatus('error', 'Xatolik');
    setTimeout(() => setStatus('', 'Tayyor'), 2500);
  };
} else {
  [micBtn, bbMic].forEach(b => { b.disabled = true; b.style.opacity = '.35'; });
  micLbl.textContent = 'BROWSER QO\'LLAB-QUVVATLAMAYDI';
}

function stopRec() {
  isRecording = false;
  micBtn.classList.remove('recording');
  bbMic.classList.remove('recording');
  micStage.classList.remove('recording');
  waveform.classList.remove('active');
  micLbl.textContent = 'BOSING VA GAPIRING';
  micLbl.classList.remove('live');
  micBtn.textContent = '🎙';
  bbMic.textContent  = '🎙';
  setStatus('', 'Tayyor');
}

function toggleMic() {
  if (!recognition) return;
  if (isRecording) {
    recognition.stop();
  } else {
    recognition.lang = speechMap[fromLang.value] || 'uz-UZ';
    try { recognition.start(); }
    catch { showToast('Mikrofon ishga tushmadi'); }
  }
}

micBtn.addEventListener('click', toggleMic);
bbMic.addEventListener('click', toggleMic);

// ══ Keyboard shortcuts ════════════════════════════
document.addEventListener('keydown', (e) => {
  const editable = document.activeElement.contentEditable === 'true';
  const tag      = document.activeElement.tagName.toLowerCase();
  if (e.code === 'Space' && !editable && tag !== 'button' && tag !== 'select') {
    e.preventDefault(); toggleMic();
  }
  if (e.key === 'Enter' && !e.shiftKey && !editable && tag !== 'button' && tag !== 'select') {
    e.preventDefault(); translate();
  }
});

// ══ Swap ══════════════════════════════════════════
swapBtn.addEventListener('click', () => {
  const tmp = fromLang.value;
  fromLang.value = toLang.value;
  toLang.value = tmp;
  const srcTxt = sourceText.textContent;
  const resTxt = resultText.textContent;
  sourceText.textContent = resTxt;
  resultText.textContent  = srcTxt;
  srcPanel.classList.toggle('filled', !!resTxt.trim());
  resPanel.classList.toggle('filled', !!srcTxt.trim());
  updateSrcLen();
  resLen.textContent = srcTxt.length || '';
});

// ══ Edit toggle ═══════════════════════════════════
editToggle.addEventListener('click', () => {
  editMode = !editMode;
  sourceText.contentEditable = editMode ? 'true' : 'false';
  editToggle.style.cssText = editMode
    ? 'background:var(--ink);color:var(--paper);border-color:var(--ink)'
    : '';
  if (editMode) { sourceText.focus(); showToast('✎ Yozish rejimi yoqildi'); }
});

sourceText.addEventListener('input', () => {
  let txt = sourceText.textContent;
  if (txt.length > 1000) {
    sourceText.textContent = txt.slice(0, 1000);
    moveCursorToEnd(sourceText);
  }
  updateSrcLen();
  srcPanel.classList.toggle('filled', !!sourceText.textContent.trim());
});

function moveCursorToEnd(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function updateSrcLen() {
  srcLen.textContent = sourceText.textContent.length;
}

// ══ Translate ═════════════════════════════════════
translateBtn.addEventListener('click', translate);
bbTranslate.addEventListener('click', translate);

async function translate() {
  const text = sourceText.textContent.trim();
  if (!text) { showToast('Avval matn kiriting yoki gapiring 🎙'); return; }
  if (fromLang.value === toLang.value) { showToast('Manba va tarjima tili bir xil!'); return; }

  translateBtn.classList.add('loading');
  bbTranslate.classList.add('loading');
  bbTranslate.textContent = '…';
  setStatus('live', 'Tarjima…');

  try {
    const res  = await fetch("https://google-translate113.p.rapidapi.com/api/v1/translator/text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-RapidAPI-Key": API_KEY,
        "X-RapidAPI-Host": "google-translate113.p.rapidapi.com"
      },
      body: JSON.stringify({ from: fromLang.value, to: toLang.value, text })
    });
    const data = await res.json();
    const tr   = data.trans || '';
    resultText.textContent = tr;
    resLen.textContent     = tr.length || '';
    resPanel.classList.toggle('filled', !!tr.trim());
    if (tr) {
      addHistory(text, tr, fromLang.value, toLang.value);
      setStatus('', 'Tayyor');
    } else {
      showToast('Tarjima topilmadi');
      setStatus('error', 'Natija yo\'q');
      setTimeout(() => setStatus('', 'Tayyor'), 2000);
    }
  } catch {
    showToast('Internet aloqasini tekshiring ⚠️');
    setStatus('error', 'Xatolik');
    setTimeout(() => setStatus('', 'Tayyor'), 2500);
  } finally {
    translateBtn.classList.remove('loading');
    bbTranslate.classList.remove('loading');
    bbTranslate.textContent = 'TARJIMA';
  }
}

// ══ Speak ═════════════════════════════════════════
speakBtn.addEventListener('click', () => {
  const txt = resultText.textContent.trim();
  if (!txt) return;
  speechSynthesis.cancel();
  const utt  = new SpeechSynthesisUtterance(txt);
  utt.lang   = speechMap[toLang.value] || 'en-US';
  utt.rate   = 0.95;
  speechSynthesis.speak(utt);
  showToast('🔊 O\'qilmoqda…');
});

// ══ Copy ══════════════════════════════════════════
copySource.addEventListener('click', () => copyClip(sourceText.textContent, 'Matn nusxa olindi!'));
copyResult.addEventListener('click', () => copyClip(resultText.textContent, 'Tarjima nusxa olindi!'));

function copyClip(txt, msg) {
  if (!txt.trim()) return;
  navigator.clipboard.writeText(txt).then(() => showToast(msg));
}

// ══ Clear ═════════════════════════════════════════
clearBtn.addEventListener('click', clearAll);

function clearAll() {
  sourceText.textContent = '';
  resultText.textContent = '';
  srcLen.textContent = '0';
  resLen.textContent = '';
  srcPanel.classList.remove('filled');
  resPanel.classList.remove('filled');
}

// ══ History ═══════════════════════════════════════
function addHistory(src, res, fl, tl) {
  history.unshift({ src, res, fl, tl });
  if (history.length > 20) history.pop();
  renderHistory();
}

function renderHistory() {
  if (!history.length) {
    historyList.innerHTML = '<p class="no-hist">Hali hech qanday tarjima yo\'q</p>';
    return;
  }
  historyList.innerHTML = history.map((h, i) => `
    <div class="hist-item" data-i="${i}">
      <span class="hist-src">${esc(h.src)}</span>
      <span class="hist-arrow">→</span>
      <span class="hist-res">${esc(h.res)}</span>
    </div>`).join('');

  historyList.querySelectorAll('.hist-item').forEach(el => {
    el.addEventListener('click', () => {
      const h = history[+el.dataset.i];
      sourceText.textContent = h.src;
      resultText.textContent  = h.res;
      fromLang.value = h.fl;
      toLang.value   = h.tl;
      srcPanel.classList.add('filled');
      resPanel.classList.add('filled');
      updateSrcLen();
      resLen.textContent = h.res.length;
      showToast('Tarjima yuklandi ✓');
    });
  });
}

function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

histClear.addEventListener('click', () => { history = []; renderHistory(); });

// ══ Status ════════════════════════════════════════
function setStatus(type, label) {
  statusDot.className   = 'status-dot' + (type ? ' ' + type : '');
  statusLabel.textContent = label;
}

// ══ Toast ═════════════════════════════════════════
let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

// ── Init ──────────────────────────────────────────
renderHistory();