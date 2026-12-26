// The website's light version of ຄໍານໍາ's karaoke converter. The Lao options, word pairs and word lists come from
// the app's own converter (tools/site-table makes lao-words.json); this file looks them up and picks the words that
// fit together best, with a few of the app's rules. Runs in the browser: nothing typed is sent anywhere.
(function (root) {
  'use strict';

  var LAO = /[຀-໿]/;
  // Words that end a sentence or a question, and words that don't (the app's endRule).
  var END = { 'ບໍ': [0.3, -0.6], 'ບໍ່': [0, 0.3], 'ຫວາ': [1.2, -1.2], 'ຫວະ': [1.2, -1.2], 'ແຫຼະ': [1.2, -1.2], 'ນຶ': [1.2, -1.2],
              'ນື້': [1.2, -1.2], 'ເບາະ': [1.2, -1.2], 'ຕີ້': [1.2, -1.2], 'ວ່າ': [-0.6, 0], 'ຫຍັງ': [0.8, 0], 'ຍັງ': [-0.6, 0] };

  function LaoLight(data, tune) {
    this.s = data.s;                 // karaoke spelling → Lao options, best first
    this.x = data.x || {};          // spelling → which options sound exactly like it (bits)
    this.kn = data.kn || {};        // spelling → its taught meanings (bits): other readings are unlikely
    this.m = data.m || {};          // sound of a word of several syllables → those words
    this.c = data.c || {};          // Lao word → how common, 0..1
    this.p = data.p;                 // Lao word → { word after it: how well it fits }
    this.e = new Set(data.e);        // English words the app keeps as typed
    this.k = new Set(data.k);        // kept as typed (ok, babii)
    this.r = new Set(data.r);        // said twice with ໆ (ຫຼາຍໆ)
    this.pet = new Set(data.pet);    // pet names: then "kh" is ເຂົາ
    this.t = Object.assign({ rank: 0.7, pair: 1.5, near: 0.3, join: 1.2, end: 2, laew: 1, joinNear: false, exact: 1, cap: 3, common: 0, taught: 2.5, multi: 1 }, tune || {});
    this.byFirst = {};
    for (var key in this.s) if (key.indexOf(' ') < 0) (this.byFirst[key[0]] = this.byFirst[key[0]] || []).push(key);
  }

  // Edit distance, giving up past max.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // A spelling's options: its own, or (near) the closest known spelling's: a typo or another way to write it.
  LaoLight.prototype.lookup = function (w, allowNear) {
    if (this.s[w]) return { opts: this.s[w], near: 0, exact: this.x[w] || 0, taught: this.kn[w] || 0 };
    if (!allowNear || w.length < 3) return null;
    var list = this.byFirst[w[0]] || [], max = w.length <= 5 ? 1 : 2, best = null, bestD = max + 1;
    for (var i = 0; i < list.length; i++) {
      var d = distance(w, list[i], max);
      if (d < bestD) { bestD = d; best = list[i]; }
    }
    return best ? { opts: this.s[best], near: bestD, exact: 0, taught: 0 } : null;
  };

  // How a typed word sounds, exactly as the app hears it (Karaoke.Normalize with fine = true): dee = di, khoo = khu,
  // suer = suea = ເສືອ ... Keep the two in step.
  function soundOf(s) {
    s = s.toLowerCase().replace(/ck/g, 'k')
      .replace(/(?<=[bcdfghjklmnpqrstvwxz])(?:aey|ay|ey)(?![a-z])/g, 'e')
      .replace(/(?<![a-z])(?:aey|ey)(?![a-z])/g, 'e')
      .replace(/euea|uea|eua/g, 'ua')
      .replace(/(?:eu|u)(?:er|ar|ah)(?![aeiou])/g, 'ua')
      .replace(/i(?:ea|er|ar|ah)(?![aeiou])/g, 'ia')
      .replace(/ie(?=[bcdfghjklmnpqrstvwxz])/g, 'ia')
      .replace(/o(?:a|o)ng/g, 'ong')
      .replace(/aiy/g, 'ay')
      .replace(/ua/g, 'wa')
      .replace(/f+(?![aeiouy])/g, 'p')
      .replace(/(?<=[aeiouy])[sz]+(?![aeiouy])/g, 't')
      .replace(/(?<=[aeiouy])d(?![aeiouy])/g, 't');
    [['ee', 'i'], ['ii', 'i'], ['oo', 'u'], ['ou', 'u'], ['ue', 'u'], ['eu', 'u'], ['ay', 'ay'], ['aa', 'a'], ['ae', 'q'], ['oe', 'e'],
     ['au', 'ao'], ['aiy', 'ai'], ['iy', 'i']].forEach(function (p) { s = s.split(p[0]).join(p[1]); });
    s = s.replace(/[ao]w(?![aeiou])/g, 'ao').replace(/ew(?![aeiou])/g, 'eo').replace(/iw(?![aeiou])/g, 'io')
      .replace(/ua/g, 'wa').replace(/([aoe])r(?![aeiou])/g, '$1');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i], n = s[i + 1] || '', m;
      if (c < 'a' || c > 'z') continue;
      if (c === 'n' && n === 'g') { out += 'N'; i++; continue; }
      if ((c === 'k' || c === 't' || c === 'p' || c === 'c') && n === 'h') { out += c === 'c' ? 'j' : c.toUpperCase(); i++; continue; }
      if (c === 'b' && n === 'p') { out += 'p'; i++; continue; }
      if (c === 'n' && n === 'y') { out += 'Y'; i++; continue; }
      switch (c) {
        case 'g': case 'q': m = 'k'; break;
        case 'd': m = 'D'; break;
        case 'b': m = 'B'; break;
        case 'c': m = 'j'; break;
        case 'x': case 'z': m = 's'; break;
        case 'v': m = 'w'; break;
        case 'r': m = out.length === 0 ? 'l' : 'o'; break;
        case 'h': if (out.length > 0) continue; m = 'h'; break;
        default: m = c;
      }
      if (out.length > 0 && out[out.length - 1] === m) continue;
      out += m;
    }
    return out;
  }
  LaoLight.soundOf = soundOf;

  // Every way to read the typed words from position i: one word, or two or three typed words that make one Lao word.
  LaoLight.prototype.readings = function (toks, i) {
    var t = this.t, out = [], tok = toks[i], m = /^([a-zA-Z]+)(2?)$/.exec(tok);
    if (!m) return [{ n: 1, keep: tok }];
    var lower = m[1].toLowerCase();
    for (var n = 3; n >= 2; n--) {
      if (i + n > toks.length) continue;
      var group = toks.slice(i, i + n);
      if (!group.every(function (g) { return /^[a-zA-Z]+$/.test(g); })) continue;
      var spaced = group.join(' ').toLowerCase(), joined = spaced.replace(/ /g, '');
      var hit = this.lookup(spaced, false) || this.lookup(joined, t.joinNear && joined.length >= 7);
      // only a word of several syllables (ສະບາຍດີ, ລຳໂພງ), not one ("ma hot" is ມາຮອດ, not ໝົດ)
      if (hit && hit.opts[0].length >= 2 * n) out.push({ n: n, opts: hit.opts, near: hit.near, exact: hit.exact, taught: hit.taught, join: n - 1 });
      // A word of several syllables that sounds just like these typed words, each heard on its own ("mak hung" ໝາກຮຸ່ງ).
      // Not for shortcuts with no vowel ("ph wa" is ເພິ່ນຫວາ).
      else if (group.every(function (g) { return /[aeiou]/i.test(g); })) {
        var many = this.m[group.map(soundOf).join('')];
        if (many) out.push({ n: n, opts: many, near: 0, exact: 1, taught: 0, join: (n - 1) * t.multi });
      }
    }
    if (this.k.has(lower)) { out.push({ n: 1, keep: m[1] + (m[2] || '') }); return out; }
    var one = this.lookup(lower, true);
    if (this.e.has(lower) && !this.s[lower]) out.push({ n: 1, keep: m[1], english: true });
    else if (one) out.push({ n: 1, opts: one.opts, near: one.near, exact: one.exact, taught: one.taught, again: !!m[2] });
    else out.push({ n: 1, keep: tok, english: true });
    return out;
  };

  // The best reading of the whole text: each word high in the app's order, fitting the word before it.
  LaoLight.prototype.path = function (text) {
    var toks = text.replace(/([a-zA-Z])(\d)/g, '$1 $2').replace(/(\d)([a-zA-Z])/g, '$1 $2')
      .replace(/([a-zA-Z])([?.,!])/g, '$1 $2').split(/\s+/).filter(Boolean)
      .map(function (x) { return x; });
    // "lai2": the 2 is ໆ. Put it back on its word.
    for (var q = 1; q < toks.length; q++) if (toks[q] === '2' && /^[a-zA-Z]+$/.test(toks[q - 1])) { toks[q - 1] += '2'; toks.splice(q, 1); q--; }
    var t = this.t, self = this, n = toks.length, cute = toks.some(function (x) { return self.pet.has(x.toLowerCase()); });
    var best = [[{ score: 0, path: [], last: null }]];
    for (var i = 1; i <= n; i++) best[i] = [];
    for (i = 0; i < n; i++) {
      if (!best[i].length) continue;
      this.readings(toks, i).forEach(function (r) {
        var j = i + r.n, atEnd = j === n || /^[?.!]$/.test(toks[j]);
        if (r.keep !== undefined) {
          best[i].forEach(function (b) { best[j].push({ score: b.score - (r.english ? 0.2 : 0), path: b.path.concat([r.keep]), last: null }); });
          return;
        }
        r.opts.forEach(function (w, rank) {
          var own = -t.rank * rank - t.near * r.near + t.join * (r.join || 0) + (r.exact >> rank & 1 ? t.exact : 0) + t.common * (self.c[w] || 0) - (r.taught && !(r.taught >> rank & 1) ? t.taught : 0);
          if (END[w]) own += t.end * END[w][atEnd ? 0 : 1];
          // A question after ແລ້ວ ends in ບໍ (Frank); elsewhere ບໍ່.
          if (cute && w === 'ເຂົາ' && toks[i].toLowerCase() === 'kh') own += 1.6;
          best[i].forEach(function (b) {
            var fit = b.last && self.p[b.last] && self.p[b.last][w] ? Math.min(t.cap, self.p[b.last][w]) : 0;
            var twice = b.last === w && self.r.has(w);
            if (atEnd && b.last === 'ແລ້ວ') fit += w === 'ບໍ' ? t.laew : w === 'ບໍ່' ? -t.laew : 0;
            best[j].push({ score: b.score + own + t.pair * fit + (twice ? 1.5 : 0), path: b.path.concat([twice ? 'ໆ' : w + (r.again ? 'ໆ' : '')]), last: w });
          });
        });
      });
      // keep the best few ways to reach each point
      for (var x = i + 1; x <= Math.min(n, i + 3); x++) best[x] = best[x].sort(function (a, b) { return b.score - a.score; }).slice(0, 12);
    }
    return best[n].length ? best[n][0].path : [];
  };

  LaoLight.prototype.convert = function (text) {
    var out = '', path = this.path(text);
    path.forEach(function (w, i) {
      var lao = LAO.test(w), prevLao = i > 0 && LAO.test(path[i - 1]);
      if (i > 0 && !(lao && prevLao) && !/^[?.,!)]/.test(w) && !(/^\d/.test(w) && prevLao) && !(lao && /\d$/.test(path[i - 1]))) out += ' ';
      out += w;
    });
    return out;
  };

  // The bar for the word being typed: its options, the word before taken into account.
  LaoLight.prototype.bar = function (text) {
    var m = /(\S+)$/.exec(text);
    if (!m || /\s$/.test(text)) return [];
    var w = m[1].toLowerCase().replace(/2$/, ''), hit = /^[a-z]+$/.test(w) ? this.lookup(w, true) : null;
    if (!hit) return [];
    var before = this.path(text.slice(0, m.index)), prev = null;
    for (var i = before.length - 1; i >= 0 && prev === null; i--) if (LAO.test(before[i])) prev = before[i] === 'ໆ' ? before[i - 1] : before[i];
    var fits = prev && this.p[prev] || {};
    return hit.opts.map(function (o, j) { return { o: o, sc: -j + (fits[o] || 0) }; })
      .sort(function (a, b) { return b.sc - a.sc; }).map(function (x) { return x.o; });
  };

  if (typeof module === 'object' && module.exports) module.exports = LaoLight; else root.LaoLight = LaoLight;
})(this);
