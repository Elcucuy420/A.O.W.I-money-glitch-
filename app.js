// A.O.W.I — Actions HUD (Pro) v8.3
(() => {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const resultsRoot = $('#results');
  const logsEl = $('#logs');
  const summaryEl = $('#snapSummary');
  const anchorPill = $('#anchorPill');

  const WINDOWS = [
    {id:'01', time:'01:00', label:'Asia Early', action:'SHORT'},
    {id:'03', time:'03:00', label:'Asia Mid', action:'SHORT'},
    {id:'05', time:'05:00', label:'Asia Late', action:'SHORT'},
    {id:'0750', time:'07:50', label:'Pre-London', action:'LONG'},
    {id:'0805', time:'08:05', label:'London Open', action:'SHORT'},
    {id:'0820', time:'08:20', label:'London Open', action:'SHORT'},
    {id:'1100', time:'11:00', label:'London Mid', action:'SHORT'},
    {id:'1250', time:'12:50', label:'EU Lunch', action:'LONG'},
    {id:'1400', time:'14:00', label:'US Pre-data', action:'SHORT'},
    {id:'1505', time:'15:05', label:'US Data', action:'SHORT'},
    {id:'1520', time:'15:20', label:'US Data', action:'SHORT'},
    {id:'1650', time:'16:50', label:'London Close', action:'LONG'},
    {id:'1800', time:'18:00', label:'US Mid', action:'SHORT'},
    {id:'2000', time:'20:00', label:'US Late', action:'SHORT'},
    {id:'2250', time:'22:50', label:'Asia Pre-open', action:'LONG'},
    {id:'2350', time:'23:50', label:'Roll', action:'LONG'}
  ];

  const BASE_SCORES = {
    'Asia Early':16,'Asia Mid':16,'Asia Late':16,
    'Pre-London':18,'London Open':20,'London Mid':18,'EU Lunch':18,'London Close':18,
    'US Pre-data':22,'US Data':22,'US Mid':20,'US Late':18,'Asia Pre-open':16,'Roll':16
  };

  const postureTunings = {
    conservative: {e1:0.28, e2:0.85, sl:1.10},
    classic:      {e1:0.33, e2:0.99, sl:1.25},
    classicPlus:  {e1:0.36, e2:1.08, sl:1.30},
    aggressive:   {e1:0.40, e2:1.20, sl:1.35}
  };

  const tick2 = v => Math.round(v * 100) / 100;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const log = (...args) => {
    logsEl.textContent += args.join(' ') + '\n';
    logsEl.scrollTop = logsEl.scrollHeight;
  };
  const clearLogs = () => logsEl.textContent = '';

  function computeSchedule(anchor, atr, posture='classic'){
    const t = postureTunings[posture] || postureTunings.classic;
    const entries = [];

    WINDOWS.forEach(w => {
      const base = BASE_SCORES[w.label] ?? 18;
      // Direction set by window defaults
      const dir = w.action; // LONG/SHORT

      // Entry range around anchor using ATR
      let low, high, mid;
      if (dir === 'SHORT') {
        // sell on pops above anchor
        low = anchor + t.e1 * atr;
        high = anchor + t.e2 * atr;
        mid = (low + high) / 2;
      } else {
        // buy on dips below anchor
        low = anchor - t.e2 * atr;
        high = anchor - t.e1 * atr;
        mid = (low + high) / 2;
      }

      // Targets and stop
      const tp1 = dir === 'SHORT' ? mid - 0.33 * atr : mid + 0.33 * atr;
      const tp2 = dir === 'SHORT' ? mid - 0.66 * atr : mid + 0.66 * atr;
      const tp3 = dir === 'SHORT' ? mid - 1.00 * atr : mid + 1.00 * atr;
      const sl  = dir === 'SHORT' ? mid + t.sl * atr : mid - t.sl * atr;

      // Mode
      const mode = dir === 'SHORT'
        ? (anchor < mid ? 'breakout' : 'continuation')
        : (anchor > mid ? 'breakout' : 'reversion');

      // Score → probability (logistic-ish)
      let score = base;
      if (posture === 'conservative') score -= 2;
      if (posture === 'aggressive') score += 2;
      const prob = Math.round( 100 / (1 + Math.exp(-(score-50)/8)) );

      entries.push({
        id:w.id, time:w.time, window:w.label,
        dir, low:tick2(low), high:tick2(high), mid:tick2(mid),
        tp1:tick2(tp1), tp2:tick2(tp2), tp3:tick2(tp3), sl:tick2(sl),
        score, prob, mode
      });
    });

    // Deduplicate levels that are effectively the same
    for (let i=1;i<entries.length;i++){
      const a = entries[i-1], b = entries[i];
      const same = Math.abs(a.low-b.low) < 0.02 && Math.abs(a.high-b.high) < 0.02 &&
                   Math.abs(a.tp1-b.tp1) < 0.02 && Math.abs(a.tp2-b.tp2) < 0.02;
      if (same) b.sameAsPrev = true;
    }
    return entries;
  }

  function renderCards(root, data){
    root.replaceChildren();
    data.forEach(d => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="header">
          <div class="time">${d.time} → <strong>${d.window}</strong></div>
          <div class="badge">Score ${d.score} • P≈${d.prob}%</div>
        </div>
        <div class="dir ${d.dir==='LONG'?'long':'short'}">${d.dir} • ${d.dir==='LONG'?'BUY':'SELL'}</div>
        <div class="entry">Entry: ${d.low.toFixed(2)} – ${d.high.toFixed(2)}</div>
        <div class="tp">TP1: ${d.tp1.toFixed(2)} • TP2: ${d.tp2.toFixed(2)} • TP3: ${d.tp3.toFixed(2)}</div>
        <div class="sl">Stop: ${d.sl.toFixed(2)}</div>
        <div class="meta">Mode: ${d.mode}${d.sameAsPrev?' • (same levels)':''}. Absolute prices. Provide Price/ATR if OCR misses.</div>
      `;
      root.appendChild(card);
    });
  }

  function renderTable(root, data){
    root.replaceChildren();
    const table = document.createElement('table');
    table.className = 'table';
    table.innerHTML = `
      <thead><tr>
        <th style="width:70px;">Time</th>
        <th>Window</th>
        <th>Action</th>
        <th>Entry</th>
        <th>Targets</th>
        <th>Stop</th>
      </tr></thead>
    `;
    const tbody = document.createElement('tbody');
    data.forEach(d => {
      const tr = document.createElement('tr');
      tr.className = 'row';
      tr.innerHTML = `
        <td>${d.time}</td>
        <td>${d.window}</td>
        <td class="act ${d.dir==='LONG'?'long':'short'}">${d.dir}<br/>• ${d.dir==='LONG'?'BUY':'SELL'}</td>
        <td>${d.low.toFixed(2)} – ${d.high.toFixed(2)}</td>
        <td class="targets">TP1 ${d.tp1.toFixed(2)} • TP2 ${d.tp2.toFixed(2)} • TP3 ${d.tp3.toFixed(2)}</td>
        <td class="stop">${d.sl.toFixed(2)}</td>
      `;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    root.appendChild(table);
  }

  function summarize(anchor, atr, source){
    summaryEl.textContent = `From: ${source} • Anchor: ${anchor.toFixed(2)} • ATR: ${atr.toFixed(2)} • Posture: ${($('#posture').value).toUpperCase()}`;
    anchorPill.textContent = `Anchor ${anchor.toFixed(2)} • ATR ${atr.toFixed(2)} • Posture ${($('#posture').value).toUpperCase()}`;
  }

  function analyzeFromInputs(){
    clearLogs();
    const price = parseFloat(($('#price').value || '').trim());
    const atr = parseFloat(($('#atr').value || '').trim());
    const posture = $('#posture').value;
    if (Number.isFinite(price) && Number.isFinite(atr)){
      const schedule = computeSchedule(Math.round(price*100)/100, atr, posture);
      ( $('#view').value === 'table' ? renderTable : renderCards)(resultsRoot, schedule);
      summarize(price, atr, 'Manual');
      log('Schedule ready. Source: Manual. Anchor=' + price + ' ATR=' + atr + ' Posture=' + posture);
    }else{
      log('Please provide Price and ATR(14).');
      alert('Enter Price and ATR(14) (H1). Screenshots are optional.');
    }
  }

  async function tryOCR(files){
    if (!window.Tesseract) {
      log('OCR skipped (tesseract.js not available).');
      return null;
    }
    const numbers = [];
    const hints = [];
    for (const f of files){
      const imgUrl = URL.createObjectURL(f);
      try {
        const { data } = await Tesseract.recognize(imgUrl, 'eng', { tessedit_char_whitelist: '0123456789.-' });
        const text = data.text || '';
        const matches = text.match(/-?\d+(?:\.\d+)?/g) || [];
        matches.forEach(s => numbers.push(parseFloat(s)));
        hints.push(text.slice(0,120).replace(/\s+/g,' ') + '…');
        URL.revokeObjectURL(imgUrl);
      } catch(e){
        log('OCR error:', e.message);
      }
    }
    // Derive anchor (price-like) and atr-like values
    const priceCandidates = numbers.filter(n => n>500 && n<10000);
    const atrCandidates = numbers.filter(n => n>0.2 && n<30);
    // helper: median
    const med = arr => arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
    const anchor = priceCandidates.length ? Math.round(med(priceCandidates)*100)/100 : null;
    const atr = atrCandidates.length ? Math.round(med(atrCandidates)*100)/100 : null;
    log('OCR axis (digits only):', numbers.slice(0,40).join(' '));
    if (hints.length) log('OCR sample:', hints[0]);
    return {anchor, atr, raw:numbers};
  }

  async function analyzeWithOCR(){
    clearLogs();
    const files = Array.from($('#shots').files || []);
    const manualPrice = parseFloat(($('#price').value || '').trim());
    const manualAtr = parseFloat(($('#atr').value || '').trim());
    let anchor = Number.isFinite(manualPrice) ? manualPrice : null;
    let atr = Number.isFinite(manualAtr) ? manualAtr : null;
    let source = 'Manual';

    if (files.length){
      const r = await tryOCR(files);
      if (r && Number.isFinite(r.anchor)) { anchor = r.anchor; source = 'Screenshots'; }
      if (r && Number.isFinite(r.atr))    { atr = r.atr; source += ' + OCR'; }
    }

    if (!Number.isFinite(anchor) || !Number.isFinite(atr)){
      log('Provide Price and ATR(14), or add screenshots for OCR.');
      alert('Enter Price and ATR(14) or add screenshots (H1 ATR preferred).');
      return;
    }
    const posture = $('#posture').value;
    const schedule = computeSchedule(Math.round(anchor*100)/100, atr, posture);
    ( $('#view').value === 'table' ? renderTable : renderCards)(resultsRoot, schedule);
    summarize(anchor, atr, source);
    log(`Schedule ready. Source: ${source}. Anchor=${anchor} ATR=${atr} Posture=${posture}`);
  }

  // Wire up
  $('#analyze').addEventListener('click', analyzeWithOCR);
  $('#clearBtn').addEventListener('click', () => {
    resultsRoot.replaceChildren();
    summaryEl.textContent='';
    clearLogs();
  });
  $('#view').addEventListener('change', () => {
    // Re-render with existing snapshot if available
    if (summaryEl.textContent.includes('Anchor:')) {
      analyzeWithOCR();
    }
  });
})();
