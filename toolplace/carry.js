/* A model file dropped on a page that speaks about publishing goes along to the Publish page and is read there.
   It travels through this browser's own storage (IndexedDB) and is sent nowhere. The Publish page takes it out and deletes the store;
   a file that never got there is deleted when one of these pages is opened again.
     <section data-carry="/toolplace/publish/">   the file may be dropped anywhere on the page; the part that is meant gets .is-over
     XLCarry.take().then(function (file) { ... })  on the Publish page: the file, or null
   Without storage the visitor still lands on the Publish page and drops the file there. */
(function () {
  var NAME = 'xl-carry', STORE = 'file', FRESH = 120000;          // a file left behind by a closed tab is thrown away

  function store(mode, job) {
    return new Promise(function (done, failed) {
      var ask = window.indexedDB.open(NAME, 1);
      ask.onupgradeneeded = function () { ask.result.createObjectStore(STORE); };
      ask.onerror = function () { failed(ask.error); };
      ask.onsuccess = function () {
        var db = ask.result, deal = db.transaction(STORE, mode), result = job(deal.objectStore(STORE));
        deal.oncomplete = function () { db.close(); done(result && result.result); };
        deal.onerror = deal.onabort = function () { db.close(); failed(deal.error); };
      };
    });
  }

  /* The store exists only while a file is on its way: asking for it must not create it. */
  function exists() {
    if (!window.indexedDB) return Promise.resolve(false);
    if (!window.indexedDB.databases) return Promise.resolve(true);
    return window.indexedDB.databases().then(function (all) { return all.some(function (one) { return one.name === NAME; }); });
  }
  function empty() { return exists().then(function (yes) { if (yes) window.indexedDB.deleteDatabase(NAME); }).catch(function () {}); }

  window.XLCarry = {
    put: function (file) { return store('readwrite', function (s) { s.put({ file: file, at: Date.now() }, 'one'); }); },
    take: function () {
      return exists().then(function (yes) { return yes ? store('readwrite', function (s) { var got = s.get('one'); s.delete('one'); return got; }) : null; })
        .then(function (kept) { empty(); return kept && kept.file && Date.now() - kept.at < FRESH ? kept.file : null; })
        .catch(function () { return null; });
    }
  };

  var zone = document.querySelector('[data-carry]'), over = 0;
  if (!zone) return;
  var goal = zone.getAttribute('data-carry');
  if (document.prerendering) document.addEventListener('prerenderingchange', empty, { once: true }); else empty();
  function holds(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
  function mark(on) { over = on ? over : 0; zone.classList.toggle('is-over', on); }
  document.addEventListener('dragenter', function (e) { if (holds(e)) { over++; mark(true); } });
  document.addEventListener('dragleave', function (e) { if (holds(e) && --over <= 0) mark(false); });
  document.addEventListener('dragover', function (e) { if (holds(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  document.addEventListener('drop', function (e) {
    if (!holds(e)) return;
    e.preventDefault();
    var file = e.dataTransfer.files[0];
    mark(false);
    if (!file) return;
    var go = function () { window.location.href = goal; };
    (window.indexedDB ? window.XLCarry.put(file) : Promise.reject()).then(go, go);
  });
})();
