// Interacciones del sitio (sin dependencias)
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const csrf = $('meta[name="csrf-token"]')?.content;
  const fmt = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Avisos temporales
  setTimeout(() => $$('.flash').forEach((f) => { f.style.transition = 'opacity .5s'; f.style.opacity = '0'; setTimeout(() => f.remove(), 600); }), 6000);
  function toast(msg, withCart) {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span>${esc(msg)}</span>` + (withCart ? '<a class="btn btn-sm" href="/carrito">Ver carrito</a>' : '');
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 4000);
  }

  // Menú móvil y filtros
  $$('[data-open]').forEach((b) => b.addEventListener('click', () => $('#' + b.dataset.open).classList.add('open')));
  $$('.drawer [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('.drawer').classList.remove('open')));
  $$('[data-toggle]').forEach((b) => b.addEventListener('click', () => $('#' + b.dataset.toggle).classList.toggle('open')));

  // Cantidades
  $$('[data-qty]').forEach((b) => b.addEventListener('click', () => {
    const input = b.parentElement.querySelector('input');
    const max = Number(input.max || 99);
    const v = Math.min(max, Math.max(1, Number(input.value || 1) + Number(b.dataset.qty)));
    if (v !== Number(input.value)) { input.value = v; input.dispatchEvent(new Event('change', { bubbles: true })); }
  }));
  $$('[data-autosubmit]').forEach((el) => el.addEventListener('change', () => el.form.submit()));

  // Agregar al carrito sin recargar
  $$('form[data-add-cart]').forEach((form) => form.addEventListener('submit', async (e) => {
    if (e.submitter && e.submitter.hasAttribute('data-buy-now')) return; // "Comprar ahora" sigue el flujo normal
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const r = await fetch(form.action, { method: 'POST', headers: { 'x-requested-with': 'fetch', 'x-csrf-token': csrf }, body: new URLSearchParams(new FormData(form)) });
      const d = await r.json();
      $$('[data-cart-count]').forEach((b) => { b.textContent = d.count; b.dataset.n = d.count; });
      toast(d.message, !d.error);
    } catch { form.submit(); }
    btn.disabled = false;
  }));

  // Buscador con sugerencias
  const si = $('[data-suggest]');
  if (si) {
    const box = si.parentElement.querySelector('.suggest');
    let timer;
    si.addEventListener('input', () => {
      clearTimeout(timer);
      const v = si.value.trim();
      if (v.length < 2) { box.classList.add('hidden'); return; }
      timer = setTimeout(async () => {
        const items = await (await fetch('/api/buscar?q=' + encodeURIComponent(v))).json();
        box.innerHTML = items.length ? items.map((i) => `<a href="${esc(i.url)}"><img src="${esc(i.image)}" alt=""><span><div>${esc(i.name)}</div><small>${esc(i.brand || '')} · ${fmt(i.price)}</small></span></a>`).join('')
          + `<a href="/productos?q=${encodeURIComponent(v)}"><span>Ver todos los resultados para “${esc(v)}”</span></a>` : '<a><span class="muted">Sin resultados</span></a>';
        box.classList.remove('hidden');
      }, 220);
    });
    document.addEventListener('click', (e) => { if (!si.parentElement.contains(e.target)) box.classList.add('hidden'); });
  }

  // Galería de producto
  $$('.thumbs button').forEach((b) => b.addEventListener('click', () => {
    $('#main-img').src = b.dataset.img;
    $$('.thumbs button').forEach((x) => x.classList.toggle('on', x === b));
  }));

  // Checkout: mostrar formulario de nueva dirección
  $$('[data-addr]').forEach((r) => r.addEventListener('change', () => {
    $('#new-address')?.classList.toggle('hidden', $('[data-addr]:checked').value !== 'new');
  }));

  // Carrusel de marcas: si un logo no carga, muestra el nombre
  document.querySelectorAll('[data-brand-logo]').forEach((img) => {
    const fallback = () => { img.remove(); img.parentElement?.querySelector('.marquee-name')?.classList.remove('hidden'); };
    if (img.complete && img.naturalWidth === 0) fallback(); else img.addEventListener('error', fallback);
  });

  // Entrega: envío a domicilio o retiro en el local
  const fmtMoney = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function syncDelivery() {
    const sel = document.querySelector('[data-delivery]:checked');
    if (!sel) return;
    const pickup = sel.value === 'pickup';
    document.getElementById('pickup-box')?.classList.toggle('hidden', !pickup);
    document.getElementById('shipping-box')?.classList.toggle('hidden', pickup);
    document.querySelectorAll('.pickup-only').forEach((o) => {
      o.classList.toggle('hidden', !pickup);
      const r = o.querySelector('input');
      if (!pickup && r.checked) {
        r.checked = false;
        const first = [...document.querySelectorAll('input[name=method]')].find((x) => !x.closest('.pickup-only'));
        if (first) first.checked = true;
      }
    });
    const ship = document.getElementById('sum-ship'), total = document.getElementById('sum-total');
    if (ship && total) {
      const cost = pickup ? 0 : Number(ship.dataset.ship);
      ship.textContent = pickup ? 'Retiro en local (gratis)' : (cost ? fmtMoney(cost) : 'Gratis');
      total.textContent = fmtMoney(Number(total.dataset.base) + cost);
    }
  }
  document.querySelectorAll('[data-delivery]').forEach((r) => r.addEventListener('change', syncDelivery));
  syncDelivery();

  // Confirmaciones y prevención de doble envío
  $$('form[data-confirm]').forEach((f) => f.addEventListener('submit', (e) => { if (!confirm(f.dataset.confirm)) e.preventDefault(); }));
  $$('[data-once]').forEach((b) => b.form && b.form.addEventListener('submit', () => { setTimeout(() => { b.disabled = true; b.textContent = 'Procesando…'; }, 0); }));

  // Gráficos del panel: tooltip por barra
  const tip = document.createElement('div');
  tip.className = 'chart-tip hidden';
  document.body.appendChild(tip);
  $$('.chart [data-tip]').forEach((bar) => {
    bar.addEventListener('mouseenter', () => { tip.innerHTML = bar.dataset.tip; tip.classList.remove('hidden'); });
    bar.addEventListener('mousemove', (e) => { tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY - 10 + 'px'; });
    bar.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  });
  $$('[data-chart-tab]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-chart-tab]').forEach((x) => x.classList.toggle('on', x === b));
    $$('[data-chart]').forEach((c) => c.classList.toggle('hidden', c.dataset.chart !== b.dataset.chartTab));
  }));

  // Panel: agregar filas de especificaciones
  $('[data-add-spec]')?.addEventListener('click', () => {
    const tpl = $('#spec-row-tpl');
    $('#specs').appendChild(tpl.content.cloneNode(true));
  });
  document.addEventListener('click', (e) => { if (e.target.matches('[data-del-row]')) e.target.closest('.spec-row').remove(); });
  // Panel: mostrar campos según tipo de promoción
  const promoType = $('#promo-type');
  const promoTarget = $('#promo-target');
  function syncPromo() {
    if (!promoType) return;
    $$('[data-for-target]').forEach((el) => el.classList.toggle('hidden', el.dataset.forTarget !== promoTarget.value));
    $('#min-qty-field').classList.toggle('hidden', promoType.value !== 'quantity');
    $('#promo-value-label').textContent = ['percent', 'quantity'].includes(promoType.value) ? 'Descuento (%)' : 'Valor (USD)';
  }
  promoType?.addEventListener('change', syncPromo);
  promoTarget?.addEventListener('change', syncPromo);
  syncPromo();
  // Vista previa de imágenes a subir
  $('#images-input')?.addEventListener('change', (e) => {
    const prev = $('#images-preview');
    prev.innerHTML = '';
    Array.from(e.target.files).forEach((f) => { const img = document.createElement('img'); img.src = URL.createObjectURL(f); prev.appendChild(img); });
  });
})();
