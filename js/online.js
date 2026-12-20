/**
 * Modul Online: penghubung ke server Google Apps Script
 * (data di Google Sheet, tanda tangan di Google Drive pemilik).
 *
 * - Peserta: membuka link ?m=<id>, mengisi data + tanda tangan, lalu mengirim.
 * - Penyelenggara: perlu Kunci Admin (disimpan di perangkat ini saja) untuk
 *   menyimpan kegiatan, melihat dan menghapus peserta.
 */
(function () {
  "use strict";

  const LS_ADMIN_KEY = "dh_admin_key";

  const Online = {
    url: "",
    available: false,

    init() {
      const cfg = window.APP_CONFIG || {};
      const url = String(cfg.SERVER_URL || "").trim();
      this.url = /^https:\/\/script\.google(usercontent)?\.com\//.test(url) ? url : "";
      this.available = !!this.url;
      return this.available;
    },

    getAdminKey() {
      try { return localStorage.getItem(LS_ADMIN_KEY) || ""; } catch (e) { return ""; }
    },
    setAdminKey(k) {
      try {
        if (k) localStorage.setItem(LS_ADMIN_KEY, k);
        else localStorage.removeItem(LS_ADMIN_KEY);
      } catch (e) { /* abaikan */ }
    },
    hasAdmin() {
      return this.available && !!this.getAdminKey();
    },

    /** Kirim permintaan ke server. Hasil: objek JSON; galat dilempar dengan .code. */
    call(action, payload, opts) {
      if (!this.available) return Promise.reject(Object.assign(new Error("Server belum diatur."), { code: "NO_SERVER" }));
      const body = Object.assign({ action: action }, payload || {});
      if (opts && opts.admin) body.adminKey = this.getAdminKey();
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 45000) : null;
      return fetch(this.url, {
        method: "POST",
        // text/plain agar tidak memicu preflight CORS di Apps Script
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body),
        redirect: "follow",
        signal: ctrl ? ctrl.signal : undefined
      }).then((r) => {
        if (!r.ok) throw new Error("Server menjawab " + r.status);
        return r.json();
      }).then((res) => {
        if (!res || !res.ok) {
          throw Object.assign(new Error((res && res.error) || "Permintaan gagal."), { code: res && res.code });
        }
        return res;
      }).catch((e) => {
        if (e && e.name === "AbortError") throw Object.assign(new Error("Server terlalu lama menjawab."), { code: "TIMEOUT" });
        if (e && !e.code && /Failed to fetch|NetworkError|Load failed/i.test(e.message || "")) {
          throw Object.assign(new Error("Tidak dapat terhubung. Periksa koneksi internet."), { code: "NETWORK" });
        }
        throw e;
      }).finally(() => { if (timer) clearTimeout(timer); });
    },

    ping() { return this.call("ping", {}, { admin: true }); },
    info(id, extra) { return this.call("info", Object.assign({ id: id }, extra || {})); },
    saveMeeting(m) {
      return this.call("saveMeeting", {
        meeting: {
          id: m.id, judul: m.judul, tanggal: m.tanggal, waktuMulai: m.waktuMulai,
          waktuSelesai: m.waktuSelesai, zonaWaktu: m.zonaWaktu || "WITA", mode: m.mode, tempat: m.tempat, pimpinan: m.pimpinan,
          pimpinanNip: m.pimpinanNip || "", notulis: m.notulis, notulisNip: m.notulisNip || "", agenda: m.agenda, linkZoom: m.linkZoom, idRapat: m.idRapat,
          passcode: m.passcode, status: m.status
        }
      }, { admin: true });
    },
    listMeetings() { return this.call("listMeetings", {}, { admin: true }); },
    deleteMeeting(id) { return this.call("deleteMeeting", { id: id }, { admin: true }); },
    listPeserta(id, known) { return this.call("listPeserta", { id: id, known: known || [] }, { admin: true }); },
    /** Tanda tangan Pimpinan Rapat / Notulis: lewat token link, atau sebagai penyelenggara. */
    signOfficial(id, peran, ttd, token) {
      const payload = { id: id, peran: peran, ttd: ttd };
      if (token) payload.k = token;
      return this.call("signOfficial", payload, { admin: !token });
    },
    listPejabat() { return this.call("listPejabat", {}, { admin: true }); },
    savePejabat(item) { return this.call("savePejabat", { item: item }, { admin: true }); },
    deletePejabat(id) { return this.call("deletePejabat", { id: id }, { admin: true }); },
    /** Cari data peserta dari kehadiran sebelumnya (kunci NIP/NIDN/NIM). */
    cari(id, nip, asAdmin, jenis) { return this.call("cari", { id: id, nip: nip, jenis: jenis || "NIP" }, { admin: !!asAdmin }); },
    listReferensi() { return this.call("listReferensi", {}); },
    saveReferensi(item) { return this.call("saveReferensi", { item: item }, { admin: true }); },
    deleteReferensi(id) { return this.call("deleteReferensi", { id: id }, { admin: true }); },
    deletePeserta(id, pid) { return this.call("deletePeserta", { id: id, pid: pid }, { admin: true }); },
    /** Kirim kehadiran. asAdmin=true dipakai penyelenggara (pid tetap). */
    submit(id, peserta, ttd, opts) {
      opts = opts || {};
      const payload = { id: id, peserta: peserta, ttd: ttd };
      if (opts.pid) payload.pid = opts.pid;
      return this.call("submit", payload, { admin: !!opts.asAdmin });
    }
  };

  window.Online = Online;
})();
