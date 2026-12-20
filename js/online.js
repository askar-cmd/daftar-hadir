/**
 * Modul Online — integrasi Firebase Realtime Database.
 * Menghubungkan perangkat peserta (HP) dengan pengatur rapat (admin) lewat
 * link unik per kegiatan (?m=<id>). Semua tanda tangan peserta terkumpul
 * ke node /meetings/<id>/participants.
 */
(function () {
  "use strict";

  const Online = {
    available: false,
    db: null,
    _listeners: {},

    init() {
      if (this.available) return true;
      if (!window.firebase || !window.firebase.database) {
        console.warn("Firebase SDK tidak termuat.");
        return false;
      }
      const cfg = window.FIREBASE_CONFIG;
      if (!cfg || !cfg.databaseURL || cfg.databaseURL.indexOf("ISI_") === 0) {
        console.warn("Firebase belum dikonfigurasi (isi js/firebase-config.js).");
        return false;
      }
      try {
        this.app = window.firebase.initializeApp(cfg);
        this.db = window.firebase.database();
        this.available = true;
        return true;
      } catch (e) {
        console.error("Gagal init Firebase:", e);
        return false;
      }
    },

    _meetingRef(id) {
      return this.db.ref("meetings/" + id);
    },
    _participantsRef(id) {
      return this._meetingRef(id).child("participants");
    },

    /** Simpan info kegiatan ke Firebase agar peserta bisa melihat judulnya. */
    syncInfo(m) {
      if (!this.available || !m || !m.id) return Promise.resolve();
      return this._meetingRef(m.id).child("info").set({
        judul: m.judul || "",
        tanggal: m.tanggal || "",
        waktuMulai: m.waktuMulai || "",
        waktuSelesai: m.waktuSelesai || "",
        mode: m.mode || "Luring",
        tempat: m.tempat || "",
        pimpinan: m.pimpinan || "",
        notulis: m.notulis || "",
        agenda: m.agenda || "",
        linkZoom: m.linkZoom || "",
        idRapat: m.idRapat || "",
        passcode: m.passcode || "",
        createdAt: m.createdAt || Date.now()
      }).catch((e) => console.warn("syncInfo gagal:", e));
    },

    /** Peserta mengirim tanda tangan. Menghasilkan kunci unik. */
    submitSignature(mId, p) {
      if (!this.available) return Promise.reject(new Error("Online belum aktif"));
      return this._participantsRef(mId).push({
        nama: p.nama || "",
        nip: p.nip || "",
        jabatan: p.jabatan || "",
        instansi: p.instansi || "",
        ttd: p.ttd || "",
        ttdTs: p.ttdTs || Date.now(),
        byParticipant: true,
        submittedAt: Date.now()
      });
    },

    /** Subscribe kiriman peserta. cb(obj) dipanggil dgn map participants. */
    subscribeParticipants(mId, cb) {
      if (!this.available) return;
      const ref = this._participantsRef(mId);
      const handler = (snap) => cb(snap.val() || {});
      ref.on("value", handler);
      this._listeners[mId] = ref;
    },

    unsubscribe(mId) {
      const ref = this._listeners[mId];
      if (ref) { ref.off(); delete this._listeners[mId]; }
    },

    resolveInfo(mId) {
      if (!this.available) return Promise.resolve(null);
      return this._meetingRef(mId).child("info").once("value")
        .then((snap) => snap.val())
        .catch(() => null);
    }
  };

  window.Online = Online;
})();
