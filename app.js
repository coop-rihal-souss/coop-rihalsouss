const S = {
 clients:'id code nom prenom telephone email adresse ville date_inscription notes actif',
 fournisseurs:'id code nom telephone email adresse ville categorie notes actif',
 produits:'id reference nom categorie description unite prix_achat prix_vente cout_moyen_pondere stock_initial stock_actuel stock_minimum marge_beneficiaire archive',
 commandes:'id numero type client_id fournisseur_id date_commande statut total_ht remise frais_transport total_ttc montant_paye reste_a_payer stock_applique',
 factures:'id numero type client_id fournisseur_id commande_id date_facture total_ht remise frais_transport tva total_ttc montant_paye reste_a_payer statut',
 depenses:'id numero date_depense categorie description montant mode_paiement reference justificatif commande_id',
 paiements:'id numero date_paiement montant mode reference tiers_type tiers_id commande_id facture_ids notes',
 lignes_commandes:'id commande_id produit_id quantite prix_unitaire sous_total remise_ligne cout_unitaire',
 lignes_factures:'id facture_id produit_id quantite prix_unitaire remise sous_total',
 affectations_paiements:'id paiement_id facture_id montant',
 mouvements_stock:'id produit_id type quantite prix_unitaire date_mouvement reference description commande_id ligne_id delta_stock',
 parametres:'cle valeur description'};
for (const k in S) S[k] = S[k].split(' ');
const PAGES = ['tableau','clients','fournisseurs','produits','commandes','factures','depenses','paiements','parametres'];
let D = {}, rev = 0, page = 'tableau';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const PAGE_META = {
  tableau:['Tableau de bord','⌂'], clients:['Clients','◉'], fournisseurs:['Fournisseurs','◇'],
  produits:['Produits','▦'], commandes:['Commandes','▣'], factures:['Factures','▤'],
  depenses:['Dépenses','↗'], paiements:['Paiements','$'], parametres:['Paramètres','⚙']
};
const toast = (message, error = false) => {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.textContent = message;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4200);
};
window.alert = message => toast(message, /error|introuvable|insuffisant|invalide|refusée|obligatoire|dépasse/i.test(message));
const n = v => Number(String(v || 0).replace(',', '.')) || 0;
const r2 = v => Math.round(v * 100) / 100;
const uid = p => p + '-' + crypto.randomUUID().replace(/-/g,'').slice(0,12).toUpperCase();
const today = () => new Date().toLocaleDateString('sv');
const next = (t, p, f) => p + String(Math.max(0, ...D[t].map(r => n(String(r[f]).replace(p,'')))) + 1).padStart(4,'0');
const find = (t, id) => D[t].find(r => r.id === id) || {};
const tiers = o => { const x = o.type === 'Achat fournisseur' ? find('fournisseurs', o.fournisseur_id) : find('clients', o.client_id); return [x.nom, x.prenom].filter(Boolean).join(' '); };

async function api(body) {
  const res = await fetch(localStorage.url, {method:'POST', body:JSON.stringify({...body, cle:sessionStorage.cle})});
  const j = await res.json();
  if (!j.ok) throw Error(j.erreur);
  rev = j.rev;
  D = {};
  for (const k in S) D[k] = (j.data[k] || []).filter(r => Object.values(r).some(Boolean));
}
const save = (...names) => api({action:'save', rev, tables:Object.fromEntries(names.map(k => [k, {cols:S[k], rows:D[k]}]))});
// Exécute une modification ; en cas d'échec, restaure les données
async function run(fn) {
  const copie = JSON.stringify(D);
  try { await fn(); $('#dlg').close(); render(); }
  catch (e) { D = JSON.parse(copie); alert(e.message); }
}

