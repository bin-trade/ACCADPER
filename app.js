/* ACCAD PERCEPTION — PWA de perception : agences, formulaire, reçu, historique */
(function () {
  'use strict';
  const A = window.ACCAD; A.app = { name: 'perception' };
  const $ = (id) => document.getElementById(id);
  const state = { ref: { agences: [], dossiers: [], tarifs: [] }, agence: null, current: null, histLimit: 50, submitting: false };
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* ---------- Référentiels locaux ---------- */
  async function loadRef() { const r = await A.sync.ref(); state.ref = r || { agences: [], dossiers: [], tarifs: [] }; $('ref-empty').hidden = state.ref.agences.length > 0 && state.ref.tarifs.length > 0; fillTypes(); renderAgences(); }
  function tarifOptions() {
    const byId = {}; state.ref.dossiers.forEach((d) => { byId[d.idDossier] = d.description; });
    const items = state.ref.tarifs.filter((t) => byId[t.idDossier]).map((t) => ({ idTarif: t.idTarif, idDossier: t.idDossier, dossier: byId[t.idDossier], prix: t.prix }));
    const count = {}; items.forEach((i) => { count[i.idDossier] = (count[i.idDossier] || 0) + 1; });
    return items.map((i) => Object.assign(i, { label: count[i.idDossier] > 1 ? `${i.dossier} — ${A.money(i.prix)}` : i.dossier })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }
  function fillTypes() {
    const sel = $('type-dossier'), keep = sel.value;
    sel.innerHTML = '<option value="">Choisir…</option>' + tarifOptions().map((i) => `<option value="${A.esc(i.idTarif)}">${A.esc(i.label)}</option>`).join('');
    if (keep && tarifOptions().some((i) => i.idTarif === keep)) sel.value = keep;
  }
  const currentTarif = () => tarifOptions().filter((i) => i.idTarif === $('type-dossier').value)[0] || null;

  /* ---------- Sélecteur d'agence à filtre intelligent ---------- */
  function matches(q) { const p = plain(q).trim(); const list = state.ref.agences.slice().sort((a, b) => a.noms.localeCompare(b.noms, 'fr')); if (!p) return list; const words = p.split(/\s+/); return list.filter((a) => { const n = plain(a.noms); return words.every((w) => n.includes(w)); }); }
  let active = -1;
  function renderCombo() {
    const q = $('agence-q').value, list = matches(q).slice(0, 50), ul = $('agence-list');
    ul.innerHTML = list.length ? list.map((a, i) => `<li role="option" id="opt-${i}" data-id="${A.esc(a.idAgence)}" aria-selected="${i === active}">${A.esc(a.noms)}${a.responsable ? `<br><small class="muted">${A.esc(a.responsable)}</small>` : ''}</li>`).join('') : '<li role="option" aria-disabled="true" class="muted">Aucune agence trouvée</li>';
    ul.hidden = false; $('agence-q').setAttribute('aria-expanded', 'true');
    $('agence-q').setAttribute('aria-activedescendant', active >= 0 ? 'opt-' + active : '');
  }
  function closeCombo() { $('agence-list').hidden = true; $('agence-q').setAttribute('aria-expanded', 'false'); active = -1; }
  function pickAgence(id) {
    const a = state.ref.agences.filter((x) => x.idAgence === id)[0]; if (!a) return;
    state.agence = a; $('agence-q').value = a.noms; closeCombo();
    const box = $('agence-picked'); box.hidden = false;
    box.innerHTML = `<span>✔ <b>${A.esc(a.noms)}</b>${a.responsable ? ' — ' + A.esc(a.responsable) : ''}${a.phone ? ' — ' + A.esc(a.phone) : ''}</span>`;
    update();
  }
  $('agence-q').addEventListener('input', () => { state.agence = null; $('agence-picked').hidden = true; active = -1; renderCombo(); update(); });
  $('agence-q').addEventListener('focus', renderCombo);
  $('agence-q').addEventListener('keydown', (e) => {
    const items = Array.from($('agence-list').querySelectorAll('li[data-id]'));
    if (e.key === 'ArrowDown') { e.preventDefault(); if ($('agence-list').hidden) renderCombo(); active = Math.min(active + 1, items.length - 1); renderCombo(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); renderCombo(); }
    else if (e.key === 'Enter' && active >= 0 && items[active]) { e.preventDefault(); pickAgence(items[active].dataset.id); }
    else if (e.key === 'Escape') closeCombo();
  });
  $('agence-list').addEventListener('pointerdown', (e) => { const li = e.target.closest('li[data-id]'); if (li) { e.preventDefault(); pickAgence(li.dataset.id); } });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.combo')) closeCombo(); });

  /* ---------- Formulaire ---------- */
  function problems() {
    const p = [], e = $('numero-e').value.trim();
    if (!state.agence) p.push('Choisissez une agence dans la liste.');
    if (!e) p.push('Saisissez le numéro E.'); else if (!A.NUMERO_E_RE.test(e)) p.push('Numéro E invalide (2 à 30 caractères : lettres, chiffres, espace, / . -).');
    const d = A.fromIsoDate($('date-e').value);
    if (!d) p.push('Indiquez la date du E.'); else if (A.dateKey(d) > A.dateKey(A.dateText(new Date()))) p.push('La date du E ne peut pas être dans le futur.'); else if (!A.validDateText(d)) p.push('Date du E invalide.');
    if (!currentTarif()) p.push('Choisissez le type de dossier.');
    return p;
  }
  function update() {
    const t = currentTarif(), d = A.fromIsoDate($('date-e').value);
    $('s-agence').textContent = state.agence ? state.agence.noms : '—'; $('s-numero').textContent = $('numero-e').value.trim() || '—';
    $('s-date').textContent = d || '—'; $('s-type').textContent = t ? t.dossier : '—'; $('s-montant').textContent = t ? A.money(t.prix) : '—';
    const p = problems(), box = $('form-errors'), touched = $('numero-e').value || $('date-e').value || state.agence || $('type-dossier').value;
    $('btn-valider').disabled = p.length > 0 || state.submitting;
    box.hidden = !(p.length && touched); box.innerHTML = p.length ? '<ul style="margin:0;padding-left:18px">' + p.map((x) => `<li>${A.esc(x)}</li>`).join('') + '</ul>' : '';
  }
  ['numero-e', 'date-e', 'type-dossier'].forEach((id) => { $(id).addEventListener('input', update); $(id).addEventListener('change', update); });
  $('date-e').max = A.isoDate(new Date());

  /** Clé de doublon identique au serveur : agence + numéro E (sans casse) + date du E. */
  const dupKey = (o) => [o.idAgence, A.up(o.numeroE), o.dateE].join('¦');
  async function findLocalDuplicate(o) {
    const out = (await A.outbox.all()).filter((i) => i.type === 'operation' && dupKey(i.payload) === dupKey(o))[0];
    if (out) return { id: out.id };
    const op = (await A.db.all('ops')).filter((x) => dupKey(x) === dupKey(o))[0];
    return op ? { id: op.id } : null;
  }

  async function submit() {
    if (state.submitting) return;                        // un double clic ou une double frappe ne crée qu'une opération
    const p = problems(); if (p.length) { update(); return; }
    state.submitting = true;                             // le verrouillage visuel du bouton est fait par A.ui.run
    try {
      await A.ui.run($('btn-valider'), 'Enregistrement…', async () => {
        const now = new Date(), t = currentTarif();
        const op = { id: A.newOpId(now), idAgence: state.agence.idAgence, idTarif: t.idTarif, numeroE: $('numero-e').value.trim(), dateE: A.fromIsoDate($('date-e').value), montant: Number(t.prix), dateOp: A.dateText(now), heure: A.timeText(now) };
        const dup = await findLocalDuplicate(op);
        if (dup) { A.ui.notify('Cette perception existe déjà (même agence, même numéro E, même date). Consultez l’historique.', 'error'); return; }
        op.empreinte = A.fingerprint(op);
        const view = { id: op.id, idAgence: op.idAgence, idTarif: op.idTarif, empreinte: op.empreinte, agence: state.agence.noms, numeroE: op.numeroE, dateE: op.dateE, dossier: t.dossier, montant: op.montant, dateOp: op.dateOp, heure: op.heure };
        await A.outbox.add({ id: op.id, type: 'operation', payload: op, view });   // écrit sur l'appareil AVANT tout envoi
        resetForm(); await showReceipt(view);
        A.ui.notify(A.net.online ? 'Perception enregistrée.' : 'Perception enregistrée sur l’appareil. Elle sera envoyée dès le retour du réseau.', 'success');
        A.sync.run({ refs: false });
      });
    } finally { state.submitting = false; update(); }
  }
  $('btn-valider').addEventListener('click', submit);
  function resetForm() { state.agence = null; $('agence-q').value = ''; $('agence-picked').hidden = true; $('numero-e').value = ''; $('date-e').value = ''; $('type-dossier').value = ''; update(); }

  /* ---------- Reçu ---------- */
  async function showReceipt(view) {
    state.current = view; $('form-card').hidden = true; $('receipt-card').hidden = false; show('perception');
    await A.receipt.show(A.receipt.fromOp(view), $('receipt-wrap')); await refreshReceiptStatus(); window.scrollTo(0, 0);
  }
  async function refreshReceiptStatus() {
    if (!state.current) return;
    const it = await A.db.get('outbox', state.current.id), synced = it ? it.status === 'SYNCED' : true;
    const flag = (it && it.serverStatut && it.serverStatut !== 'VALIDE') || ((await A.db.get('ops', state.current.id)) || {}).statut;
    const el = $('receipt-status'); $('btn-retry').hidden = !(it && (it.status === 'ERREUR' || it.status === 'CONFLIT'));
    if (!it || it.status === 'SYNCED') el.innerHTML = A.ui.pill('Synchronisé', 'ok') + (flag && flag !== 'VALIDE' ? ' ' + A.ui.pill('À contrôler par l’administration', 'warn') : '');
    else if (it.status === 'LOCAL_PENDING') el.innerHTML = A.ui.pill('En attente de synchronisation', 'warn') + ' <small class="muted">Le reçu est valide une fois envoyé.</small>';
    else el.innerHTML = A.ui.pill(it.status === 'CONFLIT' ? 'Conflit' : 'Erreur d’envoi', 'bad') + ` <small>${A.esc(it.lastError)}</small>`;
  }
  $('btn-print').addEventListener('click', (e) => A.ui.run(e.currentTarget, 'Préparation…', () => A.receipt.printThermal(A.receipt.fromOp(state.current))));
  $('btn-share').addEventListener('click', (e) => A.ui.run(e.currentTarget, 'Préparation…', () => A.receipt.share(A.receipt.fromOp(state.current))));
  $('btn-retry').addEventListener('click', async () => { await A.outbox.retry(state.current.id); A.sync.run(); });
  $('btn-new').addEventListener('click', () => { $('receipt-card').hidden = true; $('form-card').hidden = false; state.current = null; resetForm(); });

  /* ---------- Historique ---------- */
  async function history() {
    const out = (await A.outbox.all()).filter((i) => i.type === 'operation'), map = new Map();
    (await A.db.all('ops')).forEach((o) => map.set(o.id, { view: o, status: 'SYNCED', flag: o.statut !== 'VALIDE' ? o.statut : '' }));
    out.forEach((i) => { const known = map.get(i.id); map.set(i.id, { view: known ? known.view : i.view, status: i.status, error: i.lastError, flag: (known && known.flag) || (i.serverStatut && i.serverStatut !== 'VALIDE' ? i.serverStatut : '') }); });
    return Array.from(map.values()).sort((a, b) => (A.dateKey(b.view.dateOp) + b.view.heure).localeCompare(A.dateKey(a.view.dateOp) + a.view.heure));
  }
  const STATE_PILL = { SYNCED: ['Synchronisé', 'ok'], LOCAL_PENDING: ['En attente', 'warn'], ERREUR: ['Erreur', 'bad'], CONFLIT: ['Conflit', 'bad'] };
  async function renderHistory() {
    const q = plain($('hist-q').value).trim(), all = await history();
    const list = q ? all.filter((h) => [h.view.agence, h.view.numeroE, h.view.dateE, h.view.dateOp, h.view.id, h.view.dossier].some((v) => plain(v).includes(q))) : all;
    $('hist-count').textContent = `${list.length} opération(s)`;
    $('hist-list').innerHTML = list.slice(0, state.histLimit).map((h, i) => { const p = STATE_PILL[h.status] || STATE_PILL.LOCAL_PENDING;
      return `<li><button class="item" type="button" data-i="${i}"><b>${A.esc(h.view.agence)}</b> — ${A.esc(h.view.numeroE)}<small>E du ${A.esc(h.view.dateE)} · ${A.esc(h.view.dossier)} · ${A.esc(A.money(h.view.montant))}</small><small>${A.esc(h.view.dateOp)} ${A.esc(String(h.view.heure).slice(0, 5))} · ${A.esc(h.view.id)}</small>${A.ui.pill(p[0], p[1])}${h.flag ? ' ' + A.ui.pill('À contrôler', 'warn') : ''}</button></li>`; }).join('');
    $('hist-more').hidden = list.length <= state.histLimit;
    $('hist-list').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (b) showReceipt(list[Number(b.dataset.i)].view); };
  }
  $('hist-q').addEventListener('input', () => { state.histLimit = 50; renderHistory(); });
  $('hist-more').addEventListener('click', () => { state.histLimit += 50; renderHistory(); });

  /* ---------- Répertoire des agences ---------- */
  function renderAgences() {
    const list = matches($('ag-q').value); $('ag-count').textContent = `${list.length} agence(s)`;
    $('ag-list').innerHTML = list.map((a) => `<li><div class="item"><b>${A.esc(a.noms)}</b><small>${A.esc(a.responsable || 'Responsable non renseigné')}${a.phone ? ' · <a href="tel:' + A.esc(String(a.phone).replace(/[^0-9+]/g, '')) + '">' + A.esc(a.phone) + '</a>' : ''}</small></div></li>`).join('');
  }
  $('ag-q').addEventListener('input', renderAgences);

  /* ---------- Onglets, état réseau et synchronisation ---------- */
  function show(view) {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view)));
    ['perception', 'historique', 'agences'].forEach((v) => { $('view-' + v).hidden = v !== view; });
    if (view === 'historique') renderHistory(); if (view === 'agences') renderAgences();
  }
  document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) show(b.dataset.view); });

  const CHIP = { OFFLINE: ['Hors ligne', 'warn'], SYNCING: ['Synchronisation en cours…', 'info'], SYNCED: ['Synchronisé', 'ok'], PENDING: ['En attente', 'warn'], ERROR: ['Erreur de synchronisation', 'bad'] };
  async function renderStatus() {
    const s = await A.sync.status(), c = s.counts, chip = CHIP[s.state];
    $('chip-net').className = 'chip ' + (s.online ? 'ok' : 'warn'); $('chip-net').textContent = s.online ? 'En ligne' : 'Hors ligne';
    $('chip-sync').className = 'chip ' + chip[1]; $('chip-sync').textContent = chip[0] + (c.pending ? ` (${c.pending})` : '');
    $('sync-text').textContent = s.state === 'SYNCING' ? 'Synchronisation en cours…' : c.pending ? `${c.pending} perception(s) en attente d’envoi` : 'Toutes les perceptions sont envoyées';
    const copy = await A.db.kvGet('opsCopy'); $('sync-detail').textContent = `Dernière synchronisation : ${A.when(s.lastSuccess)}${copy ? ' · ' + copy.count + ' opération(s) en copie locale' : ''}`;
    $('btn-sync').disabled = s.state === 'SYNCING' || !s.online;
    const box = $('sync-alert'); const parts = [];
    if (!A.configured()) parts.push('Le service central n’est pas configuré (voir le guide de déploiement).');
    if (c.error) parts.push(`${c.error} perception(s) refusée(s) par le service : ouvrez l’historique pour les consulter.`);
    if (c.conflict) parts.push(`${c.conflict} perception(s) en conflit d’identifiant : contactez l’administrateur.`);
    if (s.lastError && s.state === 'ERROR' && !c.error && !c.conflict) parts.push(s.lastError);
    box.innerHTML = parts.map((x) => `<div class="alert alert-${c.error || c.conflict ? 'error' : 'warn'}">${A.esc(x)}</div>`).join('');
  }
  $('btn-sync').addEventListener('click', (e) => A.ui.run(e.currentTarget, 'Synchronisation…', async () => { const r = await A.sync.run(); if (r.error) throw new Error(r.error); }));
  window.addEventListener('accad-sync', async (e) => { await renderStatus(); if (['SYNCED', 'ERROR'].indexOf(e.detail.state) !== -1) { await loadRef(); await refreshReceiptStatus(); if (!$('view-historique').hidden) renderHistory(); } });
  window.addEventListener('online', renderStatus); window.addEventListener('offline', renderStatus);

  (async function init() {
    try { await loadRef(); update(); await renderStatus(); } catch (e) { A.ui.notify('Le stockage local de cet appareil est indisponible : les perceptions ne pourraient pas être conservées hors ligne.', 'error'); }
    A.sync.autoStart();
  })();
  window.ACCAD_APP = { state, submit, showReceipt, renderHistory, pickAgence, update }; // accès pour les tests
})();
