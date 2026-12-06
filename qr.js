/* Leitor de QR code da aba Vigia */
(function () {
  const $ = (id) => document.getElementById(id);
  let stream = null;
  let raf = 0;
  let running = false;
  let detector = null;
  let usandoDetector = false;

  function pararCamera() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (stream) {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      stream = null;
    }
    const v = $("qrVideo");
    if (v) {
      try { v.pause(); } catch (e) {}
      v.srcObject = null;
    }
  }

  function setStatus(msg, isError) {
    const s = $("qrStatus");
    if (!s) return;
    s.textContent = msg || "";
    s.classList.toggle("qr-erro", !!isError);
    s.hidden = !msg;
  }

  function ehUrl(texto) {
    try {
      const u = new URL(texto);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch (e) {
      return false;
    }
  }

  function mostrarResultado(texto) {
    pararCamera();
    const vista = $("qrVista");
    const res = $("qrResultado");
    if (vista) vista.hidden = true;
    if (res) res.hidden = false;
    const el = $("qrTexto");
    if (el) el.textContent = texto;
    const btnAbrir = $("qrAbrir");
    if (btnAbrir) {
      if (ehUrl(texto)) {
        btnAbrir.hidden = false;
        btnAbrir.onclick = function () { window.open(texto, "_blank", "noopener,noreferrer"); };
      } else {
        btnAbrir.hidden = true;
        btnAbrir.onclick = null;
      }
    }
    setStatus("QR code lido.", false);
  }

  function mensagemErro(err) {
    const name = err && err.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "A câmera foi bloqueada. Permita o acesso à câmera nas configurações do navegador.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
      return "Não encontrei uma câmera neste aparelho.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "A câmera está em uso por outro aplicativo. Feche-o e tente de novo.";
    }
    if (name === "SecurityError") {
      return "A câmera só funciona em conexão segura (HTTPS).";
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return "Este navegador não consegue usar a câmera. Tente no Chrome ou no Safari.";
    }
    return "Não foi possível abrir a câmera. Tente de novo.";
  }

  function tick() {
    if (!running) return;
    const v = $("qrVideo");
    const c = $("qrCanvas");
    if (!v || !c || v.readyState < 2 || !v.videoWidth) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const w = v.videoWidth, h = v.videoHeight;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(v, 0, 0, w, h);

    const achou = (texto) => {
      if (texto && running) mostrarResultado(texto);
    };

    if (usandoDetector && detector) {
      detector.detect(c).then((codes) => {
        if (!running) return;
        if (codes && codes.length && codes[0].rawValue) { achou(codes[0].rawValue); return; }
        raf = requestAnimationFrame(tick);
      }).catch(() => { if (running) raf = requestAnimationFrame(tick); });
      return;
    }

    if (typeof jsQR === "function") {
      try {
        const img = ctx.getImageData(0, 0, w, h);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
        if (code && code.data) { achou(code.data); return; }
      } catch (e) {}
    }
    raf = requestAnimationFrame(tick);
  }

  async function iniciarCamera() {
    const vista = $("qrVista");
    const res = $("qrResultado");
    if (vista) vista.hidden = false;
    if (res) res.hidden = true;
    const el = $("qrTexto");
    if (el) el.textContent = "";
    const btnAbrir = $("qrAbrir");
    if (btnAbrir) { btnAbrir.hidden = true; btnAbrir.onclick = null; }
    setStatus("Aponte a câmera para o QR code", false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("Este navegador não consegue usar a câmera. Tente no Chrome ou no Safari.", true);
      return;
    }

    usandoDetector = false;
    detector = null;
    if ("BarcodeDetector" in window) {
      try {
        let ok = true;
        if (typeof BarcodeDetector.getSupportedFormats === "function") {
          const formats = await BarcodeDetector.getSupportedFormats();
          ok = !formats || formats.indexOf("qr_code") !== -1;
        }
        if (ok) {
          detector = new BarcodeDetector({ formats: ["qr_code"] });
          usandoDetector = true;
        }
      } catch (e) { detector = null; usandoDetector = false; }
    }

    pararCamera();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "environment" }
      });
    } catch (e1) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch (e2) {
        setStatus(mensagemErro(e2), true);
        return;
      }
    }

    const v = $("qrVideo");
    v.srcObject = stream;
    v.setAttribute("playsinline", "true");
    v.muted = true;
    try { await v.play(); } catch (e) {
      setStatus("Não consegui ligar a câmera. Tente de novo.", true);
      pararCamera();
      return;
    }
    running = true;
    raf = requestAnimationFrame(tick);
  }

  function abrir() {
    const m = $("qrModal");
    if (!m) return;
    m.hidden = false;
    document.body.classList.add("qr-aberto");
    iniciarCamera();
    const f = $("qrFechar");
    if (f) try { f.focus(); } catch (e) {}
  }

  function fechar() {
    pararCamera();
    const m = $("qrModal");
    if (m) m.hidden = true;
    document.body.classList.remove("qr-aberto");
    const vista = $("qrVista");
    const res = $("qrResultado");
    if (vista) vista.hidden = false;
    if (res) res.hidden = true;
    setStatus("", false);
  }

  function copiar() {
    const texto = ($("qrTexto") && $("qrTexto").textContent) || "";
    if (!texto) return;
    const ok = () => setStatus("Conteúdo copiado.", false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(ok).catch(fallback);
    } else fallback();
    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) {}
      ta.remove();
    }
  }

  const btn = $("btnQr");
  if (btn) btn.addEventListener("click", abrir);
  const fecharBtn = $("qrFechar");
  if (fecharBtn) fecharBtn.addEventListener("click", fechar);
  const copiarBtn = $("qrCopiar");
  if (copiarBtn) copiarBtn.addEventListener("click", copiar);
  const outroBtn = $("qrOutro");
  if (outroBtn) outroBtn.addEventListener("click", iniciarCamera);
  document.addEventListener("keydown", (e) => {
    const m = $("qrModal");
    if (e.key === "Escape" && m && !m.hidden) fechar();
  });

  // expõe um gancho só para testes automatizados
  window.__vigiaQr = { abrir, fechar, mostrarResultado, ehUrl, pararCamera };
})();
