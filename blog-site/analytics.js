/* GA4 for blog.buildwithkulshresth.com. Same property and consent rule as the portfolio:
   visitors on European time zones must opt in; everyone else is measured unless they declined.
   The measurement ID is public (it is visible in page source). Empty string disables everything. */
(function () {
  var ID = 'G-NJTQN165Z3', KEY = 'analytics-consent', loaded = false
  if (!ID || navigator.webdriver === true) return

  function needsConsent() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      return tz.indexOf('Europe/') === 0 || ['Atlantic/Reykjavik', 'Atlantic/Canary', 'Atlantic/Madeira', 'Atlantic/Azores'].indexOf(tz) !== -1
    } catch (e) { return false }
  }
  function stored() { try { var v = localStorage.getItem(KEY); return v === 'granted' || v === 'denied' ? v : null } catch (e) { return null } }
  function allowed() { return needsConsent() ? stored() === 'granted' : stored() !== 'denied' }

  function send(name, params) { if (allowed()) { load(); window.gtag('event', name, params || {}) } }
  function pageView() { send('page_view', { page_title: document.title, page_location: location.href, page_path: location.pathname }) }

  function load() {
    if (loaded || !allowed()) return
    loaded = true
    window.dataLayer = window.dataLayer || []
    window.gtag = function () { window.dataLayer.push(arguments) }
    window.gtag('js', new Date())
    window.gtag('config', ID, { send_page_view: false, anonymize_ip: true })
    var s = document.createElement('script')
    s.async = true
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID)
    document.head.appendChild(s)
  }

  function banner() {
    var b = document.createElement('div')
    b.className = 'consent'
    b.setAttribute('role', 'dialog')
    b.setAttribute('aria-label', 'Analytics consent')
    b.innerHTML = '<p>This site uses Google Analytics to count visits. Allow analytics cookies? <a href="https://buildwithkulshresth.com/privacy">Privacy</a></p>' +
      '<div><button type="button" data-v="granted">Allow</button><button type="button" data-v="denied">No thanks</button></div>'
    b.addEventListener('click', function (e) {
      var v = e.target && e.target.getAttribute && e.target.getAttribute('data-v')
      if (!v) return
      try { localStorage.setItem(KEY, v) } catch (x) { /* private mode: lasts for this view only */ }
      b.remove()
      if (v === 'granted') { load(); pageView() }
    })
    document.body.appendChild(b)
  }

  // One delegated listener: cta_click for data-cta and mailto links, outbound_click for other sites.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null
    if (!a) return
    var path = location.pathname, cta = a.getAttribute('data-cta')
    if (cta || a.protocol === 'mailto:') send('cta_click', { cta_name: cta || 'mailto', link_url: a.href, page_path: path })
    else if (a.host && a.host !== location.host) send('outbound_click', { link_url: a.href, link_domain: a.host, page_path: path })
  })

  function start() {
    if (needsConsent() && stored() === null) banner()
    else pageView()
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start()
})()
