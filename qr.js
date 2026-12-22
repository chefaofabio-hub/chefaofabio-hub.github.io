/* Leitor de QR code e leitor de código de barras da aba Vigia */
(function () {
  const $ = (id) => document.getElementById(id);
  let stream = null;
  let raf = 0;
  let running = false;
  let detector = null;
  let usandoDetector = false;
  let sessao = 0;          // muda a cada abertura/fechamento, para descartar respostas atrasadas da câmera
  let modo = "qr";         // "qr" ou "barras"

  // ---------- código de barras ----------
  const FORMATOS_BARRAS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar"];
  const NOMES_FORMATO = {
    ean_13: "EAN-13", ean_8: "EAN-8", upc_a: "UPC-A", upc_e: "UPC-E", code_128: "Code 128",
    code_39: "Code 39", code_93: "Code 93", itf: "ITF (boleto)", codabar: "Codabar"
  };
  const ZXING_URLS = [
    "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js",
    "https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js"
  ];
  let usandoZxing = false;
  let zxingLeitor = null;
  let zxingPromessa = null;
  let barrasUltimoT = 0;
  let barrasCandidato = "";
  let barrasVezes = 0;

  function pararCamera() {
    running = false;
    sessao++;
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

  function mostrarResultado(texto, formato) {
    pararCamera();
    const vista = $("qrVista");
    const res = $("qrResultado");
    if (vista) vista.hidden = true;
    if (res) res.hidden = false;
    const el = $("qrTexto");
    if (el) el.textContent = texto;
    const badge = $("qrFormato");
    if (badge) {
      if (modo === "barras" && formato) {
        badge.textContent = NOMES_FORMATO[formato] || String(formato).toUpperCase().replace(/_/g, "-");
        badge.hidden = false;
      } else {
        badge.textContent = "";
        badge.hidden = true;
      }
    }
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
    setStatus(modo === "barras" ? "Código de barras lido." : "QR code lido.", false);
    if (modo === "barras") identificarBarras(texto, formato || "");
    else limparInfo();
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

  // Só aceita um código de barras quando a mesma leitura aparece 2 vezes seguidas (evita leitura errada).
  function confirmarBarras(texto, formato) {
    if (!texto || !running) return false;
    const chave = (formato || "") + "|" + texto;
    if (chave === barrasCandidato) barrasVezes++;
    else { barrasCandidato = chave; barrasVezes = 1; }
    if (barrasVezes >= 2) {
      mostrarResultado(texto, formato || "");
      return true;
    }
    return false;
  }

  function carregarScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { try { s.remove(); } catch (e) {} reject(new Error("falha ao carregar " + src)); };
      document.head.appendChild(s);
    });
  }

  function carregarZxing() {
    if (window.ZXing && window.ZXing.MultiFormatReader) return Promise.resolve(window.ZXing);
    if (zxingPromessa) return zxingPromessa;
    zxingPromessa = (async () => {
      let ultimoErro = null;
      for (const url of ZXING_URLS) {
        try {
          await carregarScript(url);
          if (window.ZXing && window.ZXing.MultiFormatReader) return window.ZXing;
        } catch (e) { ultimoErro = e; }
      }
      zxingPromessa = null;
      throw ultimoErro || new Error("ZXing indisponível");
    })();
    return zxingPromessa;
  }

  function prepararZxing(Z) {
    const F = Z.BarcodeFormat;
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.CODE_93, F.ITF, F.CODABAR]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const leitor = new Z.MultiFormatReader();
    leitor.setHints(hints);
    zxingLeitor = { Z, leitor };
  }

  function zxingNomeFormato(f) {
    try { return String(zxingLeitor.Z.BarcodeFormat[f] || "").toLowerCase(); } catch (e) { return ""; }
  }

  function lerZxing(canvas) {
    if (!zxingLeitor) return null;
    const Z = zxingLeitor.Z;
    let lum;
    try { lum = new Z.HTMLCanvasElementLuminanceSource(canvas); } catch (e) { return null; }
    const tentar = (fonte) => {
      try {
        const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(fonte));
        const r = zxingLeitor.leitor.decodeWithState(bmp);
        if (r && r.getText()) return { texto: r.getText(), formato: zxingNomeFormato(r.getBarcodeFormat()) };
      } catch (e) {}
      try { zxingLeitor.leitor.reset(); } catch (e) {}
      return null;
    };
    let r = tentar(lum);
    if (!r) {
      try { r = tentar(new Z.InvertedLuminanceSource(lum)); } catch (e) {}
    }
    return r;
  }

  function proximoQuadro(atraso) {
    if (!running) return;
    if (atraso) raf = requestAnimationFrame(() => setTimeout(() => { if (running) tick(); }, atraso));
    else raf = requestAnimationFrame(tick);
  }

  function tickBarras(c, ctx, w, h) {
    const agora = Date.now();
    if (agora - barrasUltimoT < 110) { proximoQuadro(); return; }
    barrasUltimoT = agora;

    if (usandoDetector && detector) {
      detector.detect(c).then((codes) => {
        if (!running) return;
        if (codes && codes.length) {
          for (const code of codes) {
            if (code && code.rawValue && FORMATOS_BARRAS.indexOf(code.format) !== -1) {
              if (confirmarBarras(code.rawValue, code.format)) return;
              proximoQuadro();
              return;
            }
          }
        }
        proximoQuadro();
      }).catch(() => proximoQuadro());
      return;
    }

    if (usandoZxing) {
      const r = lerZxing(c);
      if (r && confirmarBarras(r.texto, r.formato)) return;
    }
    proximoQuadro();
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

    if (modo === "barras") { tickBarras(c, ctx, w, h); return; }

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

  async function prepararDetectorQr() {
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
  }

  // true = pronto para ler; false = sem leitor disponível
  async function prepararLeitorBarras() {
    usandoDetector = false;
    detector = null;
    usandoZxing = false;
    if ("BarcodeDetector" in window) {
      try {
        let formatos = FORMATOS_BARRAS.slice();
        if (typeof BarcodeDetector.getSupportedFormats === "function") {
          const sup = await BarcodeDetector.getSupportedFormats();
          if (sup && sup.length) formatos = FORMATOS_BARRAS.filter((f) => sup.indexOf(f) !== -1);
        }
        // precisa ler pelo menos EAN-13 e ITF (boleto); senão usa o leitor ZXing
        if (formatos.indexOf("ean_13") !== -1 && formatos.indexOf("itf") !== -1) {
          detector = new BarcodeDetector({ formats: formatos });
          usandoDetector = true;
          return true;
        }
      } catch (e) { detector = null; usandoDetector = false; }
    }
    try {
      const Z = await carregarZxing();
      prepararZxing(Z);
      usandoZxing = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  function aplicarModo() {
    const barras = modo === "barras";
    const tit = $("qrTit");
    if (tit) tit.textContent = barras ? "Leitor de código de barras" : "Ler QR code";
    const m = $("qrModal");
    if (m) m.classList.toggle("modo-barras", barras);
    const badge = $("qrFormato");
    if (badge && !barras) { badge.hidden = true; badge.textContent = ""; }
  }

  async function iniciarCamera() {
    const minha = ++sessao;
    aplicarModo();
    const vista = $("qrVista");
    const res = $("qrResultado");
    if (vista) vista.hidden = false;
    if (res) res.hidden = true;
    const el = $("qrTexto");
    if (el) el.textContent = "";
    const btnAbrir = $("qrAbrir");
    if (btnAbrir) { btnAbrir.hidden = true; btnAbrir.onclick = null; }
    limparInfo();
    const barras = modo === "barras";
    barrasCandidato = "";
    barrasVezes = 0;
    barrasUltimoT = 0;
    setStatus(barras ? "Aponte a câmera para o código de barras" : "Aponte a câmera para o QR code", false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("Este navegador não consegue usar a câmera. Tente no Chrome ou no Safari.", true);
      return;
    }

    if (barras) {
      const pronto = await prepararLeitorBarras();
      const m = $("qrModal");
      if (minha !== sessao || !m || m.hidden) return;
      if (!pronto) {
        setStatus("Não consegui carregar o leitor de código de barras. Verifique a internet e tente de novo.", true);
        return;
      }
    } else {
      await prepararDetectorQr();
      const m = $("qrModal");
      if (minha !== sessao || !m || m.hidden) return;
    }

    pararCamera();
    const minhaCam = sessao;
    let novoStream = null;
    try {
      novoStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: barras
          ? { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: "environment" }
      });
    } catch (e1) {
      try {
        novoStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      } catch (e2) {
        if (minhaCam === sessao) setStatus(mensagemErro(e2), true);
        return;
      }
    }
    const modal = $("qrModal");
    if (minhaCam !== sessao || !modal || modal.hidden) {
      // fechou enquanto a câmera abria: desliga para não ficar ligada
      novoStream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      return;
    }
    stream = novoStream;

    const v = $("qrVideo");
    v.srcObject = stream;
    v.setAttribute("playsinline", "true");
    v.muted = true;
    try { await v.play(); } catch (e) {
      if (minhaCam === sessao || !stream) {
        setStatus("Não consegui ligar a câmera. Tente de novo.", true);
        pararCamera();
      }
      return;
    }
    if (minhaCam !== sessao) return;
    running = true;
    raf = requestAnimationFrame(tick);
  }

  function abrirModo(novoModo) {
    const m = $("qrModal");
    if (!m) return;
    modo = novoModo;
    aplicarModo();
    m.hidden = false;
    document.body.classList.add("qr-aberto");
    iniciarCamera();
    const f = $("qrFechar");
    if (f) try { f.focus(); } catch (e) {}
  }

  function abrir() { abrirModo("qr"); }
  function abrirBarras() { abrirModo("barras"); }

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
  const btnBarras = $("btnBar");
  if (btnBarras) btnBarras.addEventListener("click", abrirBarras);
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
  window.addEventListener("pagehide", () => { pararCamera(); });


  // ---------- identificação do código de barras (produto, boleto, nota fiscal) ----------
  let identSeq = 0;

  const BANCOS = {
    "001": "Banco do Brasil", "003": "Banco da Amazônia", "004": "Banco do Nordeste", "021": "Banestes",
    "033": "Santander", "041": "Banrisul", "047": "Banese", "070": "BRB", "077": "Banco Inter",
    "084": "Uniprime", "085": "Ailos", "097": "Credisis", "099": "Uniprime Central", "104": "Caixa Econômica Federal",
    "133": "Cresol", "136": "Unicred", "197": "Stone", "208": "BTG Pactual", "212": "Banco Original",
    "218": "BS2", "237": "Bradesco", "246": "Banco ABC Brasil", "260": "Nubank", "290": "PagBank",
    "318": "Banco BMG", "323": "Mercado Pago", "336": "C6 Bank", "341": "Itaú", "380": "PicPay",
    "389": "Banco Mercantil", "422": "Safra", "461": "Asaas", "637": "Banco Sofisa", "655": "Banco Votorantim",
    "707": "Banco Daycoval", "745": "Citibank", "748": "Sicredi", "756": "Sicoob"
  };

  const SEGMENTOS = {
    "1": "Prefeituras (IPTU, taxas)", "2": "Saneamento (água)", "3": "Energia elétrica e gás",
    "4": "Telecomunicações", "5": "Órgãos governamentais (tributos)", "6": "Carnês e assemelhados",
    "7": "Multas de trânsito", "9": "Uso exclusivo do banco"
  };

  const UFS = {
    "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
    "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA",
    "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS",
    "50": "MS", "51": "MT", "52": "GO", "53": "DF"
  };

  const MODELOS_DFE = { "55": "NF-e (nota fiscal eletrônica)", "65": "NFC-e (nota fiscal ao consumidor)", "57": "CT-e (conhecimento de transporte)", "67": "CT-e OS", "58": "MDF-e (manifesto de documentos fiscais)" };

  function mod10(s) {
    let soma = 0, peso = 2;
    for (let i = s.length - 1; i >= 0; i--) {
      let p = Number(s[i]) * peso;
      if (p > 9) p = Math.floor(p / 10) + (p % 10);
      soma += p;
      peso = peso === 2 ? 1 : 2;
    }
    return (10 - (soma % 10)) % 10;
  }

  function mod11Resto(s) {
    let soma = 0, peso = 2;
    for (let i = s.length - 1; i >= 0; i--) {
      soma += Number(s[i]) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    return soma % 11;
  }

  function dvGeralBoleto(s) { // s = 43 dígitos sem o DV geral
    const dv = 11 - mod11Resto(s);
    return (dv === 0 || dv === 10 || dv === 11) ? 1 : dv;
  }

  function dvArrecadacaoMod11(s) {
    const r = mod11Resto(s);
    if (r === 0 || r === 1) return 0;
    if (r === 10) return 1;
    return 11 - r;
  }

  function dvNfe(s) {
    const dv = 11 - mod11Resto(s);
    return dv >= 10 ? 0 : dv;
  }

  function reais(centavos) {
    const v = Number(centavos) / 100;
    try { return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
    catch (e) { return "R$ " + v.toFixed(2).replace(".", ","); }
  }

  function dataBR(d) {
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + d.getUTCFullYear();
  }

  // Fator de vencimento: base 07/10/1997; em 22/02/2025 o fator chegou a 9999 e voltou para 1000.
  function vencimentoBoleto(fator) {
    const f = Number(fator);
    if (!f) return "Sem vencimento (fator 0000)";
    const DIA = 86400000;
    const antigo = new Date(Date.UTC(1997, 9, 7) + f * DIA);
    const novo = new Date(Date.UTC(2025, 1, 22) + (f - 1000) * DIA);
    const reset = Date.UTC(2025, 1, 22);
    if (novo.getTime() < reset) return dataBR(antigo);
    const hoje = Date.now();
    return dataBR(Math.abs(novo.getTime() - hoje) < Math.abs(antigo.getTime() - hoje) ? novo : antigo);
  }

  function analisarBoletoBancario(c) {
    const banco = c.slice(0, 3);
    const dv = c[4];
    const fator = c.slice(5, 9);
    const valor = c.slice(9, 19);
    const livre = c.slice(19, 44);
    const dvOk = String(dvGeralBoleto(c.slice(0, 4) + c.slice(5))) === dv;
    const c1 = banco + c[3] + livre.slice(0, 5);
    const c2 = livre.slice(5, 15);
    const c3 = livre.slice(15, 25);
    const linha = c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + dv + fator + valor;
    const linhaFmt = linha.slice(0, 5) + "." + linha.slice(5, 10) + " " +
      linha.slice(10, 15) + "." + linha.slice(15, 21) + " " +
      linha.slice(21, 26) + "." + linha.slice(26, 32) + " " +
      linha.slice(32, 33) + " " + linha.slice(33);
    return {
      tipo: "boleto", bancoCod: banco, banco: BANCOS[banco] || ("Banco código " + banco),
      valor: Number(valor) ? reais(valor) : "Sem valor definido no código",
      vencimento: vencimentoBoleto(fator), linha, linhaFmt, dvOk
    };
  }

  function analisarArrecadacao(c) {
    const seg = c[1];
    const idValor = c[2];
    const mod11 = idValor === "8" || idValor === "9";
    const efetivo = idValor === "6" || idValor === "8";
    const dvCalc = mod11 ? dvArrecadacaoMod11(c.slice(0, 3) + c.slice(4)) : mod10(c.slice(0, 3) + c.slice(4));
    const dvOk = String(dvCalc) === c[3];
    let linha = "";
    for (let i = 0; i < 4; i++) {
      const bloco = c.slice(i * 11, i * 11 + 11);
      linha += bloco + String(mod11 ? dvArrecadacaoMod11(bloco) : mod10(bloco));
    }
    const linhaFmt = [linha.slice(0, 12), linha.slice(12, 24), linha.slice(24, 36), linha.slice(36, 48)].join(" ");
    const valorCampo = c.slice(4, 15);
    return {
      tipo: "arrecadacao", segmento: seg, segmentoNome: SEGMENTOS[seg] || "Segmento " + seg,
      valor: efetivo ? reais(valorCampo) : "Valor em quantidade de moeda (não em reais)",
      linha, linhaFmt, dvOk
    };
  }

  function analisarNfe(c) {
    if (String(dvNfe(c.slice(0, 43))) !== c[43]) return null;
    const uf = c.slice(0, 2);
    if (!UFS[uf]) return null;
    const modelo = c.slice(20, 22);
    if (!MODELOS_DFE[modelo]) return null;
    const mes = Number(c.slice(4, 6));
    if (mes < 1 || mes > 12) return null;
    const cnpj = c.slice(6, 20);
    return {
      tipo: "nfe", doc: MODELOS_DFE[modelo], modelo, uf: UFS[uf],
      emissao: c.slice(4, 6) + "/20" + c.slice(2, 4),
      cnpj: cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5"),
      serie: String(Number(c.slice(22, 25))), numero: String(Number(c.slice(25, 34))), chave: c
    };
  }

  function soDigitos(t) { return /^\d+$/.test(t); }

  function gtinValido(c) {
    if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c)) return false;
    let soma = 0;
    const corpo = c.slice(0, -1);
    for (let i = 0; i < corpo.length; i++) {
      const d = Number(corpo[corpo.length - 1 - i]);
      soma += i % 2 === 0 ? d * 3 : d;
    }
    return String((10 - (soma % 10)) % 10) === c[c.length - 1];
  }

  // UPC-E (8 dígitos) -> UPC-A (12 dígitos)
  function expandirUpcE(c) {
    if (!/^\d{8}$/.test(c)) return null;
    const ns = c[0], d = c.slice(1, 7), chk = c[7];
    let meio;
    const u = d[5];
    if (u === "0" || u === "1" || u === "2") meio = d.slice(0, 2) + u + "0000" + d.slice(2, 5);
    else if (u === "3") meio = d.slice(0, 3) + "00000" + d.slice(3, 5);
    else if (u === "4") meio = d.slice(0, 4) + "00000" + d[4];
    else meio = d.slice(0, 5) + "0000" + u;
    return ns + meio + chk;
  }

  function paisPrefixo(c13) {
    const p3 = Number(c13.slice(0, 3));
    const p2 = Number(c13.slice(0, 2));
    if (p3 >= 789 && p3 <= 790) return "Brasil";
    if (p3 >= 978 && p3 <= 979) return "Livro (ISBN)";
    if (p3 === 977) return "Revista/periódico (ISSN)";
    if (p2 <= 13) return "Estados Unidos/Canadá";
    if (p3 >= 300 && p3 <= 379) return "França";
    if (p3 === 400 || (p3 >= 410 && p3 <= 440)) return "Alemanha";
    if (p3 >= 450 && p3 <= 459) return "Japão";
    if (p3 >= 490 && p3 <= 499) return "Japão";
    if (p3 >= 500 && p3 <= 509) return "Reino Unido";
    if (p3 >= 690 && p3 <= 699) return "China";
    if (p3 >= 800 && p3 <= 839) return "Itália";
    if (p3 >= 840 && p3 <= 849) return "Espanha";
    if (p3 >= 560 && p3 <= 560) return "Portugal";
    if (p3 === 779) return "Argentina";
    if (p3 === 773) return "Uruguai";
    if (p3 === 780) return "Chile";
    if (p3 === 784) return "Paraguai";
    if (p3 >= 750 && p3 <= 750) return "México";
    return "";
  }

  function buscarJson(url, ms) {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const t = setTimeout(() => { try { ctrl && ctrl.abort(); } catch (e) {} }, ms || 7000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      .then((r) => (r.ok || r.status === 404 ? r.json() : null))
      .catch(() => null)
      .then((j) => { clearTimeout(t); return j; });
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function copiarTexto(texto, msg) {
    const ok = () => setStatus(msg || "Copiado.", false);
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

  function limparInfo() {
    identSeq++;
    const info = $("qrInfo");
    if (info) { info.innerHTML = ""; info.hidden = true; }
  }

  function linhaInfo(rotulo, valor) {
    return '<div class="qr-info-linha"><span>' + esc(rotulo) + '</span><b>' + esc(valor) + "</b></div>";
  }

  function botaoCopiar(rotulo, texto, msg) {
    return '<button type="button" class="qr-info-btn" data-copiar="' + esc(texto) + '" data-msg="' + esc(msg || "Copiado.") + '">' + esc(rotulo) + "</button>";
  }

  function linkExterno(rotulo, url) {
    return '<a class="qr-info-btn qr-info-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(rotulo) + "</a>";
  }

  function ligarBotoesInfo(info) {
    info.querySelectorAll("[data-copiar]").forEach((b) => {
      b.addEventListener("click", () => copiarTexto(b.getAttribute("data-copiar") || "", b.getAttribute("data-msg") || "Copiado."));
    });
  }

  function linksProduto(codigo) {
    const q = encodeURIComponent(codigo);
    return '<div class="qr-info-acoes">' +
      linkExterno("Buscar no Google", "https://www.google.com/search?q=" + q) +
      linkExterno("Buscar no Mercado Livre", "https://lista.mercadolivre.com.br/" + q) +
      linkExterno("Cosmos/Bluesoft", "https://cosmos.bluesoft.com.br/produtos/" + q) +
      "</div>";
  }

  function cartaoProduto(p) {
    let h = '<div class="qr-produto">';
    if (p.imagem) h += '<img class="qr-produto-img" src="' + esc(p.imagem) + '" alt="" loading="lazy" referrerpolicy="no-referrer">';
    h += '<div class="qr-produto-txt"><b class="qr-produto-nome">' + esc(p.nome) + "</b>";
    if (p.marca) h += "<div>Marca: " + esc(p.marca) + "</div>";
    if (p.quantidade) h += "<div>Quantidade: " + esc(p.quantidade) + "</div>";
    if (p.categoria) h += "<div>Categoria: " + esc(p.categoria) + "</div>";
    h += '<small>Fonte: ' + esc(p.fonte) + "</small></div></div>";
    return h;
  }

  async function identificarProduto(info, codigo, formato, seq) {
    let ean = codigo;
    if (formato === "upc_e" && codigo.length === 8) ean = expandirUpcE(codigo) || codigo;
    if (ean.length === 12) ean = "0" + ean;          // UPC-A -> EAN-13
    if (ean.length === 8 && formato === "ean_8") { /* mantém */ }
    const livro = ean.length === 13 && (ean.startsWith("978") || ean.startsWith("979"));
    const pais = ean.length >= 12 ? paisPrefixo(ean.padStart(13, "0")) : "";
    let h = '<div class="qr-info-tit">Produto</div>';
    if (pais) h += linhaInfo("Origem do código", pais);
    if (gtinValido(codigo) === false && formato !== "upc_e") h += '<div class="qr-info-aviso">Dígito verificador não confere; confira o número.</div>';
    h += '<p class="qr-info-status" id="qrInfoStatus">Identificando na internet...</p><div id="qrProdutoCard"></div>';
    h += linksProduto(codigo);
    info.innerHTML = h;
    info.hidden = false;

    const campos = "fields=code,product_name,product_name_pt,brands,quantity,categories,image_front_small_url,image_small_url,image_url";
    const consultas = [];
    if (livro) {
      consultas.push(buscarJson("https://openlibrary.org/api/books?bibkeys=ISBN:" + ean + "&format=json&jscmd=data", 8000).then((j) => {
        const b = j && j["ISBN:" + ean];
        if (!b || !b.title) return null;
        return {
          nome: b.title + (b.subtitle ? ": " + b.subtitle : ""),
          marca: (b.authors || []).map((a) => a.name).join(", "),
          quantidade: b.publish_date ? "Publicado em " + b.publish_date : "",
          categoria: (b.publishers || []).map((p) => p.name).join(", "),
          imagem: b.cover && (b.cover.medium || b.cover.small || b.cover.large),
          fonte: "Open Library"
        };
      }));
    }
    const bases = [
      ["https://world.openfoodfacts.org/api/v2/product/", "Open Food Facts"],
      ["https://world.openbeautyfacts.org/api/v2/product/", "Open Beauty Facts"],
      ["https://world.openproductsfacts.org/api/v2/product/", "Open Products Facts"]
    ];
    for (const [base, fonte] of bases) {
      consultas.push(buscarJson(base + encodeURIComponent(ean) + ".json?" + campos, 8000).then((j) => {
        const p = j && j.product;
        if (!p) return null;
        const nome = p.product_name_pt || p.product_name;
        if (!nome && !p.brands) return null;
        const cat = (p.categories || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2).join(", ");
        return { nome: nome || "(sem nome)", marca: p.brands || "", quantidade: p.quantity || "", categoria: cat, imagem: p.image_front_small_url || p.image_small_url || p.image_url || "", fonte };
      }));
    }
    const resultados = await Promise.all(consultas.map((p) => p.catch(() => null)));
    if (seq !== identSeq) return;
    const achado = resultados.find((r) => r && r.nome);
    const st = $("qrInfoStatus");
    const card = $("qrProdutoCard");
    if (achado) {
      if (st) st.hidden = true;
      if (card) card.innerHTML = cartaoProduto(achado);
    } else if (st) {
      st.textContent = "Não encontrei este produto nas bases abertas. Use os botões abaixo para ver o produto.";
    }
  }

  function identificarBarras(texto, formato) {
    const info = $("qrInfo");
    if (!info) return;
    limparInfo();
    const seq = identSeq;
    const t = String(texto || "").trim();

    if (soDigitos(t) && t.length === 44) {
      const nfe = analisarNfe(t);
      // Nota fiscal: Code 128 com chave válida (modelo e UF). ITF de 44 dígitos é boleto.
      if (nfe && (formato === "code_128" || formato === "code_39" || (formato !== "itf" && t[0] !== "8"))) {
        let h = '<div class="qr-info-tit">' + esc(nfe.doc) + "</div>";
        h += linhaInfo("Estado (UF)", nfe.uf);
        h += linhaInfo("Emissão", nfe.emissao);
        h += linhaInfo("CNPJ do emitente", nfe.cnpj);
        h += linhaInfo("Série", nfe.serie);
        h += linhaInfo("Número", nfe.numero);
        h += '<div class="qr-info-acoes">' + botaoCopiar("Copiar chave", nfe.chave, "Chave copiada.") +
          linkExterno("Portal da NF-e", "https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g=") + "</div>";
        info.innerHTML = h;
        info.hidden = false;
        ligarBotoesInfo(info);
        return;
      }
      if (t[0] === "8") {
        const a = analisarArrecadacao(t);
        let h = '<div class="qr-info-tit">Conta / tributo (arrecadação)</div>';
        h += linhaInfo("Tipo", a.segmentoNome);
        h += linhaInfo("Valor", a.valor);
        h += '<div class="qr-info-linha qr-info-linha-col"><span>Linha digitável (48 dígitos)</span><b class="qr-info-linha-dig">' + esc(a.linhaFmt) + "</b></div>";
        if (!a.dvOk) h += '<div class="qr-info-aviso">Dígito verificador não confere; confira o código.</div>';
        h += '<div class="qr-info-acoes">' + botaoCopiar("Copiar linha digitável", a.linha, "Linha digitável copiada.") + "</div>";
        info.innerHTML = h;
        info.hidden = false;
        ligarBotoesInfo(info);
        return;
      }
      const b = analisarBoletoBancario(t);
      let h = '<div class="qr-info-tit">Boleto bancário</div>';
      h += linhaInfo("Banco", b.banco + " (" + b.bancoCod + ")");
      h += linhaInfo("Valor", b.valor);
      h += linhaInfo("Vencimento", b.vencimento);
      h += '<div class="qr-info-linha qr-info-linha-col"><span>Linha digitável (47 dígitos)</span><b class="qr-info-linha-dig">' + esc(b.linhaFmt) + "</b></div>";
      if (!b.dvOk) h += '<div class="qr-info-aviso">Dígito verificador não confere; confira o código.</div>';
      h += '<div class="qr-info-acoes">' + botaoCopiar("Copiar linha digitável", b.linha, "Linha digitável copiada.") + "</div>";
      info.innerHTML = h;
      info.hidden = false;
      ligarBotoesInfo(info);
      return;
    }

    const produto = soDigitos(t) && (
      (t.length === 13 || t.length === 12 || t.length === 8) &&
      ["ean_13", "ean_8", "upc_a", "upc_e", "itf", ""].indexOf(formato || "") !== -1
    );
    if (produto) {
      identificarProduto(info, t, formato || "", seq);
      return;
    }
    // outros códigos (Code 128, Code 39 etc.): links de busca
    if (t) {
      info.innerHTML = '<div class="qr-info-acoes">' +
        linkExterno("Buscar no Google", "https://www.google.com/search?q=" + encodeURIComponent(t)) + "</div>";
      info.hidden = false;
    }
  }

  // expõe um gancho só para testes automatizados
  window.__vigiaQr = { abrir, abrirBarras, fechar, mostrarResultado, ehUrl, pararCamera, identificarBarras, analisarBoletoBancario, analisarArrecadacao, analisarNfe, vencimentoBoleto, expandirUpcE };
})();
