/* vote.js: the stars. In a demo they sit in the top bar; on the start page every tried picture carries them, with a crown
   for the best one and one button that sends it all. Each click is kept in this browser at once.
   The sending itself is store.js: window.VOTES.send(ballot). Without it the votes can be copied and sent by chat. */
(function () {
  'use strict'
  const KEY = 'ten-worlds-votes', WORDS = ['', 'Not for me', 'It is okay', 'Nice', 'Really good', 'Could not stop']
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z"/></svg>'
  const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 18.6h14.8L21 8.4l-5 3.7-4-6.7-4 6.7-5-3.7z"/></svg>'
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n }
  const write = (n, text) => { if (n.textContent !== text) n.textContent = text }

  // ── what was voted: in localStorage, and where that is not available in the tab itself ──
  let mem = null, kept = true
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))
  const parse = (s) => { try { const v = JSON.parse(s); return v && v.id && v.ratings && v.tried ? v : null } catch (_) { return null } }
  const disk = () => { try { return parse(localStorage.getItem(KEY)) } catch (_) { kept = false; return null } }
  const tab = () => (String(window.name).startsWith(KEY) ? parse(window.name.slice(KEY.length)) : null)
  const load = () => { for (const v of [disk(), tab()]) if (v && (!mem || v.t > mem.t)) mem = v; return (mem = mem || { id: uuid(), name: '', note: '', favourite: null, ratings: {}, tried: {}, sent: '', t: 0 }) }
  const save = (change) => {
    const s = load(); change(s); s.t = Math.max(Date.now(), s.t + 1); const text = JSON.stringify(s)
    try { localStorage.setItem(KEY, text); kept = true } catch (_) { kept = false }
    if (!kept || location.protocol === 'file:') window.name = KEY + text      // some browsers give every local file its own storage
    paint()
  }
  const ballot = (s) => ({ id: s.id, name: s.name.trim(), favourite: s.favourite, ratings: Object.fromEntries(Object.keys(s.ratings).sort().map((k) => [k, s.ratings[k]])), note: s.note.trim() })
  const isSent = (s) => !!s.sent && s.sent === JSON.stringify(ballot(s))
  const count = (s) => Object.keys(s.ratings).length

  const paints = [], paint = () => { const s = load(); for (const p of paints) p(s) }
  addEventListener('storage', (e) => { if (!e.key || e.key === KEY) paint() })      // voted in another tab
  addEventListener('pageshow', (e) => { if (e.persisted) paint() })                 // came back with the back button

  // ── five stars: real radio buttons, so the keyboard and screen readers know them ──
  const stars = (id, name, tell = () => {}) => {
    const box = el('div', 'v-stars'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', `How good does ${name} feel?`)
    const all = [1, 2, 3, 4, 5].map((n) => { const l = el('label'), i = el('input'); l.innerHTML = STAR; i.type = 'radio'; i.name = 'v-' + id; i.value = n; i.setAttribute('aria-label', `${n} of 5, ${WORDS[n]}`); l.prepend(i); box.append(l); return l })
    let hot = 0
    const now = () => load().ratings[id] || 0
    const show = () => { const n = now(); all.forEach((l, i) => { l.classList.toggle('on', i < (hot || n)); l.firstChild.checked = i + 1 === n }); box.classList.toggle('hot', !!hot); tell(hot || (box.contains(document.activeElement) ? n : 0)) }
    const set = (n) => { save((s) => { if (n) s.ratings[id] = n; else delete s.ratings[id] }); box.classList.remove('pop'); if (n) { void box.offsetWidth; box.classList.add('pop') } }
    // the mouse never leaves the focus here, so the keys stay with the game
    box.addEventListener('mousedown', (e) => e.preventDefault()); box.addEventListener('click', (e) => { if (e.detail) setTimeout(() => e.target.blur()) })
    box.addEventListener('change', (e) => set(+e.target.value))
    box.addEventListener('click', (e) => { if (e.target.type === 'radio' && e.detail < 2 && +e.target.value === now()) { hot = 0; set(0) } })   // the same star again takes it back
    box.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch' && e.target.type === 'radio') { hot = +e.target.value; show() } })
    box.addEventListener('pointerleave', () => { hot = 0; show() })
    box.addEventListener('focusin', show); box.addEventListener('focusout', () => setTimeout(show))
    box.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[1-5]$/.test(e.key)) { all[e.key - 1].firstChild.focus(); set(+e.key) } else if (['0', 'Backspace', 'Delete'].includes(e.key)) set(0); else if (e.key === 'Escape') document.activeElement.blur(); else return
      e.preventDefault()
    })
    paints.push(show); box.enter = () => (all[now() - 1] || all[0]).firstChild.focus()
    return box
  }

  // ── in a demo: the question and five stars in the top bar ──
  const nav = document.querySelector('.k-top nav')
  if (nav && window.K && K.g) {
    const { id, title } = K.g.demo, bar = el('div', 'v-rate'), say = el('span', 'v-say'), link = el('a')
    link.href = 'index.html#send'; let hot = 0
    const words = (s) => {
      const n = count(s), ask = !hot && !!s.ratings[id] && !isSent(s)
      if (ask) { write(link, n > 1 ? `Send my ${n} votes` : 'Send my vote'); if (link.parentNode !== say) say.replaceChildren(link) } else write(say, hot ? WORDS[hot] : s.ratings[id] ? 'Sent, thank you' : 'How good does it feel?')
      say.classList.toggle('ask', ask)
    }
    const box = stars(id, title, (n) => { hot = n; words(load()) }); box.title = 'How good does it feel? (V)'
    bar.append(say, box); paints.push(words)
    const css = el('link'); css.rel = 'stylesheet'; css.href = 'vote.css'; css.onload = () => { nav.before(bar); paint() }; document.head.append(css)
    addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && e.target.tagName !== 'INPUT') { e.preventDefault(); box.enter() } })
    // tried means: a hand was in it, not just a look at the page
    addEventListener('pointerdown', (e) => { if (e.target.tagName === 'CANVAS' && !load().tried[id]) setTimeout(() => save((s) => { s.tried[id] = 1 })) }, true)
  }

  // ── on the start page: a small sign on every picture, and the row that sends ──
  const cells = [...document.querySelectorAll('[data-demo]')]
  if (cells.length) {
    const NAME = Object.fromEntries(cells.map((c) => [c.dataset.demo, c.dataset.name]))
    for (const c of cells) {
      const id = c.dataset.demo, sign = el('div', 'v-sign'), not = el('span', 'v-not', 'Not tried yet'), box = stars(id, NAME[id]), crown = el('button', 'v-crown')
      crown.type = 'button'; crown.innerHTML = CROWN; crown.setAttribute('aria-label', `${NAME[id]} is the best one`)
      crown.addEventListener('click', () => save((s) => { s.favourite = s.favourite === id ? null : id }))
      sign.append(not, crown, box); c.append(sign)
      paints.push((s) => {
        const best = s.favourite === id, rated = !!s.ratings[id], tried = rated || best || s.tried[id] || !kept
        sign.hidden = kept && !s.favourite && !count(s) && !Object.keys(s.tried).length        // the first visit stays as calm as it was
        not.hidden = !!tried; box.hidden = !tried; crown.hidden = !rated && !best
        crown.setAttribute('aria-pressed', best); crown.title = best ? 'The best one' : 'Crown it as the best one'; c.classList.toggle('v-best', best)
      })
    }

    const form = el('form', 'v-send'), status = el('p'), name = el('input'), note = el('input'), acts = el('div'), go = el('button', 'v-go'), cp = el('button', '', 'Copy my votes'), text = el('textarea')
    form.id = 'send'; form.setAttribute('aria-label', 'Send your votes'); status.setAttribute('role', 'status'); cp.type = 'button'
    name.placeholder = 'Your name (optional)'; name.setAttribute('aria-label', 'Your name (optional)'); name.maxLength = 40; name.autocomplete = 'given-name'
    note.maxLength = 500; note.autocomplete = 'off'
    text.readOnly = true; text.hidden = true; text.setAttribute('aria-label', 'Your votes as text'); text.rows = 8
    acts.append(cp, go); form.append(status, name, note, acts, text); document.querySelector('main').append(form)

    let phase = '', copied = '', turn = 0
    const canSend = () => !!window.VOTES && typeof window.VOTES.send === 'function'
    const change = (f) => { copied = ''; save(f) }
    name.addEventListener('input', () => change((s) => { s.name = name.value })); note.addEventListener('input', () => change((s) => { s.note = note.value }))

    const send = () => {
      if (phase === 'sending') return
      const b = ballot(load()), me = ++turn; phase = 'sending'; copied = ''; paint()
      const late = setTimeout(() => { if (me === turn) { phase = 'slow'; paint() } }, 12000)
      Promise.resolve().then(() => window.VOTES.send(b)).then(() => { if (me === turn) phase = ''; save((s) => { s.sent = JSON.stringify(b) }) }, () => { if (me === turn) { phase = 'failed'; paint() } }).finally(() => clearTimeout(late))
    }
    const message = (s) => {
      const b = ballot(s), out = ['My votes for the ten small worlds' + (b.name ? ', from ' + b.name : ''), '']
      if (b.favourite) out.push('Best one: ' + NAME[b.favourite], '')
      for (const id of Object.keys(b.ratings).sort((x, y) => b.ratings[y] - b.ratings[x])) out.push('★'.repeat(b.ratings[id]) + '☆'.repeat(5 - b.ratings[id]) + ' ' + NAME[id])
      const open = Object.keys(NAME).filter((id) => !b.ratings[id]).sort(); if (open.length) out.push('Not rated: ' + open.map((id) => NAME[id]).join(', '))
      if (b.note) out.push('', `What made ${NAME[b.favourite] || 'the best one'} the best: ${b.note}`)
      return out.join('\n')
    }
    const copy = async () => {
      text.value = message(load()); let done = false
      try { await navigator.clipboard.writeText(text.value); done = true } catch (_) { text.hidden = false; text.select(); try { done = document.execCommand('copy') } catch (_) {} }
      copied = done ? 'yes' : 'by hand'; paint(); if (!done) { text.focus(); text.select() }
    }
    cp.addEventListener('click', copy)
    form.addEventListener('submit', (e) => { e.preventDefault(); if (!canSend()) copy(); else if (phase || !isSent(load())) send() })

    paints.push((s) => {
      const n = count(s), done = isSent(s), can = canSend(), trouble = phase === 'failed' || phase === 'slow', best = NAME[s.favourite]
      form.hidden = !n && !best && !s.sent; form.parentNode.classList.toggle('v-on', !form.hidden)
      write(status, copied === 'yes' ? 'Copied. Paste it into a chat to send it.' : copied ? 'Copy this text and send it by chat.'
        : phase === 'sending' ? 'Sending…' : phase === 'failed' ? (kept ? 'Not sent. Your votes are still saved here.' : 'Not sent. Keep this page open, your votes are only here.')
        : phase === 'slow' ? 'No answer yet, so they may not have arrived.' : done ? 'Sent. Thank you!' : s.sent ? 'You changed something since you sent it.'
        : !can ? 'Sending does not work here. Copy your votes and send them by chat.' : `${n} of ${cells.length} rated. ` + (best ? `${best} is your best one.` : 'Which one gets the crown?'))
      text.hidden = copied !== 'by hand'
      if (document.activeElement !== name) name.value = s.name; if (document.activeElement !== note) note.value = s.note
      note.placeholder = `What made ${best || 'the best one'} the best? (optional)`; note.setAttribute('aria-label', note.placeholder)
      const still = can && !trouble && (done || phase === 'sending')
      write(go, !can ? 'Copy my votes' : phase === 'sending' ? 'Sending…' : trouble ? 'Try again' : done ? 'Sent' : s.sent ? 'Send again' : 'Send my votes'); go.setAttribute('aria-disabled', still); cp.hidden = !can || !trouble
    })
  }
  paint()
  if (cells.length && location.hash === '#send') document.getElementById('send').scrollIntoView({ block: 'nearest' })
})()
