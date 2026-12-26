// Keep the Lab's explicit choice across visits. An incoming shared link only overrides this visit.
window.SantaI18n = (() => {
  const $ = id => document.getElementById(id);
  const names = {
    ja: '日本語', en: 'English', es: 'Español', 'pt-BR': 'Português (Brasil)',
    'zh-Hans': '简体中文', fr: 'Français', de: 'Deutsch', ko: '한국어',
    ru: 'Русский', it: 'Italiano', 'zh-Hant': '繁體中文', id: 'Bahasa Indonesia',
    tr: 'Türkçe', vi: 'Tiếng Việt', th: 'ไทย'
  };
  const key = 'chameleonjp_lab_language';
  const dialog = $('languages');
  const trigger = $('language');
  const lab = $('lab').href;
  let locale, numbers;

  function canonical(code) {
    const [base, ...parts] = (code || '').toLowerCase().split(/[-_]/);
    if (base === 'zh') return parts.some(p => ['hant', 'tw', 'hk', 'mo'].includes(p)) ? 'zh-Hant' : 'zh-Hans';
    if (base === 'pt') return 'pt-BR';
    return Object.keys(names).includes(base) ? base : null;
  }
  function link(address) {
    const url = new URL(address);
    if (locale === 'ja') url.searchParams.delete('lang');
    else url.searchParams.set('lang', locale);
    return url.href;
  }
  function t(id, ...values) {
    return window.SantaLocales[locale][id].replace(/\{(\d+)\}/g, (_, i) => values[i]);
  }
  function apply(code) {
    locale = code;
    numbers = new Intl.NumberFormat(locale);
    document.documentElement.lang = locale;
    document.title = t('title');
    $('game').setAttribute('aria-label', document.title);
    $('closeLanguage').setAttribute('aria-label', t('close'));
    $('shareX').setAttribute('aria-label', t('shareX'));
    $('post').setAttribute('aria-label', t('post'));
    $('lab').href = link(lab);
    document.querySelector('meta[name="description"]').content = t('description');
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const button of $('choices').children) button.setAttribute('aria-pressed', button.lang === code);
    document.dispatchEvent(new Event('santa-language-change'));
  }

  for (const [code, name] of Object.entries(names)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.lang = code;
    button.textContent = name;
    button.onclick = () => {
      apply(code);
      try { localStorage.setItem(key, code); } catch {}
      try { history.replaceState(history.state, '', link(location.href)); } catch {}
      dialog.close();
    };
    $('choices').append(button);
  }
  trigger.onclick = () => {
    if ($('title').classList.contains('off')) return;
    document.dispatchEvent(new Event('santa-language-open'));
    dialog.showModal();
    $('choices').querySelector('[aria-pressed="true"]').focus();
  };
  $('closeLanguage').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  };
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(canonical(new URLSearchParams(location.search).get('lang')) || canonical(saved) || 'ja');
  return { t, num: value => numbers.format(value), link };
})();
