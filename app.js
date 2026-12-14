
{
/* Pure logic: exclusions, swaps, grocery math, text scanning, import parsing. No DOM. */
const MP = (() => {
  const ALLERGENS = [
    { k: 'dairy', l: 'Dairy', d: 'Milk, butter, cheese, cream, yogurt, ghee.' },
    { k: 'egg', l: 'Eggs', d: 'Eggs, mayonnaise, egg noodles.' },
    { k: 'fish', l: 'Fish', d: 'Fish, anchovies, fish sauce, Worcestershire, most kimchi.' },
    { k: 'shellfish', l: 'Shellfish', d: 'Shrimp and other shellfish (crustaceans and mollusks), oyster sauce, and most Thai curry pastes, which contain shrimp paste.' },
    { k: 'treenut', l: 'Tree nuts', d: 'Almonds, cashews, pine nuts, pesto.' },
    { k: 'peanut', l: 'Peanuts', d: 'Peanuts and peanut butter.' },
    { k: 'gluten', l: 'Gluten', d: 'Wheat, barley, pasta, flour tortillas, soy sauce. Broths and sauces switch to a version labeled gluten-free.' },
    { k: 'soy', l: 'Soy', d: 'Soy sauce, tofu, edamame, miso, hoisin, gochujang.' },
    { k: 'sesame', l: 'Sesame', d: 'Sesame oil and seeds, tahini, hoisin.' },
    { k: 'coconut', l: 'Coconut', d: 'Since 2025 the FDA no longer counts coconut as a tree nut, so US labels may not flag it. Read the ingredient list.' },
  ];
  const AKEYS = ALLERGENS.map(a => a.k);
  const MEAT = ['poultry', 'beef', 'pork', 'lamb', 'othermeat'];
  const DIETS = [
    { k: 'vegetarian', l: 'Vegetarian', t: [...MEAT, 'fish', 'shellfish'] },
    { k: 'vegan', l: 'Vegan', t: [...MEAT, 'fish', 'shellfish', 'dairy', 'egg', 'honey'] },
    { k: 'pescatarian', l: 'Pescatarian', t: MEAT },
    { k: 'nopork', l: 'No pork', t: ['pork'] },
    { k: 'noredmeat', l: 'No red meat', t: ['beef', 'pork', 'lamb', 'othermeat'] },
    { k: 'noalcohol', l: 'No alcohol', t: ['alcohol'] },
  ];
  const GROUPS = { 'mushrooms': { t: 'mushroom' }, 'nightshades': { t: 'nightshade' }, 'onion & garlic': { t: 'allium' }, 'spicy food': { spicy: true } };
  const WORD_TAGS = {
    dairy: ['dairy'], gluten: ['gluten'], wheat: ['gluten'], soy: ['soy'], shellfish: ['shellfish'], fish: ['fish'],
    pork: ['pork'], beef: ['beef'], lamb: ['lamb'], poultry: ['poultry'], meat: MEAT, alcohol: ['alcohol'],
    sesame: ['sesame'], peanut: ['peanut'], peanuts: ['peanut'], 'tree nut': ['treenut'], 'tree nuts': ['treenut'],
    coconut: ['coconut'], mushroom: ['mushroom'], nightshade: ['nightshade'], allium: ['allium'],
  };
  const TAG_LABEL = {
    dairy: 'dairy', egg: 'eggs', fish: 'fish', shellfish: 'shellfish', treenut: 'tree nuts', peanut: 'peanuts', gluten: 'gluten',
    soy: 'soy', sesame: 'sesame', coconut: 'coconut', poultry: 'poultry', beef: 'beef', pork: 'pork', lamb: 'lamb',
    othermeat: 'other meat', alcohol: 'alcohol', honey: 'honey', mushroom: 'mushrooms', nightshade: 'nightshades', allium: 'onion & garlic', hot: 'chile heat',
  };
  const ALL_TAGS = Object.keys(TAG_LABEL);
  const PROTEINS = ['chicken', 'turkey', 'beef', 'pork', 'lamb', 'fish', 'shrimp', 'tofu', 'beans', 'eggs', 'veggie'];
  const AISLES = ['produce', 'meat', 'seafood', 'dairy', 'bakery', 'pantry', 'frozen', 'spices', 'staples'];

  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFC').trim().replace(/\s+/g, ' ');
  function singular(w) {
    w = norm(w);
    if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ches|shes|xes|oes)$/.test(w)) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
    return w;
  }
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const termRe = t => {
    const s = singular(t);
    // a -y word's plural is -ies: strawberries, anchovies
    const body = /[^aeiou]y$/.test(s) ? reEsc(s.slice(0, -1)) + '(?:y|ies)' : reEsc(s) + '(?:e?s)?';
    return new RegExp('(^|[^a-zà-ÿ])' + body + '($|[^a-zà-ÿ])', 'i');
  };
  // "nut-free pesto" or "vegan butter (soy/nut/coconut-free)" must not match a dislike of nuts or coconut
  const FREE_RE = /[a-z'\/]*[a-z]-free\b/gi;
  const unfree = s => String(s).replace(FREE_RE, ' ');

  /* Words that name one of the standard allergens. Typed as an allergy they turn on the allergen itself,
     which also covers what a word can't: brioche for eggs, walnuts and peanut butter for "nuts". */
  const ALLERGY_WORDS = {
    dairy: ['dairy'], milk: ['dairy'], lactose: ['dairy'], casein: ['dairy'], whey: ['dairy'],
    egg: ['egg'], fish: ['fish'], 'finned fish': ['fish'],
    shellfish: ['shellfish'], crustacean: ['shellfish'], mollusk: ['shellfish'], mollusc: ['shellfish'],
    seafood: ['fish', 'shellfish'],
    'tree nut': ['treenut'], treenut: ['treenut'], nut: ['treenut', 'peanut'], peanut: ['peanut'], groundnut: ['peanut'],
    gluten: ['gluten'], wheat: ['gluten'], soy: ['soy'], soya: ['soy'], soybean: ['soy'],
    sesame: ['sesame'], 'sesame seed': ['sesame'], coconut: ['coconut'],
  };
  const allergyKeys = term => { const t = norm(term); return ALLERGY_WORDS[t] || ALLERGY_WORDS[singular(t)] || null; };

  // accents don't matter when matching or searching: "puree" finds purée, "jalapeno" finds jalapeño
  const fold = s => norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '');

  /* Does a pantry entry match a free-text dislike like "olives" or "cilantro"?
     An allergy also counts def.rel: things a dislike can ignore but an allergy can't (avocado oil, plantains for banana). */
  function termHits(def, term, allergy) {
    const t = norm(term);
    if (!t || GROUPS[t]) return false;
    if (WORD_TAGS[t] && WORD_TAGS[t].some(x => (def.t || []).includes(x))) return true;
    const f = fold(t), s = singular(f);
    if (allergy && (def.rel || []).some(x => singular(fold(x)) === s)) return true;
    if ((def.not || []).some(x => singular(fold(x)) === s)) return false;
    const re = termRe(f);
    return re.test(fold(unfree(def.n))) || (def.aka || []).some(a => re.test(fold(unfree(a))));
  }

  /* Is a dislike only a hidden part of this item: fish in fish sauce, chicken in chicken broth, egg in a cake? */
  function hidHit(def, term) {
    const s = singular(fold(term));
    return !!s && (def.hid || []).some(h => singular(fold(h)) === s);
  }

  /* Merge everyone who's eating into one set of rules, remembering who asked for what. */
  function exclusions(people) {
    const on = people.filter(p => p && p.on !== false);
    const tags = new Map(), terms = [], spicy = [];
    const add = (t, who, kind, soft) => { if (!tags.has(t)) tags.set(t, []); tags.get(t).push(soft ? { who, kind, soft: true } : { who, kind }); };
    for (const p of on) {
      const who = p.name || 'Someone';
      for (const a of p.allergens || []) if (AKEYS.includes(a)) add(a, who, 'allergy');
      for (const d of p.diets || []) { const D = DIETS.find(x => x.k === d); if (D) D.t.forEach(t => add(t, who, D.l.toLowerCase())); }
      // allergies to foods outside the standard list (avocado, banana): hard stops, never "OK mixed in"
      for (const x of p.allergyFoods || []) {
        const t = norm(x), g = GROUPS[t], keys = allergyKeys(t);
        if (!t) continue;
        if (keys) keys.forEach(k => add(k, who, 'allergy'));
        else if (g && g.t) add(g.t, who, 'allergy');
        else if (g && g.spicy) spicy.push(who);
        else if (WORD_TAGS[t]) WORD_TAGS[t].forEach(tg => add(tg, who, 'allergy'));
        else terms.push({ term: t, who, kind: 'allergy' });
      }
      const soft = new Set((p.soft || []).map(norm));
      for (const x of p.dislikes || []) {
        const t = norm(x), g = GROUPS[t], s = soft.has(t);
        if (!t) continue;
        if (g && g.t) add(g.t, who, 'dislike', s);
        else if (g && g.spicy) spicy.push(who);
        else if (WORD_TAGS[t]) WORD_TAGS[t].forEach(tg => add(tg, who, 'dislike', s));
        else terms.push(s ? { term: t, who, soft: true } : { term: t, who });
      }
    }
    return { tags, terms, spicy, people: on };
  }

  /* A dislike marked "OK hidden" skips items where the thing is only a hidden part (def.hid): fish in fish sauce.
     Allergies and diets never bend, and a plain dislike also catches the hidden part ("shrimp" vs curry paste). */
  function conflicts(def, ex) {
    const out = [];
    if (!def) return out;
    const hid = def.hid || [];
    for (const t of def.t || []) if (ex.tags.has(t)) {
      const by = hid.includes(t) ? ex.tags.get(t).filter(b => !b.soft) : ex.tags.get(t);
      if (by.length) out.push({ tag: t, by });
    }
    for (const tm of ex.terms) {
      const h = hidHit(def, tm.term), al = tm.kind === 'allergy';
      if (tm.soft ? !h && termHits(def, tm.term) : h || termHits(def, tm.term, al)) out.push({ term: tm.term, by: [{ who: tm.who, kind: al ? 'allergy' : 'dislike' }] });
    }
    return out;
  }
  /* What an "OK hidden" dislike let through, so the recipe can say so. */
  function softNotes(def, ex) {
    const out = [], hid = (def && def.hid) || [];
    if (!hid.length) return out;
    for (const t of def.t || []) {
      const by = hid.includes(t) && ex.tags.has(t) ? ex.tags.get(t) : [];
      if (by.length && by.every(b => b.soft)) out.push({ tag: t, by });
    }
    for (const tm of ex.terms) if (tm.soft && hidHit(def, tm.term)) out.push({ term: tm.term, by: [{ who: tm.who, kind: 'dislike' }] });
    return out;
  }
  /* Pantry items where a dislike would only be hidden, for the hint next to the toggle. */
  function hiddenIn(dict, term) {
    const t = norm(term), g = GROUPS[t], tags = g ? (g.t ? [g.t] : []) : (WORD_TAGS[t] || []), s = singular(t);
    return Object.values(dict).filter(d => !/[,+(]/.test(d.n) && (d.hid || []).some(h => tags.includes(h) || singular(h) === s)).map(d => d.n);
  }

  /* Household swap picks reorder the candidates; a pick that hits someone's restriction is skipped like any other. */
  function orderSwaps(def, prefs) {
    const sw = def.sw || [], p = prefs && prefs[def.n];
    return p && sw.includes(p) ? [p, ...sw.filter(x => x !== p)] : sw;
  }
  function swapOptions(def, ex, dict) {
    return (def.sw || []).map(n => dict[n]).filter(s => s && !conflicts(s, ex).length);
  }
  /* The core decision. A hit with a safe swap is swapped; otherwise optional items are dropped and required ones block the dish. */
  function check(r, ex, dict, prefs) {
    const res = { ok: true, block: [], swap: [], skip: [] };
    if (ex.spicy.length && r.h >= 2) { res.ok = false; res.block.push({ spicy: true, by: ex.spicy.map(who => ({ who, kind: 'dislike' })) }); }
    for (const ing of r.i) {
      const def = ing.d || dict[ing.n];
      if (!def) { res.ok = false; res.block.push({ ing, unknown: true }); continue; }
      if (ex.spicy.length && ing.o && (def.t || []).includes('hot')) { res.skip.push({ ing, why: [{ tag: 'hot', by: ex.spicy.map(who => ({ who, kind: 'dislike' })) }] }); continue; }
      const c = conflicts(def, ex);
      if (!c.length) continue;
      const alt = orderSwaps(def, prefs).map(n => dict[n]).find(s => s && !conflicts(s, ex).length);
      if (alt) res.swap.push({ ing, to: alt, why: c });
      else if (ing.o) res.skip.push({ ing, why: c });
      else { res.ok = false; res.block.push({ ing, why: c }); }
    }
    return res;
  }

  function resolve(r, ex, dict, ck) {
    ck = ck || check(r, ex, dict);
    const sw = new Map(ck.swap.map(s => [s.ing, s])), sk = new Map(ck.skip.map(s => [s.ing, s]));
    return r.i.map(ing => ({ ing, def: ing.d || dict[ing.n], swap: sw.get(ing) || null, skip: sk.get(ing) || null }));
  }

  function whyText(c) {
    const what = c.spicy ? 'too spicy' : c.tag ? TAG_LABEL[c.tag] : '“' + c.term + '”';
    const who = [...new Set((c.by || []).map(b => b.who))];
    const kinds = [...new Set((c.by || []).map(b => b.kind))];
    return what + (who.length ? ' (' + who.join(', ') + (kinds.length === 1 ? ': ' + kinds[0] : '') + ')' : '');
  }

  /* Pool filter for the non-safety preferences. */
  const MEALS = ['main', 'breakfast', 'snack', 'dessert'];
  const mealOf = r => MEALS.find(k => k !== 'main' && (r.g || []).includes(k)) || 'main';
  const sourceOf = r => r.x === 'mealdb' ? 'mealdb' : r.x === 'import' || r.x === 'invent' ? 'mine' : r.x === 'house' ? 'house' : 'ours';
  function inPool(r, f, marks) {
    if (marks[r.id] === -1) return false;
    if (f.meal && f.meal !== 'any' && mealOf(r) !== f.meal) return false;
    if (f.src && f.src !== 'all' && sourceOf(r) !== f.src) return false;
    if (f.time && r.t > f.time) return false;
    if (f.protein && r.p !== f.protein) return false;
    if (f.cuisine && r.c !== f.cuisine) return false;
    if (f.freeze && !r.z) return false;
    if (f.cold && !(r.g || []).includes('cold')) return false;
    if (f.fav && marks[r.id] !== 1) return false;
    return true;
  }

  /* Quantities */
  const FR = [[0, ''], [0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  function fq(x) {
    if (x == null || !isFinite(x)) return '';
    let w = Math.floor(x + 1e-6); const f = x - w;
    const hit = FR.find(([v]) => Math.abs(f - v) < 0.04);
    if (!hit) return String(Math.round(x * 100) / 100);
    if (hit[0] === 1) w += 1;
    const g = hit[0] === 1 ? '' : hit[1];
    return w ? w + g : (g || '0');
  }
  const UPL = { cup: 'cups', clove: 'cloves', bunch: 'bunches', inch: 'inches', stalk: 'stalks', head: 'heads', pint: 'pints', block: 'blocks', slice: 'slices', can: 'cans', jar: 'jars', pinch: 'pinches', package: 'packages', piece: 'pieces', sprig: 'sprigs' };
  function unitFmt(u, q) {
    if (!u) return '';
    if (q == null || q <= 1) return u;
    const parts = u.split(' '), last = parts.pop();
    return [...parts, UPL[last] || last].join(' ');
  }
  function plural(n) {
    if (/(s|x|z|ch|sh)$/.test(n)) return n;
    if (/(potato|tomato)$/.test(n)) return n + 'es';
    if (/[^aeiou]y$/.test(n)) return n.slice(0, -1) + 'ies';
    return n + 's';
  }
  /* "1 eggs" -> "1 egg", "1 bay leaves" -> "1 bay leaf"; words that stay plural (oats, chickpeas, sprouts) are left alone */
  const ONE = { leaves: 'leaf', loaves: 'loaf', halves: 'half', chillies: 'chilli', chilies: 'chili', cookies: 'cookie', pies: 'pie', brownies: 'brownie', veggies: 'veggie', movies: 'movie', calories: 'calorie' };
  const KEEP_S = /(ss|us|is|vegetables|beans|peas|lentils|oats|greens|noodles|sprouts|grits|molasses|chickpeas|raisins|sultanas|currants|seeds|flakes|crumbs|chips|olives|capers|herbs|spices|fries|clams|mussels|scraps|trimmings|dregs|bits|innards|giblets)$/;
  function oneOf(name) {
    const m = String(name).match(/^(.*?)([a-zà-ÿ]+)$/i);
    if (!m) return name;
    const head = m[1], last = m[2], l = last.toLowerCase();
    if (ONE[l]) return head + ONE[l];
    if (KEEP_S.test(l) || !l.endsWith('s')) return name;
    if (/[^aeiou]ies$/.test(l)) return head + last.slice(0, -3) + 'y';
    if (/(ches|shes|xes|oes)$/.test(l)) return head + last.slice(0, -2);
    return head + last.slice(0, -1);
  }
  function nameFmt(def, q, u) {
    if (u || q == null) return def.n;
    return q > 1 ? (def.pl || plural(def.n)) : oneOf(def.n);
  }
  function amount(q, u) { return [fq(q), unitFmt(u, q)].filter(Boolean).join(' '); }
  function perText(def, q) { return 'for ' + fq(q) + ' ' + (q > 1 ? def.per + 's' : def.per); }

  /* Combined shopping list for the week, after swaps and skips. */
  function grocery(list, ex, dict, prefs) {
    const map = new Map();
    for (const { r, m } of list) {
      for (const x of resolve(r, ex, dict, check(r, ex, dict, prefs))) {
        if (x.skip) continue;
        const raw = x.swap ? x.swap.to : x.def;
        if (!raw) continue;
        // role variants ("egg, for binding", "butter, for baking") are bought as the plain item
        const def = (raw.buy && dict[raw.buy]) || raw;
        const name = def.n;
        let e = map.get(name);
        if (!e) map.set(name, e = { name, aisle: AISLES.includes(def.a) ? def.a : 'pantry', def, units: new Map(), opt: true, from: [] });
        if (!x.ing.o) e.opt = false;
        if (!e.from.includes(r.n)) e.from.push(r.n);
        const u = x.ing.u || '', q = x.ing.q == null ? null : x.ing.q * m, prev = e.units.get(u);
        e.units.set(u, q == null ? (prev == null ? null : prev) : (prev || 0) + q);
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function groceryQty(e) {
    const parts = [];
    for (const [u, q] of e.units) {
      if (q == null) continue;
      parts.push(!u && e.def.per ? perText(e.def, q) : u ? amount(q, u) : fq(q));
    }
    return parts.join(' + ');
  }

  /* Rules detector for text we didn't write (imports, invented recipes). Negatives are stripped first. */
  const SCAN = [
    ['dairy', /\b(milk|butter|buttermilk|cream|cheeses?|cheddar|mozzarella|parmesan|parmigiano|pecorino|romano|ricotta|feta|gouda|gruy[eè]re|brie|mascarpone|halloumi|paneer|queso|cotija|crema|yogh?urt|kefir|labneh|ghee|whey|casein|half[- ]and[- ]half|margarines?|buttery spreads?)\b/i,
      /\b(coconut|oat|almond|soy|rice|cashew|hemp|pea|flax|peanut|nut|seed|sunflower|cocoa|shea|apple)\s+(milk|butter|cream|yogh?urt|cheese)\b|\b(dairy|milk)[- ]free\b[^,;]*|\bnon[- ]?dairy\b[^,;]*|\bplant[- ]based\b[^,;]*|\bvegan\b[^,;]*|\bcream of tartar\b|\bbutter\s+(lettuce|beans?)\b/gi],
    ['egg', /\b(eggs?|egg yolks?|egg whites?|mayo|mayonnaise|aioli|meringue)\b/i, /\beggplants?\b|\begg[- ]free\b[^,;]*|\bvegan\b[^,;]*|\bflax\s*eggs?\b/gi],
    ['fish', /\b(fish|salmon|tuna|cod|tilapia|halibut|trout|sardines?|anchov(y|ies)|mackerel|haddock|snapper|sea bass|branzino|pollock|catfish|swordfish|mahi|bonito|katsuobushi|dashi|worcestershire|caesar|nam pla|kimchi)\b/i, /\bfish[- ]free\b[^,;]*|\bvegan\b[^,;]*/gi],
    ['shellfish', /\b(shrimp|prawns?|crab|lobster|crawfish|crayfish|langoustines?|clams?|mussels?|scallops?|oysters?|squid|calamari|octopus|cuttlefish|curry paste|shrimp paste|belacan|kimchi|xo sauce|snails?|escargots?|conchs?|whelks?)\b/i, /\bvegan\b[^,;]*|\b(shellfish|shrimp)[- ]free\b[^,;]*|\boyster mushrooms?\b/gi],
    ['treenut', /\b(almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|filberts?|macadamias?|pine ?nuts?|pignoli|brazil nuts?|pesto|praline|marzipan|frangipane|nutella|gianduja|amaretto|tree ?nuts?)\b/i, /\bnut[- ]free\b[^,;]*/gi],
    ['peanut', /\b(peanuts?|satay|groundnuts?)\b/i, /\bpeanut[- ]free\b[^,;]*/gi],
    ['gluten', /\b(wheat|flour|breads?|breadcrumbs?|bread crumbs|panko|pasta|spaghetti|penne|rigatoni|ziti|orzo|orecchiette|macaroni|fettuccine|linguine|lasagn[ae]|noodles?|couscous|barley|rye|farro|bulgur|freekeh|spelt|semolina|seitan|soy sauce|shoyu|teriyaki|hoisin|tortillas?|pitas?|naan|wraps?|buns?|rolls?|croutons?|crackers?|beer|malt|gochujang|miso|udon|ramen|soba|dumplings?|wontons?|gnocchi|tempura|roux|biscuits?|puff pastry|phyllo|filo|oats?|oatmeal|worcestershire)\b/i,
      /\b(gluten[- ]free|certified gf)\b[^,;]*|\b(rice|corn|almond|coconut|chickpea|cassava|tapioca|potato)\s+(flour|noodles?|tortillas?|wraps?|starch|vermicelli)\b|\b100% buckwheat\b[^,;]*|\btamari\b|\bcorn ?starch\b|\bglass noodles?\b/gi],
    ['soy', /\b(soy|soya|soybeans?|tofu|tempeh|edamame|miso|tamari|shoyu|teriyaki|hoisin|gochujang|doenjang|natto|yuba|doubanjiang|black bean sauce|margarines?|shortening|crisco)\b/i, /\bsoy[- ]free\b[^,;]*|\b(all[- ])?palm (fruit )?(oil )?shortening\b/gi],
    ['sesame', /\b(sesame|tahini|tahina|za'?atar|furikake|gomasio|benne|halva|hummus|hoisin)\b/i, /\bsesame[- ]free\b[^,;]*/gi],
    ['coconut', /\b(coconut|copra)\b/i, null],
    ['poultry', /\b(chicken|turkey|duck|goose|poultry|quail|cornish hen|schmaltz)\b/i, /\bvegan\b[^,;]*|\bplant[- ]based\b[^,;]*/gi],
    ['beef', /\b(beef|steak|veal|brisket|chuck|sirloin|rib[- ]?eye|flank|skirt steak|short ribs?|oxtail|tallow|suet)\b/i, /\bvegan\b[^,;]*|\bplant[- ]based\b[^,;]*/gi],
    ['pork', /\b(pork|bacon|ham|hams|sausages?|chorizo|prosciutto|pancetta|guanciale|salami|pepperoni|lard|andouille|kielbasa|bratwurst|spam|lardons?|lardo|fatback)\b/i, /\b(chicken|turkey|vegan|plant[- ]based|beef|lamb|veggie)\s+(sausages?|bacon|chorizo|pepperoni|ham)\b/gi],
    ['lamb', /\b(lamb|mutton|goat)\b/i, /\bgoat('?s)? cheese\b/gi],
    // game and other animals the four meat tags miss, so vegetarian filters still catch them
    ['othermeat', /\b(frogs?'? ?legs?|rabbit|hare|venison|bison|elk|kangaroo|alligator|turtle|snails?|escargots?|horse ?meat|wild game)\b/i, /\bvegan\b[^,;]*|\bplant[- ]based\b[^,;]*/gi],
    ['alcohol', /\b(wine|beer|ale|lager|stout|sake|mirin|sherry|vodka|rum|bourbon|whiske?y|brandy|cognac|tequila|mezcal|shaoxing|marsala|vermouth|liqueur|hard cider)\b/i, /\b(wine|sherry|rice|malt)\s+vinegar\b|\bnon[- ]alcoholic\b[^,;]*/gi],
    ['honey', /\bhoney\b/i, null],
    ['mushroom', /\b(mushrooms?|shiitake|cremini|portobello|porcini|chanterelles?|enoki|maitake|morels?|truffles?)\b/i, null],
    ['nightshade', /\b(tomato(es)?|tomatillos?|potato(es)?|eggplants?|aubergines?|peppers?|chiles?|chilies|chili|chilli|paprika|cayenne|jalape[nñ]os?|serranos?|poblanos?|habaneros?|chipotles?|anchos?|guajillos?|scotch bonnets?|sriracha|salsa|harissa|gochugaru|gochujang|marinara|ketchup|pimientos?|pimentos?|curry powder|goji)\b/i,
      /\bsweet potato(es)?\b|\b(black|white|pink|green|sichuan|szechuan)\s+pepper(corns?)?\b|\bpeppercorns?\b|\bsalt (and|&) pepper\b|\b(freshly )?ground pepper\b|\bcracked pepper\b|\bpepper to taste\b/gi],
    ['allium', /\b(onions?|shallots?|garlic|leeks?|chives?|scallions?|ramps)\b/i, null],
    ['hot', /\b(jalape[nñ]os?|serranos?|habaneros?|scotch bonnets?|thai chiles?|bird'?s eye|chipotles?|cayenne|red pepper flakes|chili flakes|crushed red pepper|sriracha|hot sauce|gochujang|gochugaru|harissa|sambal|chili oil|chili crisp|curry paste|sichuan peppercorns?|doubanjiang)\b/i, null],
  ];
  function scanTags(text) {
    const out = new Set(), base = norm(text);
    for (const [tag, pos, neg] of SCAN) {
      const t = neg ? base.replace(neg, ' ') : base;
      if (pos.test(t)) out.add(tag);
    }
    return out;
  }

  /* Map an imported ingredient onto the pantry when the name clearly matches, for swaps and aisle. */
  function lookup(dict, item) {
    const s = norm(item);
    if (dict[s]) return { def: dict[s], exact: true };
    let best = null;
    for (const k in dict) {
      if (k.includes(',') || k.includes('+')) continue;
      if (k.length > (best ? best.n.length : 3) && termRe(k).test(s)) best = dict[k];
    }
    return best ? { def: best, exact: false } : null;
  }
  /* The one pantry item that lists this exact name as another name for itself: kiwifruit -> kiwi, plantain -> plantains.
     Generic words and names two items share don't count: "fish" must not pick up everything cod is called. */
  const ALIAS_DENY = new Set(['fish', 'beans', 'broth', 'stock', 'cheese', 'bread', 'buns', 'nuts', 'tortillas', 'egg', 'eggs', 'milk', 'mayo',
    'pesto', 'curry paste', 'kimchi', 'miso', 'tofu', 'rice', 'oats', 'breadcrumbs', 'seafood', 'chicken', 'lettuce', 'mushrooms', 'squash',
    'salmon', 'tomatoes', 'pepper', 'oil', 'vinegar', 'sugar', 'cream', 'butter', 'salt', 'pasta', 'noodles', 'wine', 'chile', 'chili pepper', 'yogurt']);
  function aliasOf(dict, item) {
    const s = norm(item), ss = singular(s);
    if (!s || ALIAS_DENY.has(s) || ALIAS_DENY.has(ss)) return null;
    let found = null;
    for (const k in dict) {
      if (k.includes(',') || k.includes('+')) continue;
      if ((dict[k].aka || []).some(a => { const n = norm(a); return n === s || singular(n) === ss; })) { if (found) return null; found = dict[k]; }
    }
    return found;
  }

  const UNIT_MAP = {
    tablespoon: 'tbsp', tablespoons: 'tbsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', T: 'tbsp',
    teaspoon: 'tsp', teaspoons: 'tsp', tsp: 'tsp', tsps: 'tsp', t: 'tsp',
    cup: 'cup', cups: 'cup', c: 'cup', pound: 'lb', pounds: 'lb', lb: 'lb', lbs: 'lb', ounce: 'oz', ounces: 'oz', oz: 'oz',
    clove: 'clove', cloves: 'clove', can: 'can', cans: 'can', jar: 'jar', jars: 'jar', bunch: 'bunch', bunches: 'bunch',
    head: 'head', heads: 'head', stalk: 'stalk', stalks: 'stalk', pinch: 'pinch', pinches: 'pinch', slice: 'slice', slices: 'slice',
    package: 'package', packages: 'package', pkg: 'package', inch: 'inch', inches: 'inch', piece: 'piece', pieces: 'piece',
    sprig: 'sprig', sprigs: 'sprig', pint: 'pint', pints: 'pint', quart: 'quart', quarts: 'quart', g: 'g', gram: 'g', grams: 'g',
    kg: 'kg', ml: 'ml', l: 'l', liter: 'l', liters: 'l', litre: 'l', block: 'block', blocks: 'block',
  };
  function unitNorm(u) {
    const raw = String(u || '').trim().replace(/\.$/, '');
    if (!raw) return '';
    if (raw === 'T') return 'tbsp';
    const k = raw.toLowerCase();
    return UNIT_MAP[k] || k.slice(0, 20);
  }
  const UF = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  function parseQ(s) {
    s = String(s).trim();
    let m;
    if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
    if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
    if ((m = s.match(/^(\d*)\s*([¼½¾⅓⅔⅛])$/))) return (m[1] ? +m[1] : 0) + UF[m[2]];
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  }

  /* Structured data: most recipe sites embed schema.org Recipe JSON-LD for search engines. */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', frac13: '⅓', frac23: '⅔', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', ntilde: 'ñ', times: '×' };
  function clean(s) {
    return String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
      if (e[0] !== '#') return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
      try { return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)); } catch (err) { return ' '; }
    }).replace(/\s+/g, ' ').trim();
  }
  function findRecipe(node, depth) {
    depth = depth || 0;
    if (!node || depth > 7) return null;
    if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; } return null; }
    if (typeof node !== 'object') return null;
    const types = [].concat(node['@type'] || []);
    if (types.some(t => typeof t === 'string' && /(^|[:/])recipe$/i.test(t))) return node;
    for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item', 'hasPart']) {
      if (node[k]) { const r = findRecipe(node[k], depth + 1); if (r) return r; }
    }
    return null;
  }
  function flatSteps(ins, out, depth) {
    out = out || []; depth = depth || 0;
    if (!ins || depth > 6 || out.length >= 30) return out;
    if (typeof ins === 'string') { for (const part of ins.split(/\r?\n+/)) { const c = clean(part); if (c) out.push(c); } }
    else if (Array.isArray(ins)) ins.forEach(x => flatSteps(x, out, depth + 1));
    else if (typeof ins === 'object') {
      if (ins.itemListElement) flatSteps(ins.itemListElement, out, depth + 1);
      else if (ins.text) out.push(clean(ins.text));
      else if (ins.name) out.push(clean(ins.name));
    }
    return out;
  }
  function isoMin(s) {
    const m = String(s || '').match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i);
    if (!m) return 0;
    return (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0);
  }
  function fromLD(payload) {
    let rec = null;
    for (const b of (payload && Array.isArray(payload.ld) ? payload.ld : [])) {
      try { rec = findRecipe(typeof b === 'string' ? JSON.parse(b) : b); } catch (e) { rec = null; }
      if (rec) break;
    }
    if (!rec) return null;
    const raw = Array.isArray(rec.recipeIngredient) ? rec.recipeIngredient : Array.isArray(rec.ingredients) ? rec.ingredients : [];
    const lines = raw.map(clean).filter(Boolean).slice(0, 60);
    if (!lines.length) return null;
    const y = [].concat(rec.recipeYield || []).join(' ');
    const serv = (y.match(/\d+/) || [])[0];
    const minutes = isoMin(rec.totalTime) || (isoMin(rec.prepTime) + isoMin(rec.cookTime)) || null;
    const cuisine = clean([].concat(rec.recipeCuisine || [])[0] || '');
    const who = v => typeof v === 'string' ? v : Array.isArray(v) ? who(v[0]) : v && typeof v === 'object' ? String(v.name || '') : '';
    return { name: clean(rec.name) || clean(payload.title), lines, steps: flatSteps(rec.recipeInstructions).slice(0, 30), minutes, servings: serv ? +serv : null, cuisine,
      credit: clean(who(rec.publisher)).slice(0, 60), author: clean(who(rec.author)).slice(0, 60) };
  }
  const PROTEIN_RE = [['shrimp', /\b(shrimp|prawns?|scallops?|crab|lobster|mussels?|clams?)\b/], ['fish', /\b(salmon|tuna|cod|tilapia|halibut|trout|fish|sardines?|mackerel|snapper|haddock)\b/], ['chicken', /\bchicken\b/], ['turkey', /\bturkey\b/], ['beef', /\b(beef|steak|chuck|brisket|sirloin)\b/], ['pork', /\b(pork|bacon|sausage|chorizo|ham)\b/], ['lamb', /\blamb\b/], ['tofu', /\b(tofu|tempeh)\b/], ['beans', /\b(beans?|lentils?|chickpeas?|garbanzos?)\b/], ['eggs', /\beggs?\b/]];
  function guessProtein(ings) {
    const text = ings.map(x => norm(x.n || x.item)).join(' | ');
    for (const [p, re] of PROTEIN_RE) if (re.test(text)) return p;
    return 'veggie';
  }

  /* Rules-only reader: pull "qty unit item, note" lines out of pasted recipe text. */
  const QTY_RE = /^((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?\s*[¼½¾⅓⅔⅛]?|[¼½¾⅓⅔⅛])(?:\s*(?:-|–|to)\s*(?:\d+(?:\.\d+)?|\d+\/\d+|[¼½¾⅓⅔⅛]))?\s*/;
  const UNIT_RE = /^(tablespoons?|tbsps?|tbs|tbl|T|teaspoons?|tsps?|t|cups?|c|pounds?|lbs?|ounces?|oz|cloves?|cans?|jars?|bunch(?:es)?|heads?|stalks?|pinch(?:es)?|slices?|packages?|pkg|inch(?:es)?|pieces?|sprigs?|pints?|quarts?|grams?|g|kg|ml|liters?|litres?|l|blocks?)\.?(?=\s)/;
  function parseLine(ln, needQty) {
    ln = String(ln).replace(/^[\s•▢☐□*\-–·▪◦]+/, '').trim();
    if (!ln || ln.length > 160) return null;
    const m = ln.match(QTY_RE);
    if ((!m || !m[0].trim()) && needQty) return null;
    let rest = m && m[0].trim() ? ln.slice(m[0].length).trim() : ln;
    const q = m && m[0].trim() ? parseQ(m[1].replace(/\s+/g, ' ').replace(/(\d)\s*([¼½¾⅓⅔⅛])/, '$1$2')) : null;
    {
    let u = '';
      const sized = rest.match(/^\(?(\d+(?:\.\d+)?)[- ]?(oz|ounce)\)?\s+(cans?|jars?|packages?)\b/i);
      const um = rest.match(UNIT_RE);
      if (sized) { u = sized[1] + '-oz ' + unitNorm(sized[3]); rest = rest.slice(sized[0].length).trim(); }
      else if (um) { u = unitNorm(um[1]); rest = rest.slice(um[0].length).trim(); }
      let item = rest.replace(/^of\s+/i, ''), note = '';
      const paren = item.match(/\(([^)]*)\)/);
      if (paren) { note = paren[1].trim(); item = item.replace(paren[0], ' '); }
      const comma = item.indexOf(',');
      if (comma > 0) { note = [item.slice(comma + 1).trim(), note].filter(Boolean).join('; '); item = item.slice(0, comma); }
      item = norm(item).replace(/[.:;]+$/, '');
      if (!item || item.length > 70 || /^(minutes?|hours?|servings?|calories|degrees|°)/.test(item)) return null;
      return { q: q != null && q > 0 ? q : null, u, n: item, m: note.slice(0, 80) };
    }
  }
  function parseLines(text) {
    return String(text).split(/\r?\n/).map(l => parseLine(l, true)).filter(Boolean);
  }

  /* Turn model output or parsed lines into a recipe record with conservative tags (union of detectors). */
  /* What an ingredient is doing decides which swap fits: a flax egg binds meatballs but can't scramble. */
  const ROLE_ITEMS = {
    egg: { bind: 'egg, for binding', bake: 'egg, for baking', scramble: 'egg, scrambled', set: 'egg, beaten', wash: 'egg, for binding', whole: 'eggs' },
    butter: { bake: 'butter, for baking', cook: 'butter', finish: 'butter' },
  };
  const ROLE_LABEL = { bind: 'binds', bake: 'bakes', scramble: 'scrambled', set: 'sets (frittata, quiche)', wash: 'egg wash, breading', whole: 'the egg itself', cook: 'cooking', finish: 'stirred in at the end' };
  function roleFamily(item) {
    const s = norm(item);
    if (/\b(egg ?plants?|egg noodles?|egg rolls?|egg[- ]free|vegan|flax|chia|just egg|liquid egg|egg replacer|egg yolks?|egg whites?|yolks?|whites?)\b/.test(s)) return null;
    if (/\beggs?\b/.test(s)) return 'egg';
    if (/\b(peanut|almond|cashew|nut|seed|sunflower|apple|cocoa|shea|vegan|plant|dairy[- ]free|non[- ]?dairy|soy)\b/.test(s) || /butter ?(milk|beans?|lettuce|nut|scotch|cream|icing)/.test(s)) return null;
    return /\bbutter\b/.test(s) ? 'butter' : null;
  }
  const roleOk = (fam, role) => !!(fam && role && ROLE_ITEMS[fam] && ROLE_ITEMS[fam][role]);
  /* Clues from the whole recipe, for the keyword rules. */
  function recipeSignals(o) {
    const ings = Array.isArray(o && o.ingredients) ? o.ingredients : [];
    const items = ings.map(g => norm((g && (g.item || g.n)) || ''));
    const name = norm(o && o.name), text = norm((Array.isArray(o && o.steps) ? o.steps : []).concat(typeof (o && o.context) === 'string' ? o.context.slice(0, 20000) : '').join(' '));
    const has = re => items.some(x => re.test(x));
    const eggs = ings.filter(g => g && roleFamily(g.item || g.n || '') === 'egg').reduce((n, g) => n + (typeof g.qty === 'number' && g.qty > 0 ? g.qty : 1), 0);
    const shaped = /\b(meatballs?|meatloaf|burgers?|patt(y|ies)|koftas?|rissoles?|fish ?cakes?|crab ?cakes?|salmon ?cakes?|potato ?cakes?|croquettes?|fritters?|stuffing|kebabs?)\b/.test(name);
    return {
      name, text, eggs,
      flour: has(/\b(flour|self[- ]rais(ing|ed)|self[- ]rising)\b/),
      leaven: has(/\b(baking powder|baking soda|bicarbonate|bicarb|yeast|self[- ]rais(ing|ed)|self[- ]rising)\b/),
      sweet: has(/\b(sugar|honey|maple|syrup|chocolate|cocoa)\b/),
      oven: /\b(bake|baked|baking|oven|preheat)\b/.test(text),
      bind: shaped || (has(/\b(ground|minced?) (beef|pork|lamb|turkey|chicken|meat|veal)\b|\bmince\b|sausage ?meat/) && has(/\b(breadcrumbs?|panko|crumbs|oats|cracker)/)),
    };
  }
  const STRUCT_RE = /\b(meringues?|pavlovas?|custards?|souffl[eé]s?|cr[eè]me|brul[eé]e|carbonara|zabaglione|mousse|lemon curd|eggnog|mayonnaise|aioli|hollandaise|benedict|scotch eggs?|egg salad|devill?ed|shakshuka|menemen|ramen|ni[cç]oise|cocotte|flan|tiramisu|pastel de nata|custard tarts?)\b/;
  const SET_RE = /\b(frittatas?|omelett?es?|quiches?|spanish tortilla|tortilla espa[nñ]ola|tortilla de patatas|egg muffins?|egg cups?|egg bites|french toast|strata)\b/;
  /* Keyword rules for an ingredient's job; null means "can't tell", which keeps the plain item and no swap. */
  function ruleRole(family, g, ctx) {
    const note = norm((g && (g.note || g.m)) || ''), all = ctx.name + ' ' + ctx.text;
    if (family === 'egg') {
      if (/\b(hard|soft)[- ]boiled|\bboiled\b|poached|fried|to serve|to top|sunny|devill?ed/.test(note)) return 'whole';
      if (/\bfor (brushing|glazing|the glaze|dredging|coating)|egg wash|to brush|to glaze/.test(note)) return 'wash';
      if (/\bscrambl/.test(all) || /\bfried rice\b/.test(ctx.name)) return 'scramble';
      if (SET_RE.test(all)) return 'set';
      if (STRUCT_RE.test(all) || ctx.eggs > 3) return 'whole';
      if (ctx.bind) return 'bind';
      if (ctx.flour && (ctx.leaven || ctx.oven)) return 'bake';
      if (/\b(dip|dredg|coat)\w*\b[^.]{0,60}\begg/.test(ctx.text)) return 'wash';
      return null;
    }
    if (family === 'butter') {
      if (ctx.flour && (ctx.sweet || ctx.leaven) && ctx.oven) return 'bake';
      if (/\b(pastry|pie crust|shortcrust|biscuits?|scones?|cookies?|cakes?|muffins?|brownies?|crumble|shortbread|tarts?)\b/.test(ctx.name) && ctx.flour) return 'bake';
      return 'cook';
    }
    return null;
  }

  function buildIngredient(dict, g, role) {
    const item = norm(g.item || g.n).slice(0, 80);
    if (!item) return null;
    const q = typeof g.qty === 'number' && isFinite(g.qty) && g.qty > 0 ? g.qty : (typeof g.q === 'number' && g.q > 0 ? g.q : null);
    const u = unitNorm(g.unit != null ? g.unit : g.u);
    const m = String(g.note != null ? g.note : (g.m || '')).trim().slice(0, 80);
    const fam = roleFamily(item), want = roleOk(fam, role) && dict[ROLE_ITEMS[fam][role]] ? ROLE_ITEMS[fam][role] : null;
    const hit = want ? { def: dict[want], exact: true } : lookup(dict, item);
    const rules = scanTags(item + ' ' + m);
    // "vegan butter" must not inherit dairy from a loose match on "butter"
    const negated = /\b(vegan|plant[- ]based|dairy[- ]free|non[- ]?dairy|gluten[- ]free|egg[- ]free|soy[- ]free|nut[- ]free|meatless|imitation|faux|mock)\b/i.test(item);
    if (hit && (hit.exact || !negated)) (hit.def.t || []).forEach(t => rules.add(t));
    const model = new Set((Array.isArray(g.contains) ? g.contains : []).map(norm).filter(t => AKEYS.includes(t)));
    const all = new Set([...rules, ...model]);
    const aisle = AISLES.includes(g.aisle) ? g.aisle : hit ? hit.def.a : 'pantry';
    const d = { n: want || item, a: aisle, t: [...all], r: [...rules].filter(t => AKEYS.includes(t)), k: [...model] };
    if (want) { d.role = role; if (dict[want].pl) d.pl = dict[want].pl; if (dict[want].buy) d.buy = dict[want].buy; }
    if (hit && hit.exact && hit.def.sw) d.sw = hit.def.sw;
    if (hit && hit.exact && hit.def.hid) d.hid = hit.def.hid;
    // carry the pantry item's other names and allergy relations, so "kiwifruit" still matches a kiwi allergy
    const same = hit && hit.exact ? hit.def : aliasOf(dict, item);
    if (same) {
      const aka = [...new Set([same.n, ...(same.aka || [])].map(norm))].filter(a => a !== d.n);
      if (aka.length) d.aka = aka;
      if (same.rel) d.rel = same.rel;
      if (same.not) d.not = same.not;
    }
    const ing = { q, u, n: item, d };
    if (m) ing.m = m;
    if (g.optional === true || g.o) ing.o = 1;
    return ing;
  }
  const clampInt = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : dflt; };
  function buildRecipe(dict, o, kind, src) {
    if (!o || typeof o !== 'object') return null;
    const ctx = recipeSignals(o);
    const ings = (Array.isArray(o.ingredients) ? o.ingredients : []).slice(0, 40).map(g => {
      g = g || {};
      const fam = roleFamily(g.item || g.n || ''), role = fam ? (roleOk(fam, g.role) ? g.role : ruleRole(fam, g, ctx)) : null;
      return buildIngredient(dict, g, role);
    }).filter(Boolean);
    if (!ings.length) return null;
    const protein = PROTEINS.includes(norm(o.protein)) ? norm(o.protein) : 'veggie';
    const r = {
      id: (kind === 'import' ? 'w-' : 'x-') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      x: kind, n: String(o.name || 'Untitled recipe').trim().slice(0, 90), c: String(o.cuisine || '').trim().slice(0, 30) || 'Anything',
      p: protein, t: clampInt(o.minutes, 5, 720, 45), s: clampInt(o.servings, 1, 24, 4),
      f: protein === 'fish' || protein === 'shrimp' ? 3 : 4, z: o.freezes === true ? 1 : 0, h: [0, 1, 2].includes(o.heat) ? o.heat : 1,
      g: MEALS.includes(o.meal) && o.meal !== 'main' ? [o.meal] : o.breakfast === true ? ['breakfast'] : [], i: ings,
      st: (Array.isArray(o.steps) ? o.steps : []).slice(0, 14).map(s => String(s).trim().slice(0, 500)).filter(Boolean),
      tip: String(o.storage || '').trim().slice(0, 300),
    };
    if (typeof src === 'string' && /^https:\/\//i.test(src)) r.src = src.slice(0, 500);
    const cr = String(o.credit || '').trim().slice(0, 60);
    if (cr) r.cr = cr;
    return r;
  }

  /* Re-validate a stored custom recipe (it's shared data, so treat it as untrusted). */
  function sanitizeCustom(v, id) {
    if (!v || typeof v !== 'object' || !Array.isArray(v.i) || typeof v.n !== 'string') return null;
    const i = v.i.slice(0, 40).filter(x => x && typeof x.n === 'string' && x.d && Array.isArray(x.d.t)).map(x => ({
      q: typeof x.q === 'number' && isFinite(x.q) ? x.q : null, u: String(x.u || '').slice(0, 20), n: x.n.slice(0, 80),
      m: x.m ? String(x.m).slice(0, 80) : undefined, o: x.o ? 1 : undefined,
      d: { n: String(x.d.n || x.n).slice(0, 80), a: AISLES.includes(x.d.a) ? x.d.a : 'pantry', t: x.d.t.filter(t => ALL_TAGS.includes(t)),
        r: Array.isArray(x.d.r) ? x.d.r.filter(t => AKEYS.includes(t)) : [], k: Array.isArray(x.d.k) ? x.d.k.filter(t => AKEYS.includes(t)) : [],
        sw: Array.isArray(x.d.sw) ? x.d.sw.filter(s => typeof s === 'string').slice(0, 5) : undefined,
        hid: Array.isArray(x.d.hid) ? x.d.hid.filter(s => typeof s === 'string').map(s => s.slice(0, 30)).slice(0, 8) : undefined,
        aka: Array.isArray(x.d.aka) ? x.d.aka.filter(s => typeof s === 'string').map(s => s.slice(0, 60)).slice(0, 8) : undefined,
        rel: Array.isArray(x.d.rel) ? x.d.rel.filter(s => typeof s === 'string').map(s => s.slice(0, 30)).slice(0, 8) : undefined,
        not: Array.isArray(x.d.not) ? x.d.not.filter(s => typeof s === 'string').map(s => s.slice(0, 30)).slice(0, 8) : undefined,
        role: typeof x.d.role === 'string' && ROLE_LABEL[x.d.role] ? x.d.role : undefined,
        pl: typeof x.d.pl === 'string' ? x.d.pl.slice(0, 80) : undefined,
        buy: typeof x.d.buy === 'string' ? x.d.buy.slice(0, 80) : undefined },
    }));
    if (!i.length) return null;
    const r = {
      id, x: v.x === 'import' ? 'import' : 'invent', n: v.n.slice(0, 90), c: String(v.c || 'Anything').slice(0, 30),
      p: PROTEINS.includes(v.p) ? v.p : 'veggie', t: clampInt(v.t, 5, 720, 45), s: clampInt(v.s, 1, 24, 4), f: v.f === 3 ? 3 : 4,
      z: v.z ? 1 : 0, h: [0, 1, 2].includes(v.h) ? v.h : 1, g: Array.isArray(v.g) ? MEALS.filter(k => k !== 'main' && v.g.includes(k)).slice(0, 1) : [],
      i, st: Array.isArray(v.st) ? v.st.slice(0, 14).map(s => String(s).slice(0, 500)) : [], tip: String(v.tip || '').slice(0, 300),
    };
    if (typeof v.src === 'string' && /^https:\/\//i.test(v.src)) r.src = v.src.slice(0, 500);
    if (typeof v.cr === 'string' && v.cr.trim()) r.cr = v.cr.trim().slice(0, 60);
    return r;
  }

  const api = {
    ALLERGENS, AKEYS, DIETS, GROUPS, TAG_LABEL, ALL_TAGS, PROTEINS, AISLES,
    ROLE_ITEMS, ROLE_LABEL, MEALS, roleFamily, recipeSignals, ruleRole, mealOf, sourceOf,
    norm, fold, singular, allergyKeys, aliasOf, termHits, hidHit, softNotes, hiddenIn, exclusions, conflicts, check, resolve, whyText, inPool, orderSwaps, swapOptions, perText,
    fq, unitFmt, nameFmt, oneOf, amount, plural, grocery, groceryQty, scanTags, lookup, unitNorm, parseQ, parseLines,
    buildIngredient, buildRecipe, sanitizeCustom, parseLine, fromLD, clean, guessProtein,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();


const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
};
const COLS = ['people', 'week', 'marks', 'custom', 'settings'];
const AISLE_L = { produce: 'Produce', meat: 'Meat', seafood: 'Seafood', dairy: 'Dairy and eggs', bakery: 'Bread and tortillas', pantry: 'Pantry', frozen: 'Frozen' };
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

let D = {}, R = [], ALL = [], byId = new Map();
const S = { people: {}, week: {}, marks: {}, custom: {}, settings: {} };
let mode = 'start', ready = false, readOnly = false, db = null, sampleFn = null, busy = null;
const F = Object.assign({ meal: 'main', src: 'all', time: 0, protein: '', cuisine: '', freeze: false, cold: false, fav: false }, ls.get('mp.f') || {});
const got = ls.get('mp.got') || {};
let bag = [], bi = -1, cur = null, temp = null, showRec = false, lastSig = '', draft = null, draftHow = '';
let foldPref = ls.get('mp.pc'), foldDefault = null;
const queue = new Map();

(() => { const m = ls.get('mp.mirror') || ls.get('mp.state'); if (m) for (const k of COLS) if (m[k] && typeof m[k] === 'object') S[k] = m[k]; })();

const strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 40) : [];
function people() {
  return Object.entries(S.people).filter(([, p]) => p && typeof p === 'object')
    .map(([id, p]) => {
      const allergyFoods = [...new Set(strs(p.allergyFoods).map(MP.norm).filter(Boolean))], dislikes = strs(p.dislikes).filter(t => !allergyFoods.includes(t));
      return { id, name: String(p.name || '').slice(0, 40), on: p.on !== false, allergens: strs(p.allergens), allergyFoods, diets: strs(p.diets), dislikes, soft: strs(p.soft).filter(t => dislikes.includes(t)), order: +p.order || 0 };
    })
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
const EX = () => MP.exclusions(people());
function prefs() {
  const o = {}, sw = S.settings && S.settings.swaps;
  if (sw && typeof sw === 'object') for (const [k, v] of Object.entries(sw)) if (typeof v === 'string') o[k] = v;
  return o;
}
function marks() { const o = {}; for (const [id, v] of Object.entries(S.marks)) if (v && (v.v === 1 || v.v === -1)) o[id] = v.v; return o; }
function rebuild() {
  // an older version saved stripped copies of TheMealDB dishes under their own ids; the built-in dish wins
  const builtIn = new Set(R.map(r => r.id));
  const custom = Object.entries(S.custom).filter(([id]) => !builtIn.has(id)).map(([id, v]) => MP.sanitizeCustom(v, id)).filter(Boolean);
  ALL = R.concat(custom);
  byId = new Map(ALL.map(r => [r.id, r]));
}
const pool = () => { const ex = EX(), mk = marks(); return ALL.filter(r => MP.inPool(r, F, mk) && MP.check(r, ex, D, prefs()).ok); };
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sig = () => JSON.stringify([F, people().filter(p => p.on).map(p => [p.allergens, p.allergyFoods, p.diets, p.dislikes, p.soft]), marks(), ALL.map(r => r.id).join()]);
function refreshPool() {
  const s = sig();
  if (s === lastSig) return;
  lastSig = s;
  const ids = shuffle(pool().map(r => r.id));
  if (cur && ids.includes(cur.id)) { ids.splice(ids.indexOf(cur.id), 1); ids.unshift(cur.id); bag = ids; bi = 0; cur = byId.get(cur.id); }
  else { bag = ids; bi = -1; step(); }
}
function step() {
  if (!bag.length) { cur = null; return; }
  bi++;
  if (bi >= bag.length) { const last = cur && cur.id; shuffle(bag); if (bag.length > 1 && bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]]; bi = 0; }
  cur = byId.get(bag[bi]) || null;
}

/* ---------- storage: shared db when the page runs in Claude, this device otherwise ---------- */
function say(m) { $('#note').textContent = m || ''; }
function impSay(m) { $('#impNote').textContent = m || ''; }
function persistLocal() { ls.set(mode === 'db' ? 'mp.mirror' : 'mp.state', S); }
async function put(col, id, val) {
  if (!ready) { say('Still connecting to your shared list. Try again in a moment.'); return false; }
  if (readOnly) { say('This list is view-only for you. Ask the owner to make you an editor.'); return false; }
  const next = Object.assign({}, S[col]);
  if (val == null) delete next[id]; else next[id] = val;
  S[col] = next;
  persistLocal();
  renderAll();
  if (mode !== 'db') return true;
  const key = col + '/' + id;
  const p = (queue.get(key) || Promise.resolve()).then(async () => {
    try { const ref = db.doc(key); if (val == null) await ref.delete(); else await ref.set(val); }
    catch (e) {
      const c = e && e.code;
      if (c === 'invalid_argument') { readOnly = true; say('This list is view-only for you. Ask the owner to make you an editor.'); renderAll(); }
      else if (c === 'quota_exceeded') say('The shared list is full. Delete a few saved recipes and try again.');
      else say('That change didn’t save. Check your connection and try again.');
    }
  });
  queue.set(key, p);
  return true;
}
function goDevice(msg) {
  mode = 'device'; ready = true;
  const m = ls.get('mp.state') || ls.get('mp.mirror');
  for (const k of COLS) S[k] = m && m[k] && typeof m[k] === 'object' ? m[k] : {};
  if (!Object.keys(S.people).length) {
    const blank = { on: true, allergens: [], allergyFoods: [], diets: [], dislikes: [], soft: [] };
    S.people = { me: Object.assign({ name: 'Me', order: 0 }, blank), partner: Object.assign({ name: 'Partner', order: 1 }, blank) };
  }
  say(msg || '');
  renderAll();
}
async function initStore() {
  if (window.claude && typeof window.claude.use === 'function') { try { db = await window.claude.use('db'); } catch (e) { db = null; } }
  if (!db) return goDevice();
  mode = 'db';
  const fresh = new Set();
  let dead = false;
  const timer = setTimeout(() => { if (!ready) say('Can’t reach your shared list yet. Showing the last copy saved on this device.'); }, 10000);
  for (const c of COLS) {
    db.collection(c).onSnapshot(snap => {
      if (dead) return;
      const o = {};
      for (const d of snap.docs) { const v = d.data(); if (v) o[d.id] = v; }
      S[c] = o;
      if (!snap.metadata.fromCache) fresh.add(c);
      if (!ready && COLS.every(x => fresh.has(x))) { ready = true; clearTimeout(timer); say(''); }
      persistLocal();
      renderAll();
    }, () => {
      if (dead) return;
      dead = true; clearTimeout(timer);
      if (!ready) goDevice('Your shared list isn’t available here, so changes save on this device only.');
      else say('Lost the connection to your shared list. Reload to reconnect.');
    });
  }
}
async function initSample() {
  if (!(window.claude && typeof window.claude.use === 'function')) return renderModelBits();
  try { sampleFn = await window.claude.use('sample'); } catch (e) { sampleFn = null; }
  renderModelBits();
}
function renderModelBits() {
  $('#invent').hidden = !sampleFn || !!busy;
  $('#impRules').hidden = !sampleFn;
  $('#impGo').textContent = sampleFn ? 'Read it' : 'Read it (rules only)';
}

/* ---------- rendering ---------- */
const metaLine = r => [r.c, (r.te ? 'about ' : '') + r.t + ' min', (r.se ? 'serves about ' : 'serves ') + r.s, 'fridge ' + r.f + ' days', r.z ? 'freezes' : 'fridge only', ['', 'a little heat', 'spicy'][r.h]].filter(Boolean).join(' · ');
const nameOf = x => (x.ing.d ? x.ing.d.n : x.ing.n);
function adjText(ck) { return ck.swap.map(s => { const base = (s.ing.d ? s.ing.d.n : s.ing.n).split(',')[0], to = s.to.n; return to.startsWith(base + ', ') ? base + ' (' + to.slice(base.length + 2) + ')' : to + ' for ' + base; }).concat(ck.skip.map(s => 'no ' + s.ing.n)).join(', '); }
function blockText(ck) { return ck.block.map(b => b.spicy ? MP.whyText(b) : b.unknown ? b.ing.n + ' (unknown)' : b.ing.n + ': ' + b.why.map(MP.whyText).join('; ')).join(' · '); }
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'the original'; } };
const safeUrl = u => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : '');
const credLabel = r => r.cr || (r.x === 'mealdb' ? 'TheMealDB' : r.x === 'import' ? (r.src ? host(r.src) : 'added by you') : 'Claude');
const credSup = (r, link) => `<sup class="cr">${link && safeUrl(r.src) ? `<a href="${esc(safeUrl(r.src))}" rel="noopener">${esc(credLabel(r))}</a>` : esc(credLabel(r))}</sup>`;
const listNames = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

function renderEaters() {
  const ps = people();
  $('#eaters').innerHTML = ps.length > 0 ? '<span>Eating:</span>' + ps.map(p => `<button class="chip" type="button" data-act="on" data-pid="${esc(p.id)}" aria-pressed="${p.on}">${esc(p.name || 'Someone')}</button>`).join('') : '';
}
function renderPick() {
  const r = temp || cur, ex = EX();
  for (const s of ['#make', '#show', '#fav', '#ban']) $(s).hidden = !r;
  $('#next').disabled = !temp && bag.length < 2 && !!cur;
  if (!r) {
    $('#lead').textContent = 'Well.';
    $('#dish').textContent = 'Nothing fits.';
    $('#meta').textContent = 'Every dish hits someone’s allergy, diet or dislike, or one of the filters. Loosen a filter' + (sampleFn ? ', or ask Claude to invent one.' : '.');
    $('#adj').textContent = ''; $('#src').hidden = true;
  } else {
    const ck = MP.check(r, ex, D, prefs());
    $('#lead').textContent = temp && temp.x === 'invent' && !S.custom[temp.id] ? 'Claude suggests' : 'How about';
    $('#dish').innerHTML = esc(r.n) + credSup(r, true);
    $('#meta').textContent = metaLine(r);
    $('#src').hidden = !safeUrl(r.src);
    if (safeUrl(r.src)) $('#src').innerHTML = r.x === 'mealdb'
      ? `From <a href="${esc(safeUrl(r.src))}" rel="noopener">TheMealDB</a>${safeUrl(r.os) ? ` · original recipe: <a href="${esc(safeUrl(r.os))}" rel="noopener">${esc(host(r.os))}</a>` : ''}. Times and servings are estimates.`
      : `From <a href="${esc(safeUrl(r.src))}" rel="noopener">${esc(credLabel(r) === host(r.src) ? host(r.src) : credLabel(r) + ' (' + host(r.src) + ')')}</a>`;
    const adj = $('#adj');
    adj.className = ck.ok ? '' : 'warn';
    adj.textContent = !ck.ok ? 'Doesn’t fit the table: ' + blockText(ck) : (ck.swap.length || ck.skip.length ? 'Adjusted for the table: ' + adjText(ck) + '.' : '');
    const inW = !!S.week[r.id], loved = marks()[r.id] === 1;
    $('#make').setAttribute('aria-pressed', String(inW));
    $('#make').textContent = inW ? 'On this week’s list' : 'We’ll make it';
    $('#fav').setAttribute('aria-pressed', String(loved));
    $('#fav').querySelector('span').textContent = loved ? 'Loved' : 'Love it';
    $('#ban').hidden = !!(temp && MP.sourceOf(temp) === 'mine' && !S.custom[temp.id]);
  }
  const names = people().filter(p => p.on).map(p => p.name || 'someone');
  const n = bag.length;
  $('#pool').textContent = ALL.length ? `${n} of ${ALL.length} dishes fit ${names.length ? listNames(names) : 'the filters'}.` : '';
  $('#invent').hidden = !sampleFn || !!busy;
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
function ingLine(x, blocked, ex) {
  const q = x.ing.q, u = x.ing.u, amt = MP.amount(q, u);
  const note = x.ing.m ? ', ' + esc(x.ing.m) : '';
  const base = nameOf(x).split(',')[0];
  if (x.skip) return `<li><s class="muted">${esc(amt)} ${esc(base)}</s><span class="why">Skip it: ${esc(x.skip.why.map(MP.whyText).join('; '))}</span></li>`;
  if (x.swap) {
    const to = x.swap.to, perEgg = !u && to.per && q != null;
    const opts = x.def ? MP.swapOptions(x.def, ex, D) : [];
    const pick = opts.length > 1 ? `<span class="opts">${opts.map(o => `<button class="chip sm" type="button" data-act="swappref" data-base="${esc(x.def.n)}" data-to="${esc(o.n)}" aria-pressed="${o.n === to.n}">${esc(o.n)}</button>`).join('')}</span>` : '';
    return `<li><b>${esc(perEgg ? '' : amt)}</b> ${esc(perEgg ? to.n + ' ' + MP.perText(to, q) : MP.nameFmt(to, q, u))}${note}${x.ing.o ? ' <span class="muted">(optional)</span>' : ''}<span class="why">Replaces ${esc(base)}: ${esc(x.swap.why.map(MP.whyText).join('; '))}.${to.note ? ' ' + esc(cap(to.note)) + '.' : ''}</span>${pick}</li>`;
  }
  const def = x.def || { n: x.ing.n };
  const b = blocked.get(x.ing);
  const sn = b || !ex ? [] : MP.softNotes(def, ex);
  const hidNote = sn.length ? `<span class="why">Mixed-in ${esc(listNames([...new Set(sn.map(c => c.tag ? MP.TAG_LABEL[c.tag] : c.term))]))}: OK for ${esc(listNames([...new Set(sn.flatMap(c => c.by.map(y => y.who)))]))}.</span>` : '';
  return `<li${b ? ' class="bad"' : ''}><b>${esc(amt)}</b> ${esc(MP.nameFmt(def, q, u))}${note}${x.ing.o ? ' <span class="muted">(optional)</span>' : ''}${b ? `<span class="why">${esc(b.why.map(MP.whyText).join('; '))}</span>` : hidNote}</li>`;
}
function renderRec() {
  const r = temp || cur, box = $('#rec');
  $('#show').setAttribute('aria-expanded', String(!!(showRec && r)));
  $('#show').textContent = showRec && r ? 'Hide recipe' : 'Recipe';
  if (!showRec || !r) { box.hidden = true; return; }
  box.hidden = false;
  const ex = EX(), ck = MP.check(r, ex, D, prefs());
  const blocked = new Map(ck.block.filter(b => b.ing && b.why).map(b => [b.ing, b]));
  $('#rserv').textContent = `Serves ${r.se ? 'about ' : ''}${r.s}. Scale it on the week list.` + (ck.swap.some(sw => sw.ing && MP.swapOptions(sw.ing.d || D[sw.ing.n], ex, D).length > 1) ? ' Tap a substitute to make it your household default.' : '');
  $('#rings').innerHTML = MP.resolve(r, ex, D, ck).map(x => ingLine(x, blocked, ex)).join('');
  $('#rsteps').innerHTML = r.st.length ? r.st.map(s => `<li>${esc(s)}</li>`).join('') : `<li>The method is on ${safeUrl(r.src) ? `<a href="${esc(safeUrl(r.src))}" rel="noopener">the original page</a>` : 'the original page'}.</li>`;
  $('#rtip').textContent = r.tip || '';
  $('#rstore').textContent = `Fridge: eat within ${r.f} days of cooking. ${r.z ? 'Freezer: freezes well, best within 2–3 months.' : 'Freezer: doesn’t freeze well.'}`;
}

function personShell() {
  return `<div class="phead"><input class="pname" aria-label="Name" maxlength="40" autocomplete="off"><button class="chip" type="button" data-act="on" aria-pressed="true">Eating this week</button><button class="link" type="button" data-act="delp">Remove</button></div>
<p class="lab">Allergies</p><div class="chips">${MP.ALLERGENS.map(a => `<button class="chip al" type="button" data-al="${a.k}" aria-pressed="false">${esc(a.l)}</button>`).join('')}<span class="xal"></span></div>
<p class="lab">Diet</p><div class="chips">${MP.DIETS.map(d => `<button class="chip" type="button" data-di="${d.k}" aria-pressed="false">${esc(d.l)}</button>`).join('')}</div>
<p class="lab">Won't eat</p><div class="chips dl"></div>
<p class="sub muted dlsub" hidden>Tap one to mark it OK mixed in: fine in a sauce, broth, paste or batter (fish sauce, chicken broth, kimchi, eggs in a cake), still out where you'd bite into it. Allergies and diets never bend.</p>
<form class="adddl"><input list="ingList" placeholder="avocado, cilantro, olives…" aria-label="A food this person won't eat or is allergic to" maxlength="60" autocomplete="off"><span class="dlbtns"><button class="btn" type="submit" value="dl">Won't eat</button><button class="btn" type="submit" value="al">Allergy</button></span></form>
<p class="hint muted"></p>`;
}
function renderPeople() {
  const box = $('#people'), ps = people(), seen = new Set(), lock = !ready || readOnly;
  for (const p of ps) {
    seen.add(p.id);
    let el = [...box.children].find(c => c.dataset.pid === p.id);
    if (!el) { el = document.createElement('article'); el.className = 'person'; el.dataset.pid = p.id; el.innerHTML = personShell(); box.append(el); }
    const nm = $('.pname', el);
    if (document.activeElement !== nm) nm.value = p.name;
    nm.disabled = lock;
    $('[data-act=on]', el).setAttribute('aria-pressed', String(p.on));
    $('[data-act=on]', el).textContent = p.on ? 'Eating this week' : 'Not eating this week';
    el.querySelectorAll('[data-al]').forEach(b => { b.setAttribute('aria-pressed', String(p.allergens.includes(b.dataset.al))); b.disabled = lock; });
    $('.xal', el).innerHTML = p.allergyFoods.map((t, i) => `<button class="chip xa" type="button" data-act="unalf" data-i="${i}" aria-label="Remove the ${esc(t)} allergy"${lock ? ' disabled' : ''}>${esc(t)} <span aria-hidden="true">×</span></button>`).join('');
    el.querySelectorAll('[data-di]').forEach(b => { b.setAttribute('aria-pressed', String(p.diets.includes(b.dataset.di))); b.disabled = lock; });
    $('.dl', el).innerHTML = p.dislikes.length ? p.dislikes.map((d, i) => {
      const x = `<button class="chip${spicyDl(d) ? '' : ' dx'}" type="button" data-act="undl" data-i="${i}" aria-label="Remove ${esc(d)}"${lock ? ' disabled' : ''}>${spicyDl(d) ? esc(d) + ' ' : ''}<span aria-hidden="true">×</span></button>`;
      if (spicyDl(d)) return x;
      const s = p.soft.includes(d);
      return `<span class="dk"><button class="chip" type="button" data-act="dlsoft" data-i="${i}" aria-pressed="${s}" aria-label="${esc(d)}, OK when mixed into a sauce, broth or batter"${lock ? ' disabled' : ''}>${esc(d)}${s ? ' <small>· OK mixed in</small>' : ''}</button>${x}</span>`;
    }).join('') : '<span class="muted small">Nothing yet</span>';
    $('.dlsub', el).hidden = !p.dislikes.some(d => !spicyDl(d));
  }
  for (const el of [...box.children]) if (!seen.has(el.dataset.pid)) el.remove();
  const order = ps.map(p => p.id).join();
  if ([...box.children].map(c => c.dataset.pid).join() !== order && !box.contains(document.activeElement)) ps.forEach(p => box.append([...box.children].find(c => c.dataset.pid === p.id)));
  $('#addp').disabled = lock;
  $('#people').toggleAttribute('data-empty', !ps.length);
  renderFold(ps);
}
const spicyDl = d => !!(MP.GROUPS[d] && MP.GROUPS[d].spicy);
function personSummary(p) {
  const parts = [];
  const al = p.allergens.map(k => MP.TAG_LABEL[k]).concat(p.allergyFoods);
  if (al.length) parts.push('allergic to ' + listNames(al));
  if (p.diets.length) parts.push(p.diets.map(k => ((MP.DIETS.find(d => d.k === k) || {}).l || k).toLowerCase()).join(', '));
  if (p.dislikes.length) parts.push('won’t eat ' + listNames(p.dislikes.map(d => p.soft.includes(d) ? d + ' (OK mixed in)' : d)));
  return parts.length ? parts.join(' · ') : 'eats everything';
}
function renderFold(ps) {
  // Default: collapsed once someone has settings, decided once per visit so it never flips mid-edit.
  if (foldDefault == null && ready) foldDefault = ps.some(p => p.allergens.length || p.allergyFoods.length || p.diets.length || p.dislikes.length);
  const folded = foldPref != null ? !!foldPref : !!foldDefault;
  $('#pBody').hidden = folded;
  $('#pSum').hidden = !folded;
  const t = $('#pToggle');
  t.setAttribute('aria-expanded', String(!folded));
  t.textContent = folded ? 'Edit' : 'Collapse';
  if (folded) $('#pSum').innerHTML = ps.length ? ps.map(p => `<li class="${p.on ? '' : 'off'}"><b>${esc(p.name || 'Someone')}</b><span>${esc(personSummary(p))}${p.on ? '' : ' · not eating this week'}</span></li>`).join('') : '<li><span>No one yet. Tap Edit to add people.</span></li>';
}
function renderStore() {
  $('#store').textContent = mode === 'db' ? (ready ? 'Shared: everyone you share this page with sees the same table, week list and saved recipes.' : 'Connecting to your shared list…') + (readOnly ? ' You have view-only access.' : '') : mode === 'device' ? 'Saved on this device only.' : '';
}

function weekList() {
  return Object.entries(S.week).map(([id, w]) => ({ id, m: w && [1, 1.5, 2].includes(w.m) ? w.m : 1, at: (w && +w.at) || 0, r: byId.get(id) }))
    .filter(x => x.r).sort((a, b) => a.at - b.at);
}
function dayName(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
function renderWeek() {
  const wk = $('#wk');
  if (wk.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
  const wl = weekList(), ex = EX();
  const servings = wl.reduce((n, x) => n + x.r.s * x.m, 0);
  $('#wsum').textContent = wl.length ? `${wl.length} ${wl.length === 1 ? 'dish' : 'dishes'} · ${servings} servings` : '';
  wk.innerHTML = wl.length ? wl.map(x => {
    const ck = MP.check(x.r, ex, D, prefs());
    return `<li><div><button class="nm" type="button" data-act="pick" data-id="${esc(x.id)}">${esc(x.r.n)}${credSup(x.r, false)}</button><small>${esc([x.r.c, x.r.t + ' min', 'fridge ' + x.r.f + ' days', x.r.z ? 'freezes' : 'fridge only'].join(' · '))}</small>${ck.ok ? '' : `<p class="warn">Doesn’t fit the table anymore: ${esc(blockText(ck))}</p>`}</div>
<select data-act="mult" data-id="${esc(x.id)}" aria-label="Batch size for ${esc(x.r.n)}">${[1, 1.5, 2].map(v => `<option value="${v}"${v === x.m ? ' selected' : ''}>×${v} (${x.r.s * v} servings)</option>`).join('')}</select>
<button class="link" type="button" data-act="unweek" data-id="${esc(x.id)}">Remove</button></li>`;
  }).join('') : '<li class="empty">Nothing yet. Hit “We’ll make it” on a dish you like, or add one from the full list below.</li>';
  const plan = $('#plan');
  if (!wl.length) { plan.innerHTML = ''; } else {
    const sea = wl.filter(x => x.r.f === 3).map(x => x.r.n), frz = wl.filter(x => x.r.z).map(x => x.r.n), nof = wl.filter(x => !x.r.z).map(x => x.r.n);
    plan.innerHTML = `<div class="plan"><p><b>If you cook today:</b> eat fridge portions by ${esc(dayName(4))}${sea.length ? ` (${esc(listNames(sea))}: by ${esc(dayName(3))})` : ''}. Freeze whatever you won’t get to by then on cook day.</p>${frz.length ? `<p>Freeze-friendly: ${esc(listNames(frz))}.</p>` : ''}${nof.length ? `<p>Eat these first, they don’t freeze well: ${esc(listNames(nof))}.</p>` : ''}</div>`;
  }
  renderGroc(wl, ex);
}
function renderGroc(wl, ex) {
  const items = MP.grocery(wl.map(x => ({ r: x.r, m: x.m })), ex, D, prefs());
  const by = {};
  for (const e of items) (by[e.aisle] = by[e.aisle] || []).push(e);
  const parts = Object.keys(AISLE_L).filter(a => by[a]).map(a => `<div class="aisle"><h4>${AISLE_L[a]}</h4>${by[a].map(e => `<label class="gi${got[e.name] ? ' done' : ''}"><input type="checkbox" data-g="${esc(e.name)}"${got[e.name] ? ' checked' : ''}><span>${esc(e.name)} <em>${esc(MP.groceryQty(e))}${e.opt ? ' · optional' : ''}</em>${e.def.note ? `<small>${esc(e.def.note)}</small>` : ''}</span></label>`).join('')}</div>`);
  for (const [a, l] of [['spices', 'Spices to check'], ['staples', 'Staples']]) if (by[a]) parts.push(`<div class="aisle"><h4>${l}</h4><p>${esc(by[a].map(e => e.name).join(', '))}</p></div>`);
  $('#groc').innerHTML = parts.join('') || '<p class="muted">Add dishes to the week and the shopping list builds itself, with swaps applied and amounts combined.</p>';
  $('#copy').disabled = !items.length;
}
function groceryText() {
  const wl = weekList(), ex = EX(), items = MP.grocery(wl.map(x => ({ r: x.r, m: x.m })), ex, D, prefs());
  const lines = ['This week: ' + wl.map(x => x.r.n + (x.m !== 1 ? ` (×${x.m})` : '')).join('; '), ''];
  for (const a of Object.keys(AISLE_L)) {
    const list = items.filter(e => e.aisle === a);
    if (!list.length) continue;
    lines.push(AISLE_L[a].toUpperCase());
    for (const e of list) lines.push(`- ${e.name}${MP.groceryQty(e) ? ' — ' + MP.groceryQty(e) : ''}${e.opt ? ' (optional)' : ''}`);
    lines.push('');
  }
  for (const [a, l] of [['spices', 'Spices to check'], ['staples', 'Staples']]) { const list = items.filter(e => e.aisle === a); if (list.length) lines.push(l.toUpperCase() + ': ' + list.map(e => e.name).join(', ')); }
  return lines.join('\n').trim();
}

function renderList() {
  const q = MP.fold($('#q').value), only = $('#onlyFit').getAttribute('aria-pressed') === 'true', ex = EX(), mk = marks();
  const rows = [];
  for (const r of ALL.slice().sort((a, b) => a.n.localeCompare(b.n))) {
    if (q && !MP.fold([r.n, r.c, r.p, r.cr || '', ...r.i.map(x => x.n)].join(' ')).includes(q)) continue;
    const ck = MP.check(r, ex, D, prefs()), banned = mk[r.id] === -1;
    if (only && (!ck.ok || banned)) continue;
    const st = banned ? '<span class="st">Banished</span>' : !ck.ok ? `<span class="st no">${esc(blockText(ck))}</span>` : ck.swap.length ? '<span class="st">Fits, with swaps</span>' : '<span class="st ok">Fits</span>';
    const inW = !!S.week[r.id];
    rows.push(`<li><div><button class="nm" type="button" data-act="pick" data-id="${esc(r.id)}">${esc(r.n)}${credSup(r, false)}</button><small>${esc([r.c, (r.te ? '~' : '') + r.t + ' min', r.p, MP.mealOf(r) === 'main' ? '' : MP.mealOf(r) === 'snack' ? 'snack or side' : MP.mealOf(r)].filter(Boolean).join(' · '))}</small>${st}</div>
<div class="ra"><button class="chip" type="button" data-act="wk" data-id="${esc(r.id)}" aria-pressed="${inW}">${inW ? 'On the list' : 'Add to week'}</button>${banned ? `<button class="link" type="button" data-act="unban" data-id="${esc(r.id)}">Bring back</button>` : ''}${MP.sourceOf(r) === 'mine' ? `<button class="link" type="button" data-act="delc" data-id="${esc(r.id)}">Delete</button>` : ''}</div></li>`);
  }
  $('#list').innerHTML = rows.join('') || '<li class="empty">No dishes match.</li>';
  $('#acount').textContent = `${rows.length} of ${ALL.length} dishes`;
}

function renderAll() {
  if (!R.length) return;
  for (const [id, k] of [['fFreeze', 'freeze'], ['fCold', 'cold'], ['fFav', 'fav']]) $('#' + id).setAttribute('aria-pressed', String(!!F[k]));
  rebuild();
  refreshPool();
  renderEaters(); renderPick(); renderRec(); renderPeople(); renderStore(); renderWeek(); renderList(); updateDraftFit();
}

/* ---------- people ---------- */
const personById = id => people().find(p => p.id === id);
function savePerson(p, patch) {
  const n = Object.assign({ name: p.name, on: p.on, allergens: p.allergens, allergyFoods: p.allergyFoods, diets: p.diets, dislikes: p.dislikes, soft: p.soft, order: p.order }, patch);
  return put('people', p.id, n);
}
/* What tapping Allergy did: standard words turn on their chip; anything else becomes a hard stop matched by name. */
function allergyHint(name, words, foods) {
  const out = words.map(w => `“${w}” turned on ${listNames(MP.allergyKeys(w).map(k => MP.ALLERGENS.find(a => a.k === k).l))}.`);
  for (const f of foods) {
    const g = MP.GROUPS[f];
    if (g) { out.push(g.spicy ? `Spicy dishes are out for ${name}.` : `${cap(f)} are out for ${name}: every ingredient tagged ${MP.TAG_LABEL[g.t]}, sauces included.`); continue; }
    const hits = Object.values(D).filter(d => !/[,+]/.test(d.n) && (MP.termHits(d, f, true) || MP.hidHit(d, f))).map(d => d.n);
    out.push(hits.length ? `${cap(f)} is out for ${name} wherever it shows up, hidden or not. Matches ${hits.slice(0, 6).join(', ')}${hits.length > 6 ? ` and ${hits.length - 6} more` : ''}.`
      : `${cap(f)} is out for ${name}. Nothing in the recipe set has it yet; recipes you import get checked for it.`);
  }
  if (foods.some(f => !MP.GROUPS[f])) out.push('Packaged foods aren’t tagged for it, so read labels.');
  return out.join(' ');
}
function dislikeHint(v) {
  return v.split(',').map(t => MP.norm(t)).filter(Boolean).map(term => {
    const g = MP.GROUPS[term];
    if (g) return g.spicy ? `“${term}” hides spicy dishes and drops optional chiles.` : `“${term}” covers every ingredient tagged ${MP.TAG_LABEL[g.t]}.`;
    const hits = Object.values(D).filter(d => !/[,+]/.test(d.n) && MP.termHits(d, term)).map(d => d.n);
    return hits.length ? `“${term}” matches ${hits.slice(0, 6).join(', ')}${hits.length > 6 ? ` and ${hits.length - 6} more` : ''}.` : `Nothing in the recipe set matches “${term}” yet; it still applies to recipes you import.`;
  }).join(' ');
}

/* ---------- Claude: invent a dish, read an import ---------- */
function setBusy(on) {
  busy = on ? new AbortController() : null;
  $('#stop').hidden = !on;
  $('#impGo').disabled = !!on; $('#impRules').disabled = !!on;
  renderModelBits();
  return busy;
}
function sampleErr(e, out) {
  const c = e && e.code;
  if (c === 'cancelled') return out('');
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c)) { sampleFn = null; renderModelBits(); return out('Claude isn’t available in this view, so the model features are off. Rules-only reading still works.'); }
  if (c === 'rate_limited') return out(e.reason === 'usage_limit' ? 'You’ve hit your Claude usage limit for now. Try later, or read it with rules only.' : 'Too many requests at once. Give it a moment and try again.');
  if (c === 'session_expired') return out('Sign in to Claude again to use this.');
  if (c === 'prompt_too_large') return out('That paste is too long. Copy just the recipe part of the page.');
  if (c === 'invalid_json') return out('The answer didn’t come back in a usable shape. Try again.');
  if (c === 'refused') return out('Claude declined that one. Try different text.');
  out('Couldn’t reach Claude just now. Try again.');
}
const ALLERGY_RULES = 'Include hidden sources: soy sauce = soy and gluten; Worcestershire = fish; fish sauce = fish; oyster sauce = shellfish; most Thai curry pastes and kimchi = shellfish or fish; pesto = treenut and dairy; hoisin = soy, gluten and sesame; mayonnaise = egg; butter, ghee and most margarine = dairy; flour, pasta, breadcrumbs and beer = gluten; tahini = sesame. When unsure, include the allergen.';
function inventPrompt() {
  const ex = EX();
  const softOnly = t => ex.tags.get(t).every(b => b.soft);
  const al = [...ex.tags.keys()].filter(t => MP.AKEYS.includes(t) && !softOnly(t)).map(t => MP.TAG_LABEL[t]).concat(ex.terms.filter(t => t.kind === 'allergy').map(t => t.term));
  const other = [...ex.tags.keys()].filter(t => !MP.AKEYS.includes(t) && !softOnly(t)).map(t => MP.TAG_LABEL[t]);
  const hidOk = [...ex.tags.keys()].filter(softOnly).map(t => MP.TAG_LABEL[t]).concat(ex.terms.filter(t => t.soft).map(t => t.term));
  const have = shuffle(ALL.map(r => r.n)).slice(0, 40);
  return [
    'Invent one recipe for people who meal prep: it must keep 4 days in the fridge and reheat well, or be good cold. It serves 4.',
    al.length ? `Hard rule: it contains no ${al.join(', ')}, in any form, including oils, flours and sauces made from them. ${ALLERGY_RULES}` : '',
    other.length ? `It also contains no ${other.join(', ')}.` : '',
    ex.terms.some(t => !t.soft && t.kind !== 'allergy') ? `Don't use: ${ex.terms.filter(t => !t.soft && t.kind !== 'allergy').map(t => t.term).join(', ')}.` : '',
    hidOk.length ? `No ${hidOk.join(', ')} that you'd see or bite into; a little hidden in a sauce, broth or paste (fish sauce, Worcestershire, chicken broth) is fine.` : '',
    ex.spicy.length ? 'Not spicy.' : '',
    F.time ? `Total time ${F.time} minutes or less.` : '',
    F.protein ? `Main protein: ${F.protein}.` : '',
    F.cuisine ? `Cuisine: ${F.cuisine}.` : '',
    F.meal === 'breakfast' ? 'It is a breakfast; set meal to breakfast.' : F.meal === 'snack' ? 'It is a snack or side that keeps well; set meal to snack.' : F.meal === 'dessert' ? 'It is a dessert that keeps 4 days in the fridge; set meal to dessert.' : 'It is a lunch or dinner; set meal to main.',
    F.freeze ? 'It must freeze well.' : '', F.cold ? 'It must be good eaten cold.' : '',
    'Make it clearly different from these, which we already have: ' + have.join('; ') + '.',
    'Reply with only JSON in this shape:',
    '{"name":"","cuisine":"","protein":"chicken|turkey|beef|pork|lamb|fish|shrimp|tofu|beans|eggs|veggie","meal":"main|breakfast|snack|dessert","minutes":45,"servings":4,"freezes":true,"heat":0,"ingredients":[{"qty":1.5,"unit":"lb","item":"chicken thighs","note":"boneless","optional":false,"aisle":"produce|meat|seafood|dairy|bakery|pantry|frozen|spices|staples","contains":["dairy","egg","fish","shellfish","treenut","peanut","gluten","soy","sesame","coconut"],"role":""}],"steps":[""],"storage":""}',
    ROLE_RULES,
    'US units. qty is a number or null. "contains" lists only the allergens that ingredient has (an empty array if none). heat: 0 none, 1 mild, 2 spicy. 4 to 7 steps, each one or two sentences with temperatures and times; cook meat and fish to USDA safe temperatures. storage: one sentence on storing and reheating.',
  ].filter(Boolean).join('\n');
}
async function invent() {
  if (!sampleFn || busy) return;
  const ctl = setBusy(true);
  say('Asking Claude for something everyone can eat…');
  try {
    const out = await sampleFn.json(inventPrompt(), { cache: false, signal: ctl.signal });
    const r = MP.buildRecipe(D, out, 'invent');
    if (!r) return say('That didn’t come back as a recipe. Try again.');
    const ck = MP.check(r, EX(), D, prefs());
    if (!ck.ok) return say(`Claude suggested ${r.n}, but it uses ${ck.block.map(b => b.ing ? b.ing.n : 'too much heat').join(', ')}, so it’s not shown. Try again?`);
    temp = r; showRec = true; say('');
    renderPick(); renderRec();
  } catch (e) { sampleErr(e, say); }
  finally { setBusy(false); renderPick(); }
}
const ROLE_RULES = 'role, for eggs only: bind (meatballs, patties, fillings), bake (cakes, muffins, quick breads, pancakes), scramble, set (frittata, omelet, quiche, egg cups), wash (egg wash or breading), whole (boiled, fried, poached, or eggs that are the dish itself); for butter only: bake (cakes, cookies, pastry), cook (sauteing, sauces, mash) or finish (stirred in at the end); otherwise an empty string.';
function importPrompt(url, text) {
  return [
    'Extract the recipe from this web page text for an allergy-aware meal-prep planner. The text may include navigation, ads, comments and a long story before the recipe; find the actual recipe.',
    'Reply with only JSON in this shape:',
    '{"found":true,"name":"","credit":"","cuisine":"","protein":"chicken|turkey|beef|pork|lamb|fish|shrimp|tofu|beans|eggs|veggie","meal":"main|breakfast|snack|dessert","minutes":45,"servings":4,"freezes":true,"heat":0,"ingredients":[{"qty":1.5,"unit":"lb","item":"chicken thighs","note":"boneless","optional":false,"aisle":"produce|meat|seafood|dairy|bakery|pantry|frozen|spices|staples","contains":[],"role":""}],"steps":[""]}',
    'credit: the site, publication or author the recipe is from, as the page names it, or an empty string. meal: main, breakfast, snack (snacks, sides, starters) or dessert. ' + ROLE_RULES,
    'item is the plain ingredient name without amounts. qty is a number or null. contains lists which of dairy, egg, fish, shellfish, treenut, peanut, gluten, soy, sesame, coconut the ingredient has or commonly has. ' + ALLERGY_RULES + ' steps: the method condensed to at most 10 short steps. freezes: whether the dish freezes well. heat: 0 none, 1 mild, 2 spicy. If the text holds no recipe, reply {"found":false}.',
    url ? 'Page URL: ' + url : '',
    'Page text:', '"""', text, '"""',
  ].filter(Boolean).join('\n');
}
function tagPrompt(r) {
  return ['For each ingredient below, list which of these it contains or commonly contains: dairy, egg, fish, shellfish, treenut, peanut, gluten, soy, sesame, coconut. ' + ALLERGY_RULES,
    'Reply with only a JSON array holding one array of those keys per ingredient, in order, for example [["soy","gluten"],[]].',
    ...r.i.map((x, i) => `${i + 1}. ${x.n}${x.m ? ' (' + x.m + ')' : ''}`)].join('\n');
}
function guessName(text, url, title) {
  if (url) { try { const seg = new URL(url).pathname.split('/').filter(s => s && !/^\d+$/.test(s)).pop(); if (seg && /[a-z]/i.test(seg)) { const n = decodeURIComponent(seg).replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim(); if (n.length > 3) return n.charAt(0).toUpperCase() + n.slice(1); } } catch (e) { /* not a URL */ } }
  if (title) return String(title).split(/[|–—-]/)[0].trim().slice(0, 90);
  const line = String(text).split(/\r?\n/).map(s => s.trim()).find(s => s.length > 3 && s.length < 80 && !/^(jump to|skip to|print|ingredients|instructions|menu|search|home)\b/i.test(s));
  return line || 'Imported recipe';
}
function readPasted(text) {
  const t = text.trim();
  if (t[0] === '{' && t.includes('"mp"')) { try { const o = JSON.parse(t); if (o && o.mp === 1) return o; } catch (e) { /* plain text */ } }
  return null;
}
async function runImport(rulesOnly) {
  if (busy) return;
  const text = $('#impText').value.slice(0, 200000), bm = readPasted(text);
  const url = (bm && typeof bm.url === 'string' && /^https:\/\//i.test(bm.url)) ? bm.url : $('#impUrl').value.trim();
  if (bm && typeof bm.url === 'string' && /^https:\/\//i.test(bm.url) && !$('#impUrl').value.trim()) $('#impUrl').value = bm.url.slice(0, 500);
  const useModel = !!sampleFn && !rulesOnly;
  const ld = bm ? MP.fromLD(bm) : null;
  let r = null, how = '';
  if (ld) {
    const ings = ld.lines.map(l => MP.parseLine(l, false)).filter(Boolean);
    r = MP.buildRecipe(D, { name: ld.name, cuisine: ld.cuisine, minutes: ld.minutes, servings: ld.servings, protein: MP.guessProtein(ings), ingredients: ings.map(x => ({ qty: x.q, unit: x.u, item: x.n, note: x.m, optional: /\boptional\b/i.test(x.m) })), steps: ld.steps }, 'import', url);
    how = 'structured';
    if (r && useModel) {
      const ctl = setBusy(true);
      impSay('Got the page’s recipe data. The small model is double-checking allergens…');
      try {
        const out = await sampleFn.json(tagPrompt(r), { modelTier: 'quick', signal: ctl.signal });
        if (Array.isArray(out)) {
          r.i.forEach((x, i) => { const k = (Array.isArray(out[i]) ? out[i] : []).map(MP.norm).filter(t => MP.AKEYS.includes(t)); x.d.k = k; x.d.t = [...new Set(x.d.t.concat(k))]; });
          how = 'structured+model';
        }
        impSay('');
      } catch (e) { sampleErr(e, impSay); }
      finally { setBusy(false); }
    }
  } else {
    const body = bm ? String(bm.text || '') : text;
    if (body.trim().length < 30) return impSay(bm ? 'That page had no recipe data and no text to read.' : 'Paste the recipe first, or use the Copy recipe bookmark on the recipe page.');
    if (useModel) {
      const ctl = setBusy(true);
      impSay('The small model is reading the page. Usually a few seconds…');
      try {
        const out = await sampleFn.json(importPrompt(url, body.slice(0, 60000)), { modelTier: 'quick', signal: ctl.signal });
        if (!out || out.found === false) { impSay('No recipe found in that text. Try copying the whole page, or use the bookmark.'); return; }
        r = MP.buildRecipe(D, out, 'import', url);
        how = 'model';
        impSay('');
      } catch (e) { sampleErr(e, impSay); return; }
      finally { setBusy(false); }
    } else {
      const lines = MP.parseLines(body);
      if (!lines.length) return impSay('No ingredient lines found. The rules reader needs lines that start with an amount, like “2 cups flour”.');
      r = MP.buildRecipe(D, { name: guessName(body, url, bm && bm.title), protein: MP.guessProtein(lines), ingredients: lines.map(x => ({ qty: x.q, unit: x.u, item: x.n, note: x.m, optional: /\boptional\b/i.test(x.m) })), steps: [], context: body }, 'import', url);
      how = 'rules';
    }
  }
  if (!r) return impSay('Couldn’t find ingredients in that. Try copying the whole recipe page.');
  if (!r.cr) { const c = (ld && (ld.credit || ld.author)) || (url ? host(url) : ''); if (c) r.cr = String(c).slice(0, 60); }
  draft = r; draftHow = how;
  renderDraft();
}
const LEGEND = {
  structured: 'Ingredients and steps came from the page’s own recipe data. Allergens: keyword rules.',
  'structured+model': 'Ingredients and steps came from the page’s own recipe data. Allergens: keyword rules plus the small model; a dashed tag means only one of them flagged it.',
  model: 'The small model read the page and tagged allergens; the keyword rules checked the same list. A dashed tag means only one of them flagged it.',
  rules: 'Read with keyword rules only. Lines without an amount, like “salt to taste,” are skipped; check the list.',
};
function tagChips(d) {
  const ts = (d.t || []).filter(t => MP.AKEYS.includes(t));
  if (!ts.length) return '<span class="tag none">no major allergens</span>';
  const dual = draftHow === 'model' || draftHow === 'structured+model';
  return ts.map(t => {
    const r = (d.r || []).includes(t), k = (d.k || []).includes(t), one = dual && r !== k;
    return `<span class="tag${one ? ' one' : ''}">${esc(MP.TAG_LABEL[t])}${one ? (r ? ' · rules only' : ' · model only') : ''}</span>`;
  }).join(' ');
}
function roleSel(x, i) {
  const fam = MP.roleFamily(x.n);
  if (!fam) return '';
  const cur = (x.d && x.d.role) || '';
  const opts = [['', fam === 'egg' ? 'job unclear: no swap' : 'job unclear']].concat(Object.keys(MP.ROLE_ITEMS[fam]).map(k => [k, MP.ROLE_LABEL[k]]));
  return ` <select class="drole" data-i="${i}" aria-label="What the ${esc(x.n)} does">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
function renderDraft() {
  const r = draft, box = $('#impOut');
  if (!r) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="draft">
<label class="dn">Name<input class="field" id="dName" maxlength="90" value="${esc(r.n)}"></label>
<label class="dn">Credit<input class="field" id="dCredit" maxlength="60" value="${esc(r.cr || '')}" placeholder="Who or where it’s from: a site, cookbook or person"></label>
<div class="drow"><label>Protein<select id="dProt">${MP.PROTEINS.map(p => `<option${p === r.p ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
<label>Minutes<input class="field" id="dMin" type="number" min="5" max="720" inputmode="numeric" value="${r.t}"></label>
<label>Serves<input class="field" id="dServ" type="number" min="1" max="24" inputmode="numeric" value="${r.s}"></label>
<button class="chip" type="button" id="dFrz" aria-pressed="${!!r.z}">Freezes well</button></div>
<p class="fit" id="dFit"></p>
<p class="muted small">${esc(LEGEND[draftHow] || '')}</p>
<ul class="dings">${r.i.map((x, i) => `<li><span class="d1"><b>${esc(MP.amount(x.q, x.u))}</b> ${esc(x.n)}${x.m ? ', ' + esc(x.m) : ''}${roleSel(x, i)}</span><span>${tagChips(x.d)}</span><button class="link" type="button" data-act="drm" data-i="${i}" aria-label="Remove ${esc(x.n)}">Remove</button></li>`).join('')}</ul>
<p class="small muted">${r.st.length} steps${safeUrl(r.src) ? ` · source: <a href="${esc(safeUrl(r.src))}" rel="noopener">${esc(host(r.src))}</a>` : ''}</p>
<div class="acts"><button class="btn solid" type="button" data-act="dsave">Save to our recipes</button><button class="btn" type="button" data-act="dshow">Preview it up top</button><button class="link" type="button" data-act="dtoss">Discard</button></div></div>`;
  updateDraftFit();
}
function updateDraftFit() {
  const el = $('#dFit');
  if (!draft || !el) return;
  const ck = MP.check(draft, EX(), D, prefs());
  el.className = 'fit' + (ck.ok ? '' : ' warn');
  el.textContent = ck.ok ? (ck.swap.length || ck.skip.length ? 'Fits everyone eating, adjusted: ' + adjText(ck) + '.' : 'Fits everyone eating.') : 'Doesn’t fit: ' + blockText(ck) + '. You can still save it; it just won’t come up while those settings are on.';
}
async function saveDraft() {
  const r = draft;
  if (!r) return;
  if (r.src && Object.values(S.custom).some(v => v && v.src === r.src)) return impSay('That page is already in your recipes.');
  if (r.x === 'import' && !r.cr) { impSay('Add a credit first: who or where this recipe is from.'); const f = $('#dCredit'); if (f) f.focus(); return; }
  if (await put('custom', r.id, r)) { impSay(`Saved “${r.n}”. It’s in the random pool now.`); draft = null; renderDraft(); $('#impText').value = ''; $('#impUrl').value = ''; }
}

/* ---------- the bookmarklet (runs on the recipe site, not here) ---------- */
function mpCopyRecipe() {
  try {
    var L = Array.prototype.map.call(document.querySelectorAll('script[type="application/ld+json"]'), function (s) { return s.textContent; }).filter(Boolean);
    var hasR = L.some(function (s) { return /"Recipe"/.test(s); });
    var d = JSON.stringify({ mp: 1, url: location.href, title: document.title, ld: hasR ? L : [], text: hasR ? '' : String(document.body.innerText || '').slice(0, 60000) });
    var msg = hasR ? 'Recipe copied. Paste it into your meal-prep page.' : 'No recipe data on this page, so its text was copied instead. Paste it into your meal-prep page.';
    var tell = function (m) { var b = document.createElement('div'); b.textContent = m; b.style.cssText = 'position:fixed;z-index:2147483647;top:16px;right:16px;max-width:340px;padding:14px 16px;background:rgb(255,198,41);color:rgb(27,22,16);font:600 15px/1.4 system-ui,sans-serif;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25)'; document.body.appendChild(b); setTimeout(function () { b.remove(); }, 5000); };
    var fallback = function () { var t = document.createElement('textarea'); t.value = d; t.style.cssText = 'position:fixed;z-index:2147483647;top:10vh;left:10vw;width:80vw;height:40vh'; document.body.appendChild(t); t.focus(); t.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } if (ok) { t.remove(); tell(msg); } else { tell('Press Ctrl+C (Cmd+C on a Mac) to copy, then paste it into your meal-prep page.'); t.addEventListener('blur', function () { t.remove(); }); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d).then(function () { tell(msg); }, fallback); else fallback();
  } catch (e) { alert('Could not read this page: ' + e.message); }
}
const BM = 'javascript:' + encodeURIComponent('(' + mpCopyRecipe.toString() + ')()');
$('#bmCode').textContent = '(' + mpCopyRecipe.toString() + ')()';

/* ---------- events ---------- */
async function copyText(text, onFail) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { onFail(); return false; }
}
function confirmTap(b, label, fn) {
  if (b.dataset.armed) { delete b.dataset.armed; fn(); return; }
  const old = b.textContent;
  b.dataset.armed = '1'; b.textContent = label;
  setTimeout(() => { if (b.isConnected && b.dataset.armed) { delete b.dataset.armed; b.textContent = old; } }, 3500);
}
function toTop() { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }
function showDish(id) {
  const r = byId.get(id);
  if (!r) return;
  const at = bag.indexOf(id);
  if (at >= 0) { bi = at; cur = r; temp = null; } else temp = r;
  showRec = true;
  renderPick(); renderRec(); toTop();
}
async function saveTempIfNeeded(r) {
  // only a dish Claude just invented or an import still on screen needs saving; built-in and TheMealDB dishes never do
  if ((r.x === 'import' || r.x === 'invent') && !S.custom[r.id]) return put('custom', r.id, r);
  return true;
}
function setF(patch) { Object.assign(F, patch); ls.set('mp.f', F); renderAll(); }

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const act = b.dataset.act, id = b.dataset.id, card = b.closest('.person'), r = temp || cur;
  switch (b.id) {
    case 'next': temp = null; step(); renderPick(); renderRec(); return;
    case 'make':
      if (!r) return;
      if (S.week[r.id]) await put('week', r.id, null);
      else if (await saveTempIfNeeded(r)) await put('week', r.id, { m: 1, at: Date.now() });
      return;
    case 'show': showRec = !showRec; renderRec(); if (showRec && !reduceMotion) $('#rec').scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    case 'fav':
      if (!r) return;
      if (marks()[r.id] === 1) await put('marks', r.id, null);
      else if (await saveTempIfNeeded(r)) await put('marks', r.id, { v: 1 });
      return;
    case 'ban': if (r) { temp = null; await put('marks', r.id, { v: -1 }); } return;
    case 'invent': invent(); return;
    case 'noticeLink': openNotice(true); return;
    case 'stop': if (busy) busy.abort(); return;
    case 'addp': {
      const ps = people();
      const nid = 'p' + Date.now().toString(36);
      await put('people', nid, { name: 'Person ' + (ps.length + 1), on: true, allergens: [], allergyFoods: [], diets: [], dislikes: [], soft: [], order: ps.reduce((m, p) => Math.max(m, p.order), 0) + 1 });
      const el = [...$('#people').children].find(c => c.dataset.pid === nid);
      if (el) $('.pname', el).select();
      return;
    }
    case 'pToggle': {
      const folded = b.getAttribute('aria-expanded') === 'true';
      foldPref = folded; ls.set('mp.pc', foldPref);
      renderFold(people());
      if (!folded) { const first = $('.pname'); if (first) first.focus({ preventScroll: true }); }
      return;
    }
    case 'fFreeze': setF({ freeze: !F.freeze }); return;
    case 'fCold': setF({ cold: !F.cold }); return;
    case 'fFav': setF({ fav: !F.fav }); return;
    case 'onlyFit': b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); renderList(); return;
    case 'copy': {
      const text = groceryText(), box = $('#copybox');
      if (await copyText(text, () => { box.hidden = false; box.value = text; box.focus(); box.select(); })) { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy list'; }, 2000); }
      return;
    }
    case 'unchk': for (const k of Object.keys(got)) delete got[k]; ls.set('mp.got', got); renderWeek(); return;
    case 'impRules': runImport(true); return;
    case 'bmCopy':
      if (await copyText(BM, () => { $('details', b.closest('.bm')).open = true; })) { b.textContent = 'Copied. Now make the bookmark'; setTimeout(() => { b.textContent = 'Copy the bookmark code'; }, 3000); }
      else impSay('Copy didn’t work here. Open “See the code” and copy it from there, adding javascript: in front.');
      return;
    case 'dFrz': if (draft) { draft.z = draft.z ? 0 : 1; b.setAttribute('aria-pressed', String(!!draft.z)); } return;
  }
  if (card) {
    const p = personById(card.dataset.pid);
    if (!p) return;
    if (b.dataset.al) {
      const on = !p.allergens.includes(b.dataset.al);
      const a = MP.ALLERGENS.find(x => x.k === b.dataset.al);
      $('.hint', card).textContent = on ? `${a.l}: ${a.d}` : '';
      return savePerson(p, { allergens: on ? p.allergens.concat(b.dataset.al) : p.allergens.filter(x => x !== b.dataset.al) });
    }
    if (b.dataset.di) { const on = !p.diets.includes(b.dataset.di); return savePerson(p, { diets: on ? p.diets.concat(b.dataset.di) : p.diets.filter(x => x !== b.dataset.di) }); }
    if (act === 'on') return savePerson(p, { on: !p.on });
    if (act === 'undl') { const d = p.dislikes[+b.dataset.i]; return savePerson(p, { dislikes: p.dislikes.filter((_, i) => i !== +b.dataset.i), soft: p.soft.filter(x => x !== d) }); }
    if (act === 'unalf') { $('.hint', card).textContent = ''; return savePerson(p, { allergyFoods: p.allergyFoods.filter((_, i) => i !== +b.dataset.i) }); }
    if (act === 'dlsoft') {
      const d = p.dislikes[+b.dataset.i];
      if (!d) return;
      const on = !p.soft.includes(d), where = MP.hiddenIn(D, d);
      $('.hint', card).textContent = !on ? `“${d}” is out everywhere again, sauces and broths included.`
        : where.length ? `“${d}” is now OK mixed in: ${where.slice(0, 5).join(', ')}${where.length > 5 ? ' and more' : ''} can stay. Dishes where you'd bite into it are still out.`
        : `Nothing in the recipe set mixes “${d}” into a sauce, broth or batter, so this changes nothing yet; it still applies to recipes you import.`;
      return savePerson(p, { soft: on ? p.soft.concat(d) : p.soft.filter(x => x !== d) });
    }
    if (act === 'delp') return confirmTap(b, `Tap again to remove ${p.name || 'them'}`, () => put('people', p.id, null));
    return;
  }
  switch (act) {
    case 'on': { const p = personById(b.dataset.pid); if (p) savePerson(p, { on: !p.on }); return; }
    case 'pick': showDish(id); return;
    case 'wk': if (S.week[id]) put('week', id, null); else put('week', id, { m: 1, at: Date.now() }); return;
    case 'unweek': put('week', id, null); return;
    case 'unban': put('marks', id, null); return;
    case 'delc': confirmTap(b, 'Tap again to delete', async () => { if (temp && temp.id === id) temp = null; await put('week', id, null); await put('marks', id, null); await put('custom', id, null); }); return;
    case 'swappref': { const pr = prefs(); pr[b.dataset.base] = b.dataset.to; put('settings', 'swaps', pr); return; }
    case 'drm': if (draft) { draft.i.splice(+b.dataset.i, 1); renderDraft(); } return;
    case 'dsave': saveDraft(); return;
    case 'dshow': if (draft) { temp = draft; showRec = true; renderPick(); renderRec(); toTop(); } return;
    case 'dtoss': draft = null; renderDraft(); impSay(''); return;
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'noticeForm') { if ($('#noticeChk').checked) { ls.set('mp.notice', NOTICE_V); closeNotice(); } return; }
  if (f.id === 'impForm') return runImport(false);
  if (f.classList.contains('adddl')) {
    const card = f.closest('.person'), p = card && personById(card.dataset.pid), input = $('input', f);
    if (!p) return;
    const terms = [...new Set(input.value.split(',').map(t => MP.norm(t)).filter(Boolean))];
    if (!terms.length) return;
    input.value = '';
    if (e.submitter && e.submitter.value === 'al') {
      // "eggs" or "nuts" turn on the standard allergen; anything else is a hard stop by name. An allergy replaces a dislike of the same thing.
      const words = terms.filter(t => MP.allergyKeys(t)), foods = terms.filter(t => !MP.allergyKeys(t));
      $('.hint', card).textContent = allergyHint(p.name || 'them', words, foods);
      return savePerson(p, {
        allergens: [...new Set(p.allergens.concat(words.flatMap(t => MP.allergyKeys(t))))],
        allergyFoods: [...new Set(p.allergyFoods.concat(foods))].slice(0, 40),
        dislikes: p.dislikes.filter(d => !terms.includes(d)), soft: p.soft.filter(d => !terms.includes(d)),
      });
    }
    const add = terms.filter(t => !p.dislikes.includes(t) && !p.allergyFoods.includes(t)), already = terms.filter(t => p.allergyFoods.includes(t));
    $('.hint', card).textContent = [add.length ? dislikeHint(add.join(', ')) : '', already.length ? `${cap(listNames(already))} ${already.length > 1 ? 'are' : 'is'} already an allergy, which covers it.` : ''].filter(Boolean).join(' ');
    if (add.length) savePerson(p, { dislikes: p.dislikes.concat(add).slice(0, 40) });
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') return renderList();
  if (t.closest && t.closest('.adddl')) { const card = t.closest('.person'); $('.hint', card).textContent = dislikeHint(t.value); return; }
  if (draft && t.id === 'dName') { draft.n = t.value.trim().slice(0, 90) || 'Untitled recipe'; return; }
  if (draft && t.id === 'dCredit') { const v = t.value.trim().slice(0, 60); if (v) draft.cr = v; else delete draft.cr; return; }
  if (draft && t.id === 'dMin') { const v = Math.round(+t.value); if (v >= 5 && v <= 720) draft.t = v; return; }
  if (draft && t.id === 'dServ') { const v = Math.round(+t.value); if (v >= 1 && v <= 24) draft.s = v; return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'noticeChk') { $('#noticeOk').disabled = !t.checked; return; }
  if (t.classList.contains('pname')) { const p = personById(t.closest('.person').dataset.pid); if (p && t.value.trim() !== p.name) savePerson(p, { name: t.value.trim().slice(0, 40) }); return; }
  if (t.id === 'fMeal') return setF({ meal: t.value });
  if (t.id === 'fSrc') return setF({ src: t.value });
  if (t.classList.contains('drole') && draft) {
    const i = +t.dataset.i, x = draft.i[i];
    if (!x) return;
    draft.i[i] = MP.buildIngredient(D, { item: x.n, qty: x.q, unit: x.u, note: x.m, contains: (x.d && x.d.k) || [], optional: !!x.o }, t.value || null);
    renderDraft(); return;
  }
  if (t.id === 'fTime') return setF({ time: +t.value || 0 });
  if (t.id === 'fProtein') return setF({ protein: t.value });
  if (t.id === 'fCuisine') return setF({ cuisine: t.value });
  if (t.dataset.act === 'mult') { const id = t.dataset.id, w = S.week[id] || {}; t.blur(); put('week', id, { m: +t.value, at: w.at || Date.now() }); return; }
  if (t.dataset.g != null) { if (t.checked) got[t.dataset.g] = 1; else delete got[t.dataset.g]; ls.set('mp.got', got); t.closest('.gi').classList.toggle('done', t.checked); return; }
  if (draft && t.id === 'dProt') { draft.p = t.value; return; }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
  const tg = e.target.tagName;
  if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || e.target.isContentEditable) return;
  temp = null; step(); renderPick(); renderRec();
});

/* ---------- start ---------- */
async function getJSON(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  if (!res.body || !res.body.getReader) return res.json();
  const rd = res.body.getReader(), chunks = [];
  let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; onBytes(n); }
  const all = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(all));
}
function fillStatic() {
  const prot = [...new Set(R.map(r => r.p))];
  $('#fProtein').insertAdjacentHTML('beforeend', MP.PROTEINS.filter(p => prot.includes(p)).map(p => `<option value="${p}">${p === 'beans' ? 'beans and lentils' : p === 'veggie' ? 'vegetables and cheese' : p}</option>`).join(''));
  $('#fCuisine').insertAdjacentHTML('beforeend', [...new Set(R.map(r => r.c))].sort().map(c => `<option>${esc(c)}</option>`).join(''));
  $('#fSrc').value = F.src || 'all'; if ($('#fSrc').value !== F.src) F.src = 'all';
  $('#fMeal').value = F.meal; if ($('#fMeal').value !== F.meal) F.meal = 'main';
  $('#fTime').value = String(F.time || 0); $('#fProtein').value = F.protein; $('#fCuisine').value = F.cuisine;
  if ($('#fProtein').value !== F.protein) F.protein = '';
  if ($('#fCuisine').value !== F.cuisine) F.cuisine = '';
  $('#fFreeze').setAttribute('aria-pressed', String(F.freeze)); $('#fCold').setAttribute('aria-pressed', String(F.cold)); $('#fFav').setAttribute('aria-pressed', String(F.fav));
  const names = Object.keys(D).filter(n => !/[,+]/.test(n)).sort();
  $('#ingList').innerHTML = Object.keys(MP.GROUPS).concat(names).map(n => `<option value="${esc(n)}"></option>`).join('');
}

/* ---------- the notice: acknowledged once per browser; bump NOTICE_V when the wording changes ---------- */
const NOTICE_V = 1;
const noticeOk = () => ls.get('mp.notice') === NOTICE_V;
function openNotice(force) {
  const d = $('#notice');
  if (!d || (noticeOk() && !force)) return;
  $('#noticeChk').checked = noticeOk();
  $('#noticeOk').disabled = !noticeOk();
  $('#noticeOk').textContent = noticeOk() ? 'Close' : 'Start cooking';
  if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
}
function closeNotice() { const d = $('#notice'); if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
$('#notice').addEventListener('cancel', e => { if (!noticeOk()) e.preventDefault(); });

(async () => {
  openNotice(false);
  let a = 0, b = 0;
  const prog = () => { $('#meta').textContent = `Loading recipes… ${Math.round((a + b) / 1024)} KB`; };
  try {
    let c = 0;
    const prog3 = () => { $('#meta').textContent = `Loading recipes… ${Math.round((a + b + c) / 1024)} KB`; };
    const [rec, pan, mdb] = await Promise.all([getJSON('recipes.json', n => { a = n; prog3(); }), getJSON('pantry.json', n => { b = n; prog3(); }),
      getJSON('mealdb.json', n => { c = n; prog3(); }).catch(() => [])]);
    D = Object.fromEntries(pan.map(d => [d.n, d]));
    R = rec.concat(Array.isArray(mdb) ? mdb : []);
    fillStatic();
    renderAll();
  } catch (e) {
    $('#lead').textContent = 'Hmm.';
    $('#dish').textContent = 'The recipe box didn’t load.';
    $('#meta').textContent = 'Reload the page to try again.';
  }
})();
initStore();
initSample();
}
