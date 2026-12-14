/* Abbigliamento Vincente · comportamenti comuni · nessuna dipendenza
   data-av-apri="#id"   apre una <dialog>        data-av-chiudi   la chiude
   avVolante("Testo", {annulla: fn})             messaggio breve con «Annulla»
   <form data-av-controlla>                      mostra gli errori accanto ai campi e porta al primo */
(() => {
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-av-apri]");
    if (a) document.querySelector(a.dataset.avApri)?.showModal();
    if (e.target.closest("[data-av-chiudi]")) e.target.closest("dialog")?.close();
    if (e.target.matches("dialog.av-finestra")) { // clic fuori dalla finestra
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
  });

  let voce, timer;
  window.avVolante = (testo, { annulla, durata = 6000 } = {}) => {
    document.querySelector(".av-volante")?.remove(); clearTimeout(timer);
    voce ??= document.body.appendChild(Object.assign(document.createElement("div"), { className: "av-solo-voce", role: "status" }));
    voce.textContent = testo;
    const v = Object.assign(document.createElement("div"), { className: "av-volante" });
    v.append(Object.assign(document.createElement("span"), { textContent: testo }));
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: annulla ? "Annulla" : "Chiudi" });
    b.onclick = () => { v.remove(); annulla?.(); };
    v.append(b); document.body.append(v);
    timer = setTimeout(() => v.remove(), durata);
  };

  document.addEventListener("submit", e => {
    const f = e.target.closest("form[data-av-controlla]"); if (!f) return;
    let primo;
    for (const c of f.querySelectorAll("input,select,textarea")) {
      const ko = !c.checkValidity(), id = c.id + "-err", vecchio = document.getElementById(id);
      c.toggleAttribute("aria-invalid", ko); if (ko) c.setAttribute("aria-invalid", "true");
      vecchio?.remove(); if (!ko) { if (c.getAttribute("aria-describedby") === id) c.removeAttribute("aria-describedby"); continue; }
      primo ??= c;
      const p = Object.assign(document.createElement("span"), { id, className: "av-err", textContent: c.dataset.errore || c.validationMessage });
      c.closest(".av-campo").append(p); c.setAttribute("aria-describedby", id);
    }
    if (primo) { e.preventDefault(); e.stopImmediatePropagation(); primo.focus(); }
  }, true);
  document.querySelectorAll("form[data-av-controlla]").forEach(f => f.noValidate = true);
})();