function form(html, onOk) {
  const d = $('#dlg');
  d.innerHTML = `<form>${html}<p><button>Enregistrer</button><button type="button" onclick="dlg.close()">Annuler</button></p></form>`;
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true;
    await run(() => onOk(Object.fromEntries(new FormData(e.target)), e.target)); b.disabled = false;
  };
  d.showModal();
}
const field = (k, v = '', type = 'text') => `<label>${k}<input name="${k}" type="${type}" value="${esc(v)}" ${type==='number'?'step="any" min="0"':''}></label>`;
const select = (k, opts, v) => `<label>${k}<select name="${k}">${opts.map(([a,b]) => `<option value="${esc(a)}" ${a===v?'selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
const cmdOpts = () => [['',''], ...D.commandes.map(o => [o.id, `${o.numero} — ${tiers(o)} — reste ${o.reste_a_payer}`])];
const DROPDOWNS = {
  unite: [['Pièce','Pièce'],['Kg','Kg'],['Tonne','Tonne'],['Litre','Litre'],['Mètre','Mètre'],['Carton','Carton']],
  categorie: [['Alimentaire','Alimentaire'],['Boisson','Boisson'],['Hygiène','Hygiène'],['Matériel','Matériel'],['Transport','Transport'],['Autre','Autre']],
  mode_paiement: [['Espèces','Espèces'],['Carte bancaire','Carte bancaire'],['Virement','Virement'],['Chèque','Chèque'],['Mobile Money','Mobile Money']],
  actif: [['true','Actif'],['false','Inactif']],
  archive: [['false','Disponible'],['true','Archivé']],
  statut: [['Confirmée','Confirmée'],['En cours','En cours'],['Livrée','Livrée'],['Annulée','Annulée'],['Payée','Payée'],['Impayée','Impayée']]
};

// Fiches simples : clients, fournisseurs, produits, dépenses
const AUTO = {clients:['code','CLI-'], fournisseurs:['code','FOU-'], produits:['reference','REF-'], depenses:['numero','DEP-']};
function edit(t, id) {
  const old = find(t, id), [f, p] = AUTO[t];
  const cols = S[t].filter(c => !['id', f, 'stock_actuel'].includes(c));
  form(cols.map(c => c === 'commande_id' ? select(c, cmdOpts(), old[c]) :
    DROPDOWNS[c] ? select(c, DROPDOWNS[c], old[c] || (c === 'actif' ? 'true' : c === 'archive' ? 'false' : '')) :
    field(c, old[c] ?? (c.startsWith('date') ? today() : c === 'actif' ? 'true' : c === 'archive' ? 'false' : ''),
      c.startsWith('date') ? 'date' : /prix|montant|stock|cout|marge/.test(c) ? 'number' : 'text')).join(''), v => {
    if (t === 'depenses' && n(v.montant) <= 0) throw Error('Montant invalide');
    if (old.id) Object.assign(old, v);
    else D[t].push({id:uid(t.slice(0,3).toUpperCase()), [f]:next(t,p,f), ...v, ...(t === 'produits' && {stock_actuel:v.stock_initial || '0'})});
    return save(t);
  });
}
function remove(t, id) {
  if (!confirm('Supprimer ?')) return;
  run(() => {
    const used = {clients:['commandes','client_id'], fournisseurs:['commandes','fournisseur_id'], produits:['lignes_commandes','produit_id']}[t];
    if (used && (D[used[0]].some(r => r[used[1]] === id) || D.lignes_factures.some(r => r.produit_id === id))) throw Error('Suppression refusée : élément utilisé.');
    const x = find(t, id); D[t] = D[t].filter(r => r.id !== id);
    if (t === 'commandes') { stock(x, -1); D.lignes_commandes = D.lignes_commandes.filter(l => l.commande_id !== id); return save(t,'lignes_commandes','produits','mouvements_stock'); }
    if (t === 'factures') { D.lignes_factures = D.lignes_factures.filter(l => l.facture_id !== id); D.affectations_paiements = D.affectations_paiements.filter(a => a.facture_id !== id); return save(t,'lignes_factures','affectations_paiements'); }
    if (t === 'paiements') { pay(x, -1); D.affectations_paiements = D.affectations_paiements.filter(a => a.paiement_id !== id); return save(t,'commandes','factures','affectations_paiements'); }
    return save(t);
  });
}

// Stock : achat = entrée, vente = sortie ; sens -1 = annulation
function stock(o, sens) {
  if (sens < 0 && !['true','1','oui'].includes(String(o.stock_applique).toLowerCase())) return;
  for (const l of D.lignes_commandes.filter(l => l.commande_id === o.id)) {
    const p = find('produits', l.produit_id); if (!p.id) throw Error('Produit introuvable');
    const delta = sens * (o.type === 'Achat fournisseur' ? 1 : -1) * n(l.quantite);
    p.stock_actuel = r2(n(p.stock_actuel) + delta);
    D.mouvements_stock.push({id:uid('MVT'), produit_id:p.id, type:(sens<0?'Annulation ':'') + (o.type === 'Achat fournisseur' ? 'achat':'vente'), quantite:l.quantite, prix_unitaire:l.prix_unitaire, date_mouvement:o.date_commande, reference:o.numero, description:'Commande '+o.numero, commande_id:o.id, ligne_id:l.id, delta_stock:delta});
  }
}
function checkStock() { const p = D.produits.find(p => n(p.stock_actuel) < 0); if (p) throw Error('Stock insuffisant : ' + p.nom); }
// Coût unitaire : coût moyen configuré, sinon prix d'achat
const cost = id => { const p = find('produits', id); return n(p.cout_moyen_pondere) || n(p.prix_achat); };
function profit(o) {
  const l = D.lignes_commandes.filter(l => l.commande_id === o.id);
  if (o.type !== 'Vente client' || !l.length) return '';
  return r2(n(o.total_ttc) - l.reduce((s,x) => s + n(x.quantite) * (x.cout_unitaire ? n(x.cout_unitaire) : cost(x.produit_id)), 0)
    - D.depenses.filter(d => d.commande_id === o.id).reduce((s,d) => s + n(d.montant), 0));
}

function ligne(l = {}) {
  const d = document.createElement('div'); d.className = 'ligne';
  d.innerHTML = `<select title="Produit">${D.produits.filter(p => p.archive !== 'true' || p.id === l.produit_id).map(p => `<option value="${esc(p.id)}" ${p.id===l.produit_id?'selected':''}>${esc(p.nom)} (${esc(p.stock_actuel)})</option>`).join('')}</select><input placeholder="Qté" type="number" step="any" min="0.001" required value="${esc(l.quantite)}"><input placeholder="Prix" type="number" step="any" min="0" required value="${esc(l.prix_unitaire)}"><input placeholder="Remise" type="number" step="any" min="0" value="${esc(l.remise_ligne)}"><button type="button">×</button>`;
  d.querySelector('button').onclick = () => d.remove();
  $('#lignes').append(d);
}
function order(id) {
  const o = find('commandes', id);
  if (o.id && D.factures.some(f => f.commande_id === id)) return alert('Commande facturée : supprimez d’abord la facture.');
  form(select('type', [['Vente client','Vente client'],['Achat fournisseur','Achat fournisseur']], o.type)
    + select('client_id', [['',''], ...D.clients.map(c => [c.id, c.nom+' '+c.prenom])], o.client_id)
    + select('fournisseur_id', [['',''], ...D.fournisseurs.map(c => [c.id, c.nom])], o.fournisseur_id)
    + field('date_commande', o.date_commande || today(), 'date') + select('statut', DROPDOWNS.statut, o.statut || 'Confirmée')
    + '<div id="lignes"></div><button type="button" onclick="ligne()">+ Article</button>'
    + field('remise', o.remise, 'number') + field('frais_transport', o.frais_transport, 'number'), v => {
    const achat = v.type === 'Achat fournisseur';
    if (!(achat ? v.fournisseur_id : v.client_id)) throw Error('Choisissez le tiers');
    v[achat ? 'client_id' : 'fournisseur_id'] = '';
    const oid = o.id || uid('CMD');
    const lines = [...document.querySelectorAll('.ligne')].map(d => {
      const [p, q, pu, rem] = [...d.querySelectorAll('select,input')].map(x => x.value);
      if (n(q) <= 0) throw Error('Quantité invalide');
      return {id:uid('LIG'), commande_id:oid, produit_id:p, quantite:q, prix_unitaire:pu, remise_ligne:rem, sous_total:r2(n(q)*n(pu)-n(rem)), cout_unitaire:achat ? '' : cost(p)};
    });
    if (!lines.length) throw Error('Ajoutez un article');
    const ht = r2(lines.reduce((s,l) => s + l.sous_total, 0)), ttc = r2(ht - n(v.remise) + n(v.frais_transport)), paye = n(o.montant_paye);
    if (ttc < paye || ttc < 0) throw Error('Total inférieur au montant payé ou négatif');
    if (o.id) stock(o, -1);
    const row = o.id ? o : {id:oid, numero:next('commandes','CMD-','numero')};
    Object.assign(row, v, {total_ht:ht, total_ttc:ttc, montant_paye:paye, reste_a_payer:r2(ttc-paye), stock_applique:'true'});
    if (!o.id) D.commandes.push(row);
    D.lignes_commandes = D.lignes_commandes.filter(l => l.commande_id !== oid).concat(lines);
    stock(row, 1); checkStock();
    return save('commandes','lignes_commandes','produits','mouvements_stock');
  });
  const updateTiers = () => {
    const achat = $('#dlg select[name="type"]')?.value === 'Achat fournisseur';
    const client = $('#dlg select[name="client_id"]');
    const fournisseur = $('#dlg select[name="fournisseur_id"]');
    if (client) {
      client.disabled = achat;
      client.closest('label').style.opacity = achat ? '.45' : '1';
    }
    if (fournisseur) {
      fournisseur.disabled = !achat;
      fournisseur.closest('label').style.opacity = !achat ? '.45' : '1';
    }
  };
  $('#dlg select[name="type"]')?.addEventListener('change', updateTiers);
  updateTiers();
  const l = D.lignes_commandes.filter(l => l.commande_id === id); l.length ? l.forEach(ligne) : ligne();
}

// Paiements : mise à jour de la commande et de sa facture
function pay(p, sens) {
  for (const x of [find('commandes', p.commande_id), D.factures.find(f => f.commande_id === p.commande_id)]) {
    if (!x || !x.id) continue;
    const paye = r2(n(x.montant_paye) + sens * n(p.montant));
    if (paye > n(x.total_ttc)) throw Error('Le paiement dépasse le reste à payer');
    x.montant_paye = paye; x.reste_a_payer = r2(n(x.total_ttc) - paye);
    if (x.date_facture) x.statut = x.reste_a_payer <= 0 ? 'Payée' : 'Impayée';
  }
}
function payment() {
  form(select('commande_id', cmdOpts()) + field('date_paiement', today(), 'date') + field('montant', '', 'number') + select('mode', DROPDOWNS.mode_paiement, 'Espèces') + field('reference') + field('notes'), v => {
    const o = find('commandes', v.commande_id), f = D.factures.find(f => f.commande_id === o.id);
    if (!o.id || n(v.montant) <= 0) throw Error('Commande et montant obligatoires');
    const p = {id:uid('PAI'), numero:next('paiements','PAY-','numero'), ...v, tiers_type:o.type === 'Vente client' ? 'client':'fournisseur', tiers_id:o.client_id || o.fournisseur_id, facture_ids:f ? f.id : ''};
    pay(p, 1); D.paiements.push(p);
    if (f) D.affectations_paiements.push({id:uid('AFF'), paiement_id:p.id, facture_id:f.id, montant:v.montant});
    return save('paiements','commandes','factures','affectations_paiements');
  });
}
function invoice() {
  const libres = D.commandes.filter(o => !D.factures.some(f => f.commande_id === o.id));
  form(select('commande_id', libres.map(o => [o.id, `${o.numero} — ${tiers(o)} — ${o.total_ttc} MAD`])), v => {
    const o = find('commandes', v.commande_id); if (!o.id) throw Error('Aucune commande');
    const f = {...o, id:uid('FAC'), numero:next('factures','FAC-','numero'), commande_id:o.id, date_facture:today(), tva:0, statut:n(o.reste_a_payer) <= 0 ? 'Payée':'Impayée'};
    D.factures.push(f);
    D.lignes_commandes.filter(l => l.commande_id === o.id).forEach(l => D.lignes_factures.push({...l, id:uid('LIF'), facture_id:f.id, remise:l.remise_ligne}));
    D.paiements.filter(p => p.commande_id === o.id).forEach(p => D.affectations_paiements.push({id:uid('AFF'), paiement_id:p.id, facture_id:f.id, montant:p.montant}));
    return save('factures','lignes_factures','affectations_paiements');
  });
}
function show(id) {
  const f = find('factures', id), P = Object.fromEntries(D.parametres.map(p => [p.cle, p.valeur]));
  $('#main').innerHTML = `<button onclick="print()">Imprimer / PDF</button><button onclick="render()">Retour</button>
  <img src="logo.jpeg" height="80" alt=""><h2>Rihal Souss</h2><p>${esc(P.adresse_cooperative)} ${esc(P.telephone_cooperative)}</p>
  <h3>Facture ${esc(f.numero)} — ${esc(f.date_facture)}</h3><p dir="auto">${esc(tiers(f))}</p>`
  + table(['Produit','Qté','Prix','Total'], D.lignes_factures.filter(l => l.facture_id === id).map(l => [find('produits',l.produit_id).nom, l.quantite, l.prix_unitaire, l.sous_total].map(esc)))
  + `<p>HT ${esc(f.total_ht)} · Remise ${esc(f.remise)} · Transport ${esc(f.frais_transport)}</p><h3>Total TTC ${esc(f.total_ttc)} MAD — Reste ${esc(f.reste_a_payer)}</h3>`;
}

const table = (h, rows) => `<div class="table-wrap"><table><thead><tr>${h.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const btn = (label, call) => `<button onclick="${esc(call)}">${label}</button>`;
const filterTable = value => {
  const needle = value.trim().toLowerCase();
  document.querySelectorAll('.table-wrap tbody tr').forEach(row => {
    row.hidden = needle !== '' && !row.textContent.toLowerCase().includes(needle);
  });
};
function render() {
  document.body.classList.remove('login-mode');
  $('#nav').innerHTML = `<div class="brand"><div class="brand-mark">RS</div><div><strong>Rihal Souss</strong><small>Gestion commerciale</small></div></div>
    <button class="nav-item mobile-menu" type="button" onclick="document.querySelector('.nav-list').classList.toggle('open')" aria-label="Ouvrir le menu"><span class="nav-icon">☰</span> Menu</button>
    <div class="nav-list">${PAGES.map(p => `<button type="button" class="nav-item ${p===page?'active':''}" onclick="page='${p}';document.querySelector('.nav-list').classList.remove('open');render()"><span class="nav-icon">${PAGE_META[p][1]}</span><span>${PAGE_META[p][0]}</span></button>`).join('')}</div>
    <div class="nav-footer">Rihal Souss · 2026</div>`;
  document.querySelector('.mobile-menu').style.display = window.innerWidth <= 700 ? 'flex' : 'none';
  const [title] = PAGE_META[page];
  let h = `<header class="page-header"><div><h1>${esc(title)}</h1><p>${page === 'tableau' ? 'Vue générale de votre activité' : 'Gestion et suivi des données'}</p></div></header>`;
  if (page === 'tableau') {
    const ventes = D.commandes.filter(o => o.type === 'Vente client'), sum = (a,f) => r2(a.reduce((s,x) => s + n(f(x)), 0));
    h += `<section class="cards">
      <article class="card card-accent"><div class="card-label">Clients</div><div class="card-value">${D.clients.length}</div></article>
      <article class="card card-accent"><div class="card-label">Produits</div><div class="card-value">${D.produits.length}</div></article>
      <article class="card card-accent"><div class="card-label">Ventes</div><div class="card-value">${sum(ventes,o=>o.total_ttc).toLocaleString('fr-FR')} MAD</div></article>
      <article class="card"><div class="card-label">Reste à encaisser</div><div class="card-value">${sum(ventes,o=>o.reste_a_payer).toLocaleString('fr-FR')} MAD</div></article>
      <article class="card"><div class="card-label">Dépenses</div><div class="card-value">${sum(D.depenses,d=>d.montant).toLocaleString('fr-FR')} MAD</div></article>
      <article class="card"><div class="card-label">Profit commandes</div><div class="card-value">${sum(ventes,profit).toLocaleString('fr-FR')} MAD</div></article>
    </section>`;
    h += '<section class="panel warning-panel"><div class="panel-head"><h2>Stock bas</h2><span class="badge">' + D.produits.filter(p => p.archive !== 'true' && n(p.stock_actuel) <= n(p.stock_minimum)).length + ' produit(s)</span></div>' + table(['Produit','Stock','Minimum'], D.produits.filter(p => p.archive !== 'true' && n(p.stock_actuel) <= n(p.stock_minimum)).map(p => [p.nom,p.stock_actuel,p.stock_minimum].map(esc))) + '</section>';
  } else if (page === 'parametres') {
    h += `<div class="toolbar">${btn('Modifier les paramètres', 'settings()')}${btn('Actualiser', 'run(()=>api({}))')}</div>
      <section class="panel"><div class="panel-head"><h2>Importer des données</h2></div><div style="padding:16px"><label>Fichiers CSV — les tables sélectionnées seront remplacées<input type="file" multiple accept=".csv" onchange="importCSV(this.files)"></label></div></section>`;
  } else {
    const t = page, cols = S[t].filter(c => !['id','stock_applique','facture_ids','tiers_id','tiers_type'].includes(c));
    h += `<section class="panel"><div class="panel-head"><div class="toolbar">${btn('Ajouter', AUTO[t] ? `edit('${t}')` : {commandes:'order()', factures:'invoice()', paiements:'payment()'}[t])}${btn('Actualiser', 'run(()=>api({}))')}</div><input class="search" type="search" placeholder="Rechercher…" oninput="filterTable(this.value)" aria-label="Rechercher"></div>`;
    h += table([...cols, ...(t === 'commandes' ? ['profit'] : []), 'Actions'], D[t].map(r => [
      ...cols.map(c => esc(c === 'client_id' ? find('clients',r[c]).nom : c === 'fournisseur_id' ? find('fournisseurs',r[c]).nom : c === 'commande_id' ? find('commandes',r[c]).numero : r[c])),
      ...(t === 'commandes' ? [profit(r)] : []),
      `<span class="row-actions">${AUTO[t] ? btn('Modifier', `edit('${t}','${r.id}')`) : t === 'commandes' ? btn('Modifier', `order('${r.id}')`) : t === 'factures' ? btn('Voir', `show('${r.id}')`) : ''}${btn('Supprimer', t === 'commandes' ? `delOrder('${r.id}')` : `remove('${t}','${r.id}')`)}</span>`]));
    h += '</section>';
  }
  $('#main').innerHTML = h;
}
function delOrder(id) {
  if (D.factures.some(f => f.commande_id === id) || D.paiements.some(p => p.commande_id === id)) return alert('Supprimez d’abord la facture et les paiements liés.');
  run(() => { if (!confirm('Supprimer ?')) return; const o = find('commandes', id); stock(o,-1); checkStock();
    D.commandes = D.commandes.filter(x => x.id !== id); D.lignes_commandes = D.lignes_commandes.filter(l => l.commande_id !== id);
    return save('commandes','lignes_commandes','produits','mouvements_stock'); });
}
function settings() {
  const keys = ['adresse_cooperative','telephone_cooperative'];
  form(keys.map(k => field(k, D.parametres.find(p => p.cle === k)?.valeur)).join(''), v => {
    for (const k of keys) { const p = D.parametres.find(p => p.cle === k); p ? p.valeur = v[k] : D.parametres.push({cle:k, valeur:v[k]}); }
    return save('parametres');
  });
}
// Lecture CSV ";" avec guillemets
function parseCSV(s) {
  const rows = [[]]; let v = '', q = false;
  s = s.replace(/^\uFEFF/, '').replace(/\r/g,'');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i+1] === '"') { v += c; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ';' || c === '\n') { rows.at(-1).push(v); v = ''; if (c === '\n') rows.push([]); }
    else v += c;
  }
  rows.at(-1).push(v);
  const h = rows.shift();
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(h.map((k,i) => [k, r[i] ?? ''])));
}
function importCSV(files) {
  run(async () => {
    const names = [];
    for (const f of files) { const t = f.name.replace('.csv',''); if (S[t]) { D[t] = parseCSV(await f.text()); names.push(t); } }
    if (names.length) await save(...names);
    alert(names.length + ' table(s) importée(s)');
  });
}
function login() {
  document.body.classList.add('login-mode');
  $('#nav').innerHTML = `<div class="brand"><div class="brand-mark">RS</div><div><strong>Rihal Souss</strong><small>Gestion commerciale</small></div></div>`;
  $('#main').innerHTML = `<div class="login-shell"><section class="login-card"><h1>Bienvenue</h1><p class="subtitle">Connectez-vous à votre espace Rihal Souss</p><form>${field('Adresse de connexion', localStorage.url)}
    ${field('Clé d’accès','','password')}<button type="submit">Se connecter</button></form></section></div>`;
  $('#main form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter; b.disabled = true;
    const inputs = e.target.querySelectorAll('input');
    localStorage.url = inputs[0].value.trim();
    sessionStorage.cle = inputs[1].value;
    try { await api({}); render(); } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}
login();
