/* Reactions and notes under each post. Plain JS, no dependencies.
   Counts are public at once; a name or note shows only after the author approves it.
   Everything that comes from the API is written as plain text (textContent only), so it can never inject markup. */
(function () {
  var root = document.getElementById('engage')
  if (!root || !window.fetch) return
  var slug = root.getAttribute('data-slug'), api = root.getAttribute('data-api')
  var url = api + '/v1/posts/' + encodeURIComponent(slug) + '/feedback'
  var KINDS = [['useful', '👍', 'Useful'], ['love', '🔥', 'Great'], ['learned', '💡', 'Learned something']]
  var KEY = 'engage:' + slug
  var mine = read()
  var formShownAt = 0

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch (e) { return {} } }
  function save(v) { mine = v; try { localStorage.setItem(KEY, JSON.stringify(v)) } catch (e) { /* private mode: still works for this visit */ } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n }
  function icon(kind) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === kind) return KINDS[i][1]; return '' }

  var bar = el('div', 'engage-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'React to this note')
  var formBox = el('div', 'engage-form-box')
  var notes = el('ul', 'engage-notes')
  var status = el('p', 'engage-status muted'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite')
  root.appendChild(bar); root.appendChild(formBox); root.appendChild(status); root.appendChild(notes)

  var buttons = {}
  KINDS.forEach(function (k) {
    var b = el('button', 'engage-btn'); b.type = 'button'
    b.appendChild(el('span', 'engage-emoji', k[1])); b.appendChild(el('span', 'engage-label', k[2])); b.appendChild(el('span', 'engage-count', '0'))
    b.addEventListener('click', function () { react(k[0]) })
    buttons[k[0]] = b; bar.appendChild(b)
  })

  function paint(d) {
    KINDS.forEach(function (k) {
      var b = buttons[k[0]]
      b.querySelector('.engage-count').textContent = String((d.counts && d.counts[k[0]]) || 0)
      b.setAttribute('aria-pressed', String(mine.kind === k[0]))
    })
    notes.textContent = ''
    ;(d.notes || []).forEach(function (n) {
      var li = el('li', 'engage-note')
      var head = el('p', 'engage-note-head')
      head.appendChild(el('strong', null, n.name)); head.appendChild(document.createTextNode(' ' + icon(n.kind) + (n.note ? '' : ' reacted')))
      li.appendChild(head)
      if (n.note) li.appendChild(el('p', 'engage-note-text', n.note))
      notes.appendChild(li)
    })
  }

  function post(body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'failed'); return j }) })
  }

  function react(kind) {
    status.textContent = ''
    post({ kind: kind }).then(function (d) {
      save({ kind: kind, name: mine.name || '', sent: mine.sent })
      paint(d)
      if (!mine.sent) showForm()
    }).catch(function (e) { status.textContent = 'Could not save that: ' + e.message + '.' })
  }

  function showForm() {
    if (formBox.firstChild) return
    formShownAt = Date.now()
    var f = el('form', 'engage-form'); f.setAttribute('aria-label', 'Add your name and a note')
    f.appendChild(el('p', 'engage-ask', 'Thanks. Add your name so I know who to thank, and a note if you like.'))
    var name = el('input'); name.type = 'text'; name.maxLength = 40; name.required = true; name.placeholder = 'Your name'; name.autocomplete = 'given-name'; name.value = mine.name || ''
    name.setAttribute('aria-label', 'Your name')
    var note = el('textarea'); note.maxLength = 500; note.rows = 3; note.placeholder = 'What worked, what did not, what is missing (optional, no links)'
    note.setAttribute('aria-label', 'Your note')
    var trap = el('div', 'engage-trap'); trap.setAttribute('aria-hidden', 'true')
    var hp = el('input'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; trap.appendChild(hp)
    var send = el('button', 'btn', 'Send'); send.type = 'submit'
    var skip = el('button', 'engage-skip', 'No thanks'); skip.type = 'button'
    var row = el('div', 'engage-row'); row.appendChild(send); row.appendChild(skip)
    f.appendChild(name); f.appendChild(note); f.appendChild(trap); f.appendChild(row)
    f.appendChild(el('p', 'engage-privacy muted', 'Your name and note are shown publicly after I approve them. No email is asked for. To stop double votes the server keeps a one-way hash of your network address, never the address itself.'))
    skip.addEventListener('click', function () { formBox.textContent = '' })
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); send.disabled = true; status.textContent = ''
      post({ kind: mine.kind, name: name.value, note: note.value, website: hp.value, elapsed: Date.now() - formShownAt })
        .then(function (d) {
          save({ kind: mine.kind, name: name.value.trim(), sent: true })
          formBox.textContent = ''; paint(d)
          status.textContent = d.pending ? 'Thank you, ' + name.value.trim() + '. Your note will appear once I have read it.' : 'Thank you.'
        })
        .catch(function (e) { send.disabled = false; status.textContent = e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.' })
    })
    formBox.appendChild(f)
    name.focus()
  }

  fetch(url).then(function (r) { if (!r.ok) throw new Error('x'); return r.json() }).then(paint).catch(function () {
    root.hidden = true // API unreachable: show nothing rather than a broken widget
  })
})()
