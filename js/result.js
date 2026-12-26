// スコア画像は端末内で作る。X のリンクには今回の結果と作品の URL だけを渡す。
window.SantaResult = (() => {
  const $ = id => document.getElementById(id);
  const site = document.querySelector('link[rel=canonical]').href;
  const art = new Image();
  art.src = 'assets/images/delivery.webp';
  const ready = Promise.all([
    art.decode?.().catch(() => {}),
    document.fonts?.load('48px "Mochiy Pop One"').catch(() => {})
  ]);
  const { t, num } = window.SantaI18n;
  let current = null;

  function draw({ pts, got, stage, best, record }) {
    const canvas = document.createElement('canvas');
    canvas.width = 1448; canvas.height = 1086;
    const c = canvas.getContext('2d');
    const gold = '#ffcc67', cream = '#fff4d5';
    const navy = '#06263e';
    c.fillStyle = navy;
    c.fillRect(0, 0, canvas.width, canvas.height);
    if (art.complete && art.naturalWidth) {
      c.drawImage(art, 281, -29, 1500, 1125);
      const shade = c.createLinearGradient(413, 0, 823, 0);
      shade.addColorStop(0, navy);
      shade.addColorStop(.35, '#06263ed9');
      shade.addColorStop(1, '#06263e00');
      c.fillStyle = shade;
      c.fillRect(0, 0, 1448, 1086);
      const edge = c.createLinearGradient(0, 0, 0, 1086);
      edge.addColorStop(0, navy);
      edge.addColorStop(.12, '#06263ed9');
      edge.addColorStop(.29, '#06263e00');
      edge.addColorStop(.83, '#06263e00');
      edge.addColorStop(1, '#06263e80');
      c.fillStyle = edge;
      c.fillRect(0, 0, 1448, 1086);
    }
    c.lineJoin = 'round';
    c.textBaseline = 'middle';
    function label(text, x, y, size, width, color = cream, align = 'center') {
      c.textAlign = align;
      const font = document.documentElement.lang === 'ja' ? 'px "Mochiy Pop One", sans-serif' : 'px system-ui, sans-serif';
      const weight = document.documentElement.lang === 'ja' ? '' : 'bold ';
      c.font = weight + size + font;
      const measured = c.measureText(text).width;
      if (measured > width) c.font = weight + Math.max(size * .72, size * width / measured) + font;
      c.fillStyle = color;
      c.fillText(text, x, y, width);
    }
    function rule(x, y, w) {
      c.fillStyle = gold;
      c.fillRect(x, y, w, 3);
    }
    function star(x, y, r) {
      c.save();
      c.translate(x, y);
      c.fillStyle = gold;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        c.lineTo(i % 2 ? r * .25 : r, 0);
        c.rotate(Math.PI / 4);
      }
      c.fill();
      c.restore();
    }
    c.strokeStyle = gold;
    c.lineWidth = 5;
    c.strokeRect(23, 23, 1402, 1040);
    c.lineWidth = 2;
    c.strokeRect(34, 34, 1380, 1018);
    for (const x of [56, 1392]) for (const y of [56, 1030]) star(x, y, 16);

    rule(94, 123, 137); rule(1217, 123, 137);
    star(268, 124, 22); star(1180, 124, 22);
    c.shadowColor = '#892411'; c.shadowOffsetY = 6;
    label(document.title, 724, 116, 86, 840);
    c.shadowOffsetY = 0;

    label(t('score'), 281, 260, 47, 240, gold);
    rule(94, 265, 74); rule(394, 265, 74);
    const shine = c.createLinearGradient(0, 317, 0, 484);
    shine.addColorStop(0, '#fff3b1'); shine.addColorStop(1, '#ffac38');
    c.shadowColor = '#933219'; c.shadowOffsetY = 9;
    label(num(pts), 275, 395, 170, 410, shine);
    c.shadowOffsetY = 0;
    label(t('unit'), 280, 533, 51, 335, gold);
    rule(93, 599, 388);
    label(t('gifts'), 94, 667, 46, 242, cream, 'left');
    label(t('giftValue', num(got)), 492, 664, 62, 146, gold, 'right');
    label(t('reached'), 94, 763, 46, 242, cream, 'left');
    label(t('houseValue', num(stage)), 492, 760, 58, 146, gold, 'right');
    rule(93, 827, 388);

    if (record) {
      c.fillStyle = '#c72e21';
      c.beginPath();
      c.moveTo(61, 867); c.lineTo(547, 867); c.lineTo(515, 917);
      c.lineTo(547, 967); c.lineTo(61, 967); c.lineTo(93, 917); c.closePath();
      c.fill(); c.stroke();
      label(t('record'), 308, 912, 45, 383);
    } else {
      label(t('best', num(best)), 307, 910, 43, 462);
    }
    return canvas;
  }

  function manual(message) {
    $('manual').open = true;
    $('shareStatus').textContent = message;
    $('manual').scrollIntoView({ block: 'nearest' });
  }

  // アプリ内ブラウザで画像を長押し保存できるよう、プレビューはデータURLにする。
  function imageURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // Xのアプリ内では、共有APIが存在してもファイルを渡せないことがある。
  function inX() {
    const ua = navigator.userAgent;
    if (/Twitter|\bX(?:Android|iOS| for (?:iPhone|iPad|Android))\b/i.test(ua)) return true;
    try {
      const ref = new URL(document.referrer);
      if (ref.protocol === 'android-app:') return ref.hostname === 'com.twitter.android';
      if (/^https?:$/.test(ref.protocol) && /(^|\.)(x\.com|twitter\.com|t\.co)$/i.test(ref.hostname)
          && (/Android|iPhone|iPad|Mobile/i.test(ua) || navigator.maxTouchPoints > 0)) return true;
    } catch {}
    // Xの名前も参照元も送らないiOS / Androidの埋め込みブラウザ。
    return (/iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) ||
      /Android.*; wv\)/.test(ua);
  }

  function supportsCopy() {
    try {
      return !!(navigator.clipboard?.write && window.ClipboardItem &&
        (!ClipboardItem.supports || ClipboardItem.supports('image/png')));
    } catch { return false; }
  }

  const share = $('shareX');
  function busy(value) {
    share.setAttribute('aria-disabled', String(value));
  }

  // WebKitでタップの権限が切れないよう、表示する画像を先に用意する。
  function encode(canvas, type) {
    return new Promise(resolve => {
      const timer = setTimeout(resolve, 3500, null);
      canvas.toBlob(blob => { clearTimeout(timer); resolve(blob); }, type, .94);
    });
  }

  async function prepare(result) {
    try {
      await Promise.race([ready, new Promise(resolve => setTimeout(resolve, 1600))]);
      if (current !== result) return;
      const blob = await encode(draw(result), result.webview ? 'image/png' : 'image/jpeg');
      if (current !== result) return;
      if (!blob) throw Error('image');
      const url = await imageURL(blob);
      if (current !== result) return;
      const name = 'santa-1226-' + result.pts + (result.webview ? '.png' : '.jpg');
      $('scoreImage').src = url;
      await $('scoreImage').decode?.();
      if (current !== result) return;
      $('scoreImage').hidden = false;
      $('saveImage').href = url;
      $('saveImage').download = name;
      $('saveImage').hidden = false;
      $('summary').hidden = true;
      if (result.webview) {
        if (supportsCopy()) result.png = blob;
        $('xHint').textContent = t(result.png ? 'xPaste' : 'instructions');
      } else if (typeof File === 'function' && navigator.share && navigator.canShare) {
        const files = [new File([blob], name, { type: blob.type })];
        if (navigator.canShare({ files }) && navigator.canShare({ files, text: result.text })) result.files = files;
      }
    } catch {
      if (current !== result || !$('scoreImage').hidden) return;
      $('instructions').textContent = t('noImage');
      if (result.webview) $('xHint').textContent = t('noImage');
    } finally {
      if (current === result) busy(false);
    }
  }

  // Xの投稿リンクは画像を受け取れない。コピー完了後に同じ画面で投稿欄を開く。
  // 書き込みの拒否・無応答時は保存を案内し、次のタップは通常のリンクにする。
  async function copyAndOpen(result) {
    busy(true);
    let timer;
    try {
      const item = new ClipboardItem({ 'image/png': result.png });
      await Promise.race([
        navigator.clipboard.write([item]),
        new Promise((_, reject) => { timer = setTimeout(reject, 1200); })
      ]);
    } catch {
      if (current === result) {
        result.direct = true;
        $('xHint').textContent = t('xRetry');
      }
      return;
    } finally {
      clearTimeout(timer);
      if (current === result) busy(false);
    }
    if (current !== result || document.hidden) return;
    result.direct = true;
    $('xHint').textContent = t('xCopied');
    try { location.assign(share.href); } catch {} // WebViewが遷移を拒否しても再タップ可能
  }

  share.onclick = async event => {
    const result = current;
    if (!result || share.getAttribute('aria-disabled') === 'true') return event.preventDefault();
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (result.webview) {
      if (!result.png || result.direct) return;
      event.preventDefault();
      return copyAndOpen(result);
    }
    event.preventDefault();
    if (!result.files) return manual('');
    busy(true);
    $('shareStatus').textContent = t('chooseX');
    try {
      // iOS ではタップの処理内で、画像の準備を待たずに共有を呼ぶ。
      await navigator.share({ files: result.files, text: result.text });
      if (current === result) $('shareStatus').textContent = '';
    } catch (error) {
      if (current !== result) return;
      if (error.name === 'AbortError') $('shareStatus').textContent = '';
      else manual(t('manualShare'));
    } finally {
      if (current === result) busy(false);
    }
  };
  $('copyText').onclick = async () => {
    const result = current;
    try {
      await navigator.clipboard.writeText(result.text);
      if (current === result) $('shareStatus').textContent = t('copied');
    } catch {
      if (current !== result) return;
      $('post').focus();
      $('post').select();
      $('post').setSelectionRange(0, result.text.length);
      $('shareStatus').textContent = t('holdText');
    }
  };
  $('saveImage').onclick = () => {
    $('shareStatus').textContent = t('holdImage');
  };
  $('manual').ontoggle = () => {
    if (!$('manual').open) $('shareStatus').textContent = '';
  };

  window.addEventListener('pageshow', () => {
    if (current?.png && current.direct) {
      current.direct = false;
      $('xHint').textContent = t('xPaste');
    }
  });

  function hide() {
    current = null;
    share.removeAttribute('href');
    $('xHint').textContent = '';
    $('over').classList.remove('on');
    $('game').classList.remove('results');
    $('tools').inert = false;
    $('scoreImage').hidden = $('saveImage').hidden = true;
    $('scoreImage').removeAttribute('src');
    $('saveImage').removeAttribute('href');
    $('manual').open = false;
    $('shareStatus').textContent = '';
  }

  function show({ pts, got, stage, best }, record) {
    hide();
    const score = t('summary', num(pts), num(got), num(stage));
    const text = score + '\n#12月26日のサンタ\n' + window.SantaI18n.link(site);
    current = { pts, got, stage, best, record, text, webview: inX() };
    $('scoreImage').alt = $('summary').textContent = score + ' ' +
      (record ? t('record') : t('best', num(best)));
    $('summary').hidden = false;
    $('post').value = text;
    $('intent').href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text);
    share.href = $('intent').href;
    share.target = $('intent').target = current.webview ? '_self' : '_blank';
    $('instructions').textContent = t('instructions');
    busy(true);
    $('oq').textContent = record ? t('cheer') :
      got ? t('nextYear') : t('blame');
    $('tools').inert = true;
    $('game').classList.add('results');
    $('over').classList.add('on');
    $('over').scrollTop = 0;
    $('again').focus({ preventScroll: true });
    prepare(current);
  }
  return { show, hide };
})();
