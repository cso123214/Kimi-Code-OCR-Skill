/*==kimi-ocr-ui:start==*/
;(function () {
  if (window.__kimiOcrUi) return
  window.__kimiOcrUi = { version: '0.2.1' }
  var BRIDGE = 'http://127.0.0.1:18897'
  var CARD_ID = 'kimi-ocr-config-card'
  var scheduled = false

  function addStyle() {
    if (document.getElementById('kimi-ocr-ui-style')) return
    var st = document.createElement('style')
    st.id = 'kimi-ocr-ui-style'
    st.textContent = [
      '.kimi-ocr-cfg{display:flex;flex-direction:column;gap:8px;padding:12px 16px;border-top:1px solid var(--color-border, rgba(128,128,128,.18));}',
      '.kimi-ocr-cfg__label{font-size:12px;font-weight:600;color:var(--color-text);}',
      '.kimi-ocr-cfg__row{display:flex;gap:8px;align-items:center;}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__input{flex:1;min-width:0;height:34px;padding:0 12px;border:1px solid var(--color-line-strong, rgba(128,128,128,.35));border-radius:10px;background:var(--color-surface-overlay, var(--color-surface, transparent));box-shadow:var(--shadow-xs, none);color:var(--color-text);font-family:var(--font-ui, inherit);font-size:13px;line-height:1.4;outline:none;transition:border-color .15s, box-shadow .15s;}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__input::placeholder{color:var(--color-text-muted);}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__input:focus{border-color:var(--color-accent);box-shadow:0 0 0 3px var(--color-accent-soft, rgba(128,128,128,.15));}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__save{flex:none;height:34px;padding:0 18px;border:none;border-radius:10px;background:var(--color-accent);color:var(--color-text-on-accent, #fff);font-family:var(--font-ui, inherit);font-size:13px;font-weight:500;line-height:1;cursor:pointer;transition:background .15s, opacity .15s;}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__save:hover{background:var(--color-accent-hover);}',
      '.kimi-ocr-cfg .kimi-ocr-cfg__save:disabled{opacity:.5;cursor:default;}',
      '.kimi-ocr-cfg__status{font-size:12px;color:var(--color-text-muted);line-height:1.5;word-break:break-all;}',
      '.kimi-ocr-cfg__status.is-ok{color:var(--color-accent);}',
      '.kimi-ocr-cfg__status.is-err{color:var(--color-danger, #d9534f);}',
    ].join('\n')
    document.head.appendChild(st)
  }

  function findAnchor() {
    var panel = document.querySelector('.plugins-panel')
    if (!panel) return null
    var sections = panel.querySelectorAll('section.pp-installed-section')
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i]
      var title = sec.querySelector('.sec-title')
      if (!title || (title.textContent || '').trim() !== '自定义') continue
      var rows = sec.querySelectorAll('.plugin-row')
      for (var j = 0; j < rows.length; j++) {
        var nameEl = rows[j].querySelector('.plugin-row__name')
        if (nameEl && (nameEl.textContent || '').trim() === 'Kimi OCR') return rows[j]
      }
    }
    return null
  }

  function buildCard() {
    var card = document.createElement('div')
    card.id = CARD_ID
    card.className = 'kimi-ocr-cfg'
    card.innerHTML =
      '<div class="kimi-ocr-cfg__label">OCR AccessToken</div>' +
      '<div class="kimi-ocr-cfg__row">' +
      '<input class="ui-input kimi-ocr-cfg__input" type="password" autocomplete="off" spellcheck="false" placeholder="粘贴飞桨星河 AccessToken">' +
      '<button class="ui-button ui-button--primary ui-button--xs kimi-ocr-cfg__save" type="button">保存</button>' +
      '</div>' +
      '<div class="kimi-ocr-cfg__status">正在读取配置…</div>'
    var input = card.querySelector('.kimi-ocr-cfg__input')
    var btn = card.querySelector('.kimi-ocr-cfg__save')
    var status = card.querySelector('.kimi-ocr-cfg__status')

    function setStatus(text, kind) {
      status.textContent = text
      status.className = 'kimi-ocr-cfg__status' + (kind ? ' is-' + kind : '')
    }
    function refresh() {
      fetch(BRIDGE + '/config', { method: 'GET' })
        .then(function (r) { return r.json() })
        .then(function (info) {
          input.placeholder = info.tokenConfigured
            ? '已配置：' + info.tokenMasked + '（重新填写可覆盖）'
            : '粘贴飞桨星河 AccessToken'
          setStatus('模型 ' + info.model + ' · 配置文件：' + info.configPath + ' · 保存后需重启 Kimi Code 生效')
        })
        .catch(function () {
          setStatus('未检测到 OCR 配置服务（127.0.0.1:18897）。请确认 Kimi OCR 插件已启用，重启 Kimi Code 后再试。', 'err')
        })
    }
    var TOKEN_LEN = 40
    function validateToken(token) {
      if (!/^[0-9a-zA-Z]+$/.test(token)) return 'Token 格式不对：只能包含字母和数字（0-9、a-f），请重新复制'
      if (token.length !== TOKEN_LEN) {
        var diff = token.length - TOKEN_LEN
        return 'Token 长度应为 ' + TOKEN_LEN + ' 位，当前为 ' + token.length + ' 位' + (diff < 0 ? '（可能少复制了 ' + (-diff) + ' 位）' : '（多复制了 ' + diff + ' 位）')
      }
      if (!/^[0-9a-fA-F]{40}$/.test(token)) return 'Token 应为 40 位十六进制字符（0-9、a-f），请检查是否复制完整'
      return ''
    }
    function save() {
      var token = input.value.trim().replace(/\s+/g, '')
      if (!token) {
        setStatus('请先粘贴 AccessToken', 'err')
        input.focus()
        return
      }
      var bad = validateToken(token)
      if (bad) {
        setStatus(bad, 'err')
        input.focus()
        return
      }
      btn.disabled = true
      fetch(BRIDGE + '/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token }),
      })
        .then(function (r) { return r.json() })
        .then(function (info) {
          if (!info || !info.ok) throw new Error((info && info.error) || '保存失败')
          input.value = ''
          input.placeholder = '已配置：' + info.tokenMasked + '（重新填写可覆盖）'
          setStatus('已保存 ✓ 请完全退出并重启 Kimi Code 生效', 'ok')
        })
        .catch(function (e) {
          setStatus('保存失败：' + (e && e.message ? e.message : String(e)), 'err')
        })
        .finally(function () { btn.disabled = false })
    }
    btn.addEventListener('click', save)
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); save() }
    })
    refresh()
    return card
  }

  function tryInject() {
    scheduled = false
    var anchor = findAnchor()
    if (!anchor) return
    addStyle()
    var card = document.getElementById(CARD_ID)
    if (card && card.previousElementSibling === anchor) return
    if (card) card.remove()
    anchor.insertAdjacentElement('afterend', buildCard())
  }

  function schedule() {
    if (scheduled) return
    scheduled = true
    setTimeout(tryInject, 150)
  }

  var obs = new MutationObserver(function () {
    if (!document.getElementById(CARD_ID)) schedule()
  })
  obs.observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('click', schedule, true)
  schedule()
})();
/*==kimi-ocr-ui:end==*/
