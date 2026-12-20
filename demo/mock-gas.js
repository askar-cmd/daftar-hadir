// TIRUAN server untuk uji tampilan saja (cabang sementara, tidak untuk digabung).
(function () {
  if (!localStorage.getItem("dh_admin_key") && location.search.indexOf("m=") < 0) localStorage.setItem("dh_admin_key", "DEMOKEY12345");
  var LS = "demo_gas_store";
  var store = JSON.parse(localStorage.getItem(LS) || "null") || { props: { ADMIN_KEY: "DEMOKEY12345" }, files: {}, folders: {}, sheets: {}, idc: 0 };
  function persist() { localStorage.setItem(LS, JSON.stringify(store)); }
  function nid(p) { store.idc++; return p + store.idc; }
  function Range(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  Range.prototype.setValues = function (v) { for (var i = 0; i < this.nr; i++) for (var j = 0; j < this.nc; j++) { var row = this.r + i - 1; while (this.sh.data.length <= row) this.sh.data.push([]); var val = v[i][j]; if (typeof val === "string" && val[0] === "'") val = val.slice(1); this.sh.data[row][this.c + j - 1] = val; } return this; };
  Range.prototype.getDisplayValues = function () { var out = []; for (var i = 0; i < this.nr; i++) { var row = []; for (var j = 0; j < this.nc; j++) { var v = (this.sh.data[this.r + i - 1] || [])[this.c + j - 1]; row.push(v == null ? "" : String(v)); } out.push(row); } return out; };
  Range.prototype.setValue = function (v) { return this.setValues([[v]]); };
  ["setNumberFormat", "setFontWeight", "setBackground", "setFontColor"].forEach(function (k) { Range.prototype[k] = function () { return this; }; });
  function sheetApi(sh) { return { setName: function (n) { sh.name = n; return this; }, getRange: function (r, c, nr, nc) { return new Range(sh, r, c, nr || 1, nc || 1); }, getLastRow: function () { for (var i = sh.data.length - 1; i >= 0; i--) if ((sh.data[i] || []).some(function (x) { return x !== "" && x != null; })) return i + 1; return 0; }, getMaxRows: function () { return 1000; }, setFrozenRows: function () {} }; }
  function ssApi(ss) { return { getId: function () { return ss.id; }, getUrl: function () { return "#"; }, getSheets: function () { return ss.sheets.map(sheetApi); }, insertSheet: function () { var s = { name: "S", data: [] }; ss.sheets.push(s); return sheetApi(s); }, getSheetByName: function (n) { var s = ss.sheets.filter(function (x) { return x.name === n; })[0]; return s ? sheetApi(s) : null; } }; }
  function folderApi(f) { return { getId: function () { return f.id; }, getUrl: function () { return "#"; }, createFolder: function (n) { var x = { id: nid("folder"), name: n }; store.folders[x.id] = x; return folderApi(x); }, createFile: function (b) { var x = { id: nid("file"), b64: b.b64, name: b.name }; store.files[x.id] = x; return { getId: function () { return x.id; }, getUrl: function () { return "#"; } }; } }; }
  window.PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return k in store.props ? store.props[k] : null; }, setProperty: function (k, v) { store.props[k] = String(v); } }; } };
  window.SpreadsheetApp = { create: function (n) { var ss = { id: nid("ss"), sheets: [{ name: "Sheet1", data: [] }] }; store.sheets[ss.id] = ss; return ssApi(ss); }, openById: function (id) { if (!store.sheets[id]) throw new Error("no"); return ssApi(store.sheets[id]); } };
  window.DriveApp = { createFolder: function (n) { var x = { id: nid("folder"), name: n }; store.folders[x.id] = x; return folderApi(x); }, getFolderById: function (id) { if (!store.folders[id]) throw new Error("no"); return folderApi(store.folders[id]); }, getFileById: function (id) { var f = store.files[id]; if (!f) throw new Error("no"); return { setTrashed: function () { f.trashed = true; }, getBlob: function () { return { getBytes: function () { return f.b64; } }; } }; } };
  window.Utilities = { getUuid: function () { return crypto.randomUUID(); }, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, computeDigest: function (a, s) { var h = 0, out = []; for (var i = 0; i < 32; i++) { for (var j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j) + i) | 0; out.push((h & 255) - 128); } return out; }, formatDate: function (d) { return d.toISOString().replace("T", " ").slice(0, 19); }, base64Decode: function (s) { return s; }, base64Encode: function (b) { return b; }, newBlob: function (bytes, mime, name) { return { b64: bytes, name: name }; } };
  window.CacheService = { getScriptCache: function () { return { get: function (k) { return (store.cache || {})[k] || null; }, put: function (k, v) { store.cache = store.cache || {}; store.cache[k] = String(v); } }; } };
  window.LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };
  window.ContentService = { MimeType: { JSON: 1 }, createTextOutput: function (t) { return { text: t, setMimeType: function () { return this; } }; } };
  window.Logger = { log: function () {} };
  var xhr = new XMLHttpRequest(); xhr.open("GET", "server/Code.gs", false); xhr.send();
  (0, eval)(xhr.responseText);
  if (!store.props.SPREADSHEET_ID) { window.setup(); persist(); }
  var fetchAsli = window.fetch.bind(window);
  window.fetch = function (u, o) {
    if (String(u).indexOf("script.google.com") < 0) return fetchAsli(u, o);
    var res = JSON.parse(window.doPost({ postData: { contents: o.body } }).text); persist();
    return new Promise(function (r) { setTimeout(function () { r({ ok: true, status: 200, json: function () { return Promise.resolve(res); } }); }, 250); });
  };
})();
