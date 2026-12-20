/**
 * SignaturePad — modul menandatangani di layar sentuh (canvas).
 * Mendukung pointer events (sentuh, tetikus, stylus) + scaling devicePixelRatio.
 */
(function () {
  "use strict";

  const InkColor = "#12233a";
  const InkWidth = 2.4;

  function SignaturePad(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.drawing = false;
    this.isEmpty = true;
    this.last = null;

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp = this._onUp.bind(this);
    this._resize = this._resize.bind(this);

    this._resize();
    this._bind();
  }

  SignaturePad.prototype._bind = function () {
    const c = this.canvas;
    c.addEventListener("pointerdown", this._onDown);
    c.addEventListener("pointermove", this._onMove);
    c.addEventListener("pointerup", this._onUp);
    c.addEventListener("pointercancel", this._onUp);
    window.addEventListener("resize", this._resize);
  };

  SignaturePad.prototype._resize = function () {
    const c = this.canvas;
    const dpr = (window.devicePixelRatio || 1);
    const rect = c.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const prevData = this.isEmpty ? null : this.toDataURL();
    c.width = w * dpr;
    c.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.lineWidth = InkWidth;
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = InkColor;
    if (prevData) {
      const img = new Image();
      img.onload = () => {
        this.ctx.drawImage(img, 0, 0, w, h);
        this.isEmpty = false;
      };
      img.src = prevData;
    }
  };

  SignaturePad.prototype._getPos = function (e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  SignaturePad.prototype._onDown = function (e) {
    e.preventDefault();
    this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
    const p = this._getPos(e);
    this.drawing = true;
    this.last = p;
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.stroke();
    this.isEmpty = false;
    this._notifyChange();
  };

  SignaturePad.prototype._onMove = function (e) {
    if (!this.drawing) return;
    e.preventDefault();
    const p = this._getPos(e);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(this.last.x, this.last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    this.last = p;
    this._notifyChange();
  };

  SignaturePad.prototype._onUp = function (e) {
    if (!this.drawing) return;
    this.drawing = false;
    this.last = null;
    this._notifyChange();
  };

  SignaturePad.prototype.clear = function () {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
    this.drawing = false;
    this.last = null;
    this.isEmpty = true;
    this._notifyChange();
  };

  SignaturePad.prototype.toDataURL = function () {
    return this.canvas.toDataURL("image/png");
  };

  /** PNG ringkas: diperkecil ke lebar maksimum (default 600 px) agar hemat kuota dan cepat dikirim. */
  SignaturePad.prototype.toCompactDataURL = function (maxW) {
    maxW = maxW || 600;
    const c = this.canvas;
    const scale = Math.min(1, maxW / Math.max(1, c.width));
    if (scale >= 1) return this.toDataURL();
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(c.width * scale));
    t.height = Math.max(1, Math.round(c.height * scale));
    const tctx = t.getContext("2d");
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = "high";
    tctx.drawImage(c, 0, 0, t.width, t.height);
    return t.toDataURL("image/png");
  };

  SignaturePad.prototype.loadDataURL = function (dataURL) {
    const img = new Image();
    const self = this;
    img.onload = function () {
      const dpr = window.devicePixelRatio || 1;
      self.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      self.ctx.drawImage(img, 0, 0, self.canvas.offsetWidth, self.canvas.offsetHeight);
      self.isEmpty = false;
      self._notifyChange();
    };
    img.src = dataURL;
  };

  SignaturePad.prototype._notifyChange = function () {
    if (typeof this.onChange === "function") this.onChange();
  };

  SignaturePad.prototype.destroy = function () {
    const c = this.canvas;
    c.removeEventListener("pointerdown", this._onDown);
    c.removeEventListener("pointermove", this._onMove);
    c.removeEventListener("pointerup", this._onUp);
    c.removeEventListener("pointercancel", this._onUp);
    window.removeEventListener("resize", this._resize);
  };

  window.SignaturePad = SignaturePad;
})();
