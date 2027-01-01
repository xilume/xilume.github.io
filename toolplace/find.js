/* The search of ToolPlace, for tools and for robot arms. Pure functions: nothing here touches the page.
     var index = XLFind.tools([{ key, name, words }])                  words separated by |, in both languages
     var index = XLFind.arms([{ key, model, makers: [], also: [], words }])      words: kind in both languages, series, "5 kg", "850 mm", "6 axes"
     index.find(text)    [{ key, score }], best first. null when there is nothing to search for: empty, or small words only.
                         [] when nothing matches, also when one of the words is misspelt and near() knows the right one
     index.near(text)    the corrected search, which finds something, or ''. Letters and digits only, never what the visitor typed as HTML
     index.learn(ms)     arms only: works for ms on the list of words that near() needs, true when it is complete. For idle time; near() does the rest itself
   Tested by scripts/test-order.cjs. */
window.XLFind = (function () {
  'use strict';
  var HAN = /[\u3400-\u9fff]/, SPLIT = /([\u3400-\u9fff])(?=[^\u3400-\u9fff\s])|([^\u3400-\u9fff\s])(?=[\u3400-\u9fff])/g;

  /* small words name no job and no arm. English ones are left out; Chinese ones only when nothing else is in the sentence */
  var SMALL = set('a an the to of and or with for in on at from into by as up my me our your you it i we is are be am that this these can could do does would should will ' +
    'want need like looking look find get give buy show help please some something anything thing things which what who how there has have use using make ' +
    'robot robots robotic robotics arm arms cobot cobots tool tools tooling effector effectors endeffector eoat attachment attachments everything all');
  var SMALL_ARM = set('a an the my our your i we have has with for of and is it use using need want find looking robot robots robotic robotics arm arms model ' +
    'price cost buy datasheet specs spec specification manual flange tool tools gripper');
  var SOFT = ('末端执行器|机器人工具|机械臂工具|机械手臂|末端工具|末端快换|工具快换|快换装置|机械臂|机械手|机器人|协作臂|执行器|换末端|换工具|有没有|我想|我要|我有|我的|我用|想要|需要|帮我|帮忙|' +
    '怎么|怎样|如何|可以|能够|能不能|一个|一把|一台|一款|一种|一支|一下|什么|哪个|哪些|哪款|东西|推荐|看看|末端|快换|工具|型号|全部|所有|' +
    '的|吗|呢|吧|让|给|请|要|想|能|会|用|把|找|买|有|是|在|和|也|来|去|做|我|你|它|个|了').split('|').sort(function (a, b) { return b.length - a.length; });
  /* what people write behind the name of an arm. "协作臂" is noise for a tool, but it is a kind of arm */
  var SOFT_ARM = '说明书|数据手册|多少钱|价格|报价|参数|规格|法兰|负载|臂展|尺寸|图纸|手册|二手|全新|国产|进口|闲置'.split('|').concat(SOFT.filter(function (w) { return w !== '协作臂'; }));
  /* one character that is a word by itself: an action counts anywhere in a sentence, a thing only at its beginning or end */
  var ACTS = set('切 剪 拧 抓 夹 吸 刷 扫 焊 喷 涂 粘 贴 磨 抛 擦 铲 舀 搅 写 画 盖 测 拿 搬 钩 挂 烫 熨 缝 刮 滚 钉 锁 照 拍 吹 烘 挖 盛 捡 剥 炒 煎 翻');

  /* other words for a kind of arm -> the word of the library */
  var KIND = { cobots: 'cobot', collaborative: 'cobot', scaras: 'scara', palletizers: 'palletizer', palletiser: 'palletizer', palletizing: 'palletizer', palletising: 'palletizer', bimanual: 'dual', humanoid: 'dual', humanoids: 'dual', two: 'dual', 'two-arm': 'dual', 'two-arms': 'dual', 'two-armed': 'dual',
    '人形': '双臂', '两只手臂': '双臂', '两条手臂': '双臂', '两只': '双臂', '两条': '双臂', '双手臂': '双臂',
    '蜘蛛手': '并联', '水平多关节': 'scara', '平面关节': 'scara' };
  /* "Delta" is a kind of robot and a company. These words mean the kind alone. "delta robot" means the kind first, "delta" the company first */
  var BOTH = 'delta', KIND_TOO = ['parallel', 'spider'], ROBOT = /\brobots?\b|机器人|机械手/;
  /* what an arm can do is said in figures: "5 kg", "payload 5", "850 mm", "6 axis", "六轴". [field, factor, pattern]: the figure is the second group.
     A figure inside a name ("sCara4-600-6kg") is none of these. fold() has written the text before */
  var COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7 };
  var FIGURES = [
    ['kg', 1, '(\\d+(?:[.,]\\d+)?) ?(?:kgs?|kilos?|kilograms?|公斤|千克)'], ['mm', 1, '(\\d{2,5}) ?(?:mm|毫米)'], ['mm', 10, '(\\d{2,3}) ?(?:cm|厘米)'], ['mm', 1000, '(\\d[.,]\\d+) ?(?:m|米)'],
    ['axes', 1, '(\\d{1,2}|' + Object.keys(COUNT).join('|') + ')[ -]?(?:axis|axes|dof|轴|自由度)'],
    ['kg', 1, '(?:payload|负载|载重)(?: of)?[ :为]*(\\d+(?:[.,]\\d+)?)'], ['mm', 1, '(?:reach|臂展|工作半径)(?: of)?[ :为]*(\\d{3,5})']
  ].map(function (f) { return [f[0], f[1], new RegExp('(^|[^a-z\\d.,/-])' + f[2] + '(?![a-z\\d]|[.,-]\\d)', 'g')]; });
  var AROUND = /\b(?:payload|reach|load|capacity|max|maximum|rated|up to|about|around|that|can|lifts?|lifting|carry|carries)\b|能抓|抓取|最大|额定|负载|载重|臂展|工作半径|左右/g;          /* the words beside such a figure */

  /* names for any tool on a robot arm */
  var ANY = /\b(?:end of arm|end effectors?|(?:quick|tool) chang\w*)\b/g;

  function set(text) { return new Set(text.split(' ')); }
  /* one way of writing: lower case, no accents, no full-width letters */
  function fold(value, most) {
    return String(value == null ? '' : value).slice(0, most || 200).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/['\u2019]/g, '');
  }
  function apart(text) { return text.replace(SPLIT, '$1$2 '); }          /* "uv胶" is two words */
  function pieces(text) { return apart(fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ')).trim().split(/\s+/).filter(Boolean); }
  function parts(words) { return (Array.isArray(words) ? words : String(words == null ? '' : words).split('|')).filter(function (w) { return typeof w === 'string' && w.trim(); }); }
  function rows(list) { return (Array.isArray(list) ? list : []).filter(function (r) { return r && typeof r === 'object'; }); }
  function best(hits) { return hits.sort(function (a, b) { return b.score - a.score || a.at - b.at; }).map(function (h) { return { key: h.key, score: Math.round(h.score * 100) / 100 }; }); }
  /* the figures of a query, and what is left of it: "cobot 5 kg" is { want: [['kg', 5]], rest: 'cobot ' } */
  function figures(text) {
    var want = [], rest = fold(text, 100).replace(/\s+/g, ' ');
    FIGURES.forEach(function (f) {
      rest = rest.replace(f[2], function (all, before, n) { want.push([f[0], COUNT[n] || Math.round(Number(n.replace(',', '.')) * f[1] * 1000) / 1000]); return before + ' '; });
    });
    return { want: want, rest: want.length ? rest.replace(AROUND, ' ') : rest };
  }
  /* takes the small words off both ends of a Chinese sentence: "我要一把螺丝刀" is "螺丝刀" */
  function trim(t, soft) {
    for (var on = true; on && t;) {
      on = (soft || SOFT).some(function (w) {
        if (t.indexOf(w) === 0) t = t.slice(w.length); else if (t.slice(-w.length) === w) t = t.slice(0, -w.length); else return false;
        return true;
      });
    }
    return t;
  }

  /* "slices", "slicing" and "sliced" are one word */
  function stem(w) {
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
    var s = w.replace(/ies$/, 'y').replace(/([^su])s$/, '$1'), cut = s.replace(/(?:ing|ed|er)$/, '');
    if (cut !== s && cut.length > 2 && /[aeiouy]/.test(cut)) s = cut;
    if (s.length > 3) s = s.replace(/e$/, '');
    return s.replace(/([^aeiouls])\1$/, '$1');
  }

  /* how many letters are wrong, missing, extra or swapped; anything above most is most + 1 */
  function distance(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    var old = [], last = [], row, i, j;
    for (j = 0; j <= b.length; j++) last[j] = j;
    for (i = 1; i <= a.length; i++) {
      row = [i];
      for (j = 1; j <= b.length; j++) {
        row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], old[j - 2] + 1);
      }
      if (Math.min.apply(null, row) > most) return most + 1;
      old = last; last = row;
    }
    return last[b.length];
  }
  /* the known word a misspelt one was meant to be, or ''. The first letter has to be right (or swapped with the second) */
  function meant(t, known) {
    var found = '', least = 9;
    if (t.length < 4 || t.length > 24) return '';
    known.forEach(function (w) {
      var most = Math.min(t.length, w.length) < 8 ? 1 : 2;
      if (w.length < 4 || (t.length + w.length === 8 && t.split('').sort().join() !== w.split('').sort().join()) ||          /* of four letters only two may be swapped */
         !(t[0] === w[0] || (t[0] === w[1] && t[1] === w[0]))) return;
      var d = distance(t, w, most);          /* of two words that are equally near the longer one: a letter is lost more often than added */
      if (d <= most && (d < least || (d === least && (Math.abs(w.length - t.length) - Math.abs(found.length - t.length) || found.length - w.length) < 0))) { found = w; least = d; }
    });
    return found;
  }
  /* the same for Chinese: one wrong character ("罗丝刀"). With two characters only when one word alone comes into question */
  function meantHan(t, known, low) {
    var found = [];
    if (t.length < low || t.length > 8) return '';
    known.forEach(function (w) {
      if (w.length !== t.length) return;
      for (var i = 0, wrong = 0; i < w.length; i++) if (w[i] !== t[i]) wrong++;
      if (wrong === 1) found.push(w);
    });
    return found.length && (t.length > 2 || found.length === 1) ? found[0] : '';
  }

  /* ==================== tools ==================== */
  function tools(list) {
    list = rows(list);
    var latin = new Map(), han = new Map(), phrases = new Map(), names = [], known = new Set();
    function note(map, word, at, inName, alone) {
      var v = map.get(word);
      if (!v) map.set(word, v = { word: word, stem: stem(word), at: [], name: new Set(), alone: new Set() });
      if (v.at[v.at.length - 1] !== at) v.at.push(at);
      if (inName) v.name.add(at);
      if (alone) v.alone.add(at);
    }
    list.forEach(function (tool, at) {
      names[at] = parts(tool.name).map(function (n) { return pieces(n).join(''); });
      [[parts(tool.name), true], [parts(tool.words), false]].forEach(function (group) {
        group[0].forEach(function (phrase) {
          var p = pieces(phrase);
          p.forEach(function (w) { note(HAN.test(w) ? han : latin, w, at, group[1], p.length === 1); });
          if (p.length > 1) note(phrases, p.join(''), at, group[1]);
        });
      });
    });
    latin.forEach(function (v) { if (!SMALL.has(v.word)) known.add(v.word); });
    var latinWords = Array.from(latin.values()), hanWords = Array.from(han.values()), phraseWords = Array.from(phrases.values());

    function terms(text) {
      var all = pieces(pieces(fold(text, 100)).join(' ').replace(ANY, ' ')).slice(0, 16), out = [];
      for (var i = 0; i < all.length; i++) {
        var t = all[i], next = all[i + 1];
        if (next && !HAN.test(t + next) && latin.has(t + next)) { t += next; i++; }          /* "screw driver", "bar code" */
        if (HAN.test(t)) { var core = han.has(t) ? t : trim(t); if (core) out.push(core.length === 1 && t.length === 2 && !han.has(core) ? t : core); }          /* "把手" is a handle */
        else if (t.length > 1 && !SMALL.has(t)) out.push(t);          /* one letter names no job */
      }
      return out.filter(function (t, i) { return out.indexOf(t) === i; });
    }

    /* how well every tool answers one word: Map of place in the list -> 0 to 1.3 */
    function answer(t) {
      var got = new Map(), top = 0;
      function give(v, score, bonus) {
        v.at.forEach(function (at) {
          var s = score + (bonus ? (v.name.has(at) ? 0.1 : 0) : v.alone && !v.alone.has(at) ? -0.05 : 0);          /* "paint" says more than the paint in "old paint" */
          if (score > top) top = score;
          if (!(got.get(at) >= s)) got.set(at, s);
        });
      }
      if (HAN.test(t)) answerHan(t, give);
      else {
        var root = stem(t);
        latinWords.forEach(function (v) {
          var w = v.word;
          if (w === t) give(v, 1);
          else if (v.stem === root) give(v, 0.9);
          else if (w.indexOf(t) === 0) give(v, 0.5);
          else if (t.length > 4 && w.length > t.length && w.slice(-t.length) === t) give(v, 0.4);          /* "driver" */
        });
        if (t.length > 3) phraseWords.forEach(function (v) { if (v.word === t) give(v, 1, true); else if (v.word.indexOf(t) === 0) give(v, 0.5, true); });
      }
      /* the first letters of a word say little when another tool has the whole word */
      got.forEach(function (s, at) { if (s < top * 0.75) got.delete(at); });
      return got;
    }
    /* a Chinese sentence has no spaces. A tool answers it with the words of its own that stand in the sentence, and the more of the
       sentence they cover the better; or the sentence is the beginning or a part of one of its words */
    function answerHan(t, give) {
      var inside = new Map(), only = true, long = t.length;
      hanWords.forEach(function (v) {
        var w = v.word, i, weight;
        if (w === t) { only = false; give(v, 1.2, true); return; }
        if (w.length > long) { if (w.indexOf(t) >= 0) { only = false; give(v, 0.95, true); } return; }
        i = t.indexOf(w);
        weight = w.length;
        if (i < 0 && w.length > 2) { w = w.slice(0, -1); i = t.indexOf(w); weight = w.length * 0.8; }          /* "吸玻璃" and a tool for "玻璃板" */
        if (i < 0) return;
        if (w.length === 1) {
          if (ACTS.has(w)) weight = 0.8;
          else if (t.slice(-1) === w || (i === 0 && long < 4)) weight = 0.6;
          else return;
        } else { only = false; if (ACTS.has(w[0])) weight += 0.5; }          /* what is done says more than what it is done to */
        v.at.forEach(function (at) { if (!inside.has(at)) inside.set(at, []); inside.get(at).push({ word: w, weight: weight, name: v.name.has(at) }); });
      });
      if (only && meantHan(t, hanKnown(), 3)) return;          /* "罗丝刀" is a misspelt screwdriver, not a knife */
      inside.forEach(function (words, at) {
        var rest = t, sum = 0, name = false;
        words.sort(function (a, b) { return b.word.length - a.word.length; }).forEach(function (w) {
          if (rest.indexOf(w.word) < 0) return;
          rest = rest.replace(w.word, ' ');
          sum += w.weight;
          name = name || w.name;
        });
        give({ at: [at], name: new Set(name ? [at] : []) }, sum / long, true);
      });
    }
    function hanKnown() { return hanWords.map(function (v) { return v.word; }); }

    function find(text) {
      var want = terms(text), sums = [], met = [], asked = 0, hits = [], top = 0, all;
      if (!want.length) return null;
      for (var i = 0; i < want.length; i++) {
        var got = answer(want[i]);
        if (!got.size) { if (!HAN.test(want[i]) && meant(want[i], known)) return []; continue; }          /* a word nobody knows does not count */
        asked++;
        got.forEach(function (s, at) { sums[at] = (sums[at] || 0) + s; met[at] = (met[at] || 0) + 1; });
      }
      all = met.indexOf(asked) >= 0;          /* tools that answer every word leave the others out */
      var whole = want.join('');
      sums.forEach(function (s, at) { if (s > top) top = s; });
      sums.forEach(function (s, at) {
        if (all ? met[at] < asked : s < top * 0.6) return;
        hits.push({ key: list[at].key, at: at, score: s + (names[at].indexOf(whole) >= 0 ? 1 : 0) });
      });
      return best(hits);
    }
    function near(text) {
      var changed = false, words = terms(text).map(function (t) {
        if (answer(t).size) return t;
        var right = HAN.test(t) ? meantHan(t, hanKnown(), 3) : meant(t, known);
        if (right) changed = true;
        return right || t;
      });
      var said = words.join(' '), found = changed && find(said);
      return found && found.length ? said : '';
    }
    return { find: find, near: near };
  }

  /* ==================== robot arms ==================== */
  /* "CRX-10iA/L" is crx10ial. Only between two figures a point stays, so that 5-900 is not 5900 */
  function tight(text) {
    return fold(text).replace(/(\p{N})[^\p{L}\p{N}]+(?=\p{N})/gu, '$1.').replace(/[^\p{L}\p{N}.]+/gu, '').replace(/\.(?!\p{N})|(^|[^\p{N}])\./gu, '$1');
  }
  function figure(c) { return c >= '0' && c <= '9'; }
  /* the same without points and leading zeros: "tm5900" is TM5-900, "rs20n" is RS020N */
  function bare(t) { return t.replace(/\./g, '').replace(/(^|\D)0+(?=\d)/g, '$1'); }
  /* where a query stands in the name of a model. A number is a whole number: "5" is not in 35, and in 50 only while somebody types */
  function fit(q, plain, s, name) {
    if (q === s) return 100;
    var number = figure(q[q.length - 1]), top = 0, i;
    for (i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + 1)) {
      var before = s[i - 1], after = s[i + q.length], cut = number && figure(after || '');
      if (i && figure(q[0]) && figure(before)) continue;
      if (i && q.length === 1 && !figure(q) && !figure(before) && after) continue;          /* one letter: first, last, or right after a number */
      top = Math.max(top, i ? (cut ? 30 : 55) : cut ? 60 : 80);
    }
    if (!top && q.length > 2 && name.indexOf(plain) === 0) {
      if (name === plain) return 98;
      top = number && figure(name[plain.length]) ? 30 : 58;
    }
    return top && top - Math.min(9, (s.length - q.length) / 2);
  }

  function arms(list) {
    var makers = new Map(), kinds = new Map(), chinese = [], known = null;
    /* two thousand arms have a hundred makers: what belongs to a maker or a kind is worked out once */
    function once(map, value, make) {
      var all = parts(value), id = all.join('|');
      if (!map.has(id)) map.set(id, make(all));
      return map.get(id);
    }
    function amount(r, unit) { var m = new RegExp('(?:^|\\|)([\\d.]+) ?' + unit + '(?:\\||$)').exec(parts(r.words).join('|')); return m ? Number(m[1]) : 0; }
    function split(all) { return [].concat.apply([], all.map(pieces)).map(function (w) { return HAN.test(w) && trim(w) || w; }); }          /* "协作机械臂" is "协作" */
    list = rows(list).map(function (r) {
      var models = parts([r.model].concat(parts(r.also))), names = models.map(tight);
      return {
        key: r.key, said: models, models: names, bare: names.map(bare), kg: amount(r, 'kg'), mm: amount(r, 'mm'), axes: amount(r, 'ax[ei]s'),
        maker: once(makers, r.makers, function (all) { return { said: all, names: all.map(tight), words: split(all) }; }),
        kind: once(kinds, parts(r.words).filter(function (w) { return !/^\d+ mm$/.test(w); }), function (all) {
          if (all.some(function (w) { return split([w])[0] === BOTH; })) all = all.concat(KIND_TOO);
          return { said: all, names: all.map(tight), words: split(all) };
        })
      };
    });
    makers.forEach(function (m) { m.words.forEach(function (w) { if (HAN.test(w) && w.length > 1) chinese.push(w); }); });
    chinese.sort(function (a, b) { return b.length - a.length; });

    /* 2 the maker's name or a word of it, 1 the beginning or a part of it, 0 something else */
    function isMaker(m, t) {
      if (m.names.indexOf(t) >= 0 || m.words.indexOf(t) >= 0) return 2;
      if (HAN.test(t)) return m.names.some(function (n) { return n.indexOf(t) >= 0; }) ? 1 : 0;
      return m.words.some(function (w) { return w.indexOf(t) === 0; }) || (t.length > 2 && m.names.some(function (n) { return n.indexOf(t) === 0; })) ? 1 : 0;
    }
    /* does the word name the kind or the series: "scara", "agilus", "协作" */
    function isKind(k, t) {
      return k.names.indexOf(t) >= 0 || k.words.some(function (w) {
        return HAN.test(t) ? w.indexOf(t) >= 0 || (w.length > 1 && HAN.test(w) && t.indexOf(w) >= 0) : /^\d+$/.test(t) ? w === t : w.indexOf(t) === 0;
      });
    }
    function model(r, q) {
      for (var i = 0, top = 0; i < r.models.length; i++) { var s = fit(q[0], q[1], r.models[i], r.bare[i]); if (s && i) s -= 1; if (s > top) top = s; }
      return top;
    }
    /* what a query asks of every arm of one maker */
    function ask(m, want, joined) {
      var sure = true, rest = want.filter(function (t) { var is = isMaker(m, t); if (is === 1) sure = false; return !is; });
      var tries = [joined, want.join(' '), rest.join(' ')];
      /* "fanuccrx10". A name of two letters counts only before a figure or one last letter ("ur5", "ure"): "ure5" is a slip for UR5e, not UR and "e5" */
      m.names.forEach(function (n) { if (n.length > 1 && joined.indexOf(n) === 0 && (n.length > 2 || /^(\d|[a-z]$)/.test(joined.slice(2)))) tries.push(joined.slice(n.length)); });
      tries = tries.map(tight).filter(function (q, i, all) { return q && all.indexOf(q) === i; });
      return { tries: tries.map(function (q) { return [q, bare(q)]; }), rest: rest.map(function (t) { return [t, bare(t)]; }), all: rest.length ? 0 : sure ? 92 : 40, some: rest.length < want.length ? 25 : 20 };
    }
    function score(r, asked) {
      var top = asked.all;
      asked.tries.forEach(function (q) {
        top = Math.max(top, model(r, q));
        if (top < 90 && r.kind.names.some(function (n) { return n === q[0] || (n.indexOf(q[0]) === 0 && q[0].length > (HAN.test(n) ? 1 : 3) && !(figure(q[0].slice(-1)) && figure(n[q[0].length]))); })) top = figure(q[0].slice(-1)) && top > 70 ? 91 : 90;          /* all SCARA robots, not only those with "scara" in the name. "KR 10" is not the series KR 1000, and of the series KR 30 / KR 60 the KR 30 comes first */
      });
      /* the words in another order, or together with a word for the kind of arm */
      return top || (asked.rest.every(function (q) { return model(r, q) || isKind(r.kind, q[0]); }) ? asked.some : 0);
    }
    /* the words of a query. The name of a maker is a word also inside a Chinese sentence: "发那科协作机器人" */
    function terms(text) {
      return apart(fold(text, 100).replace(/[^\p{L}\p{N}./\\_\u2010-\u2015-]+/gu, ' ')).trim().split(/\s+/).map(function (t) {
        if (KIND[t]) return KIND[t];
        if (!HAN.test(t)) return t;
        var name = chinese.find(function (n) { return t.indexOf(n) >= 0; });
        return (name ? t.split(name).join(' ' + name + ' ').trim().split(/\s+/) : [t]).map(function (w) { w = trim(w, SOFT_ARM); return KIND[w] || w; }).join(' ');
      }).join(' ').split(' ').filter(Boolean).slice(0, 12);
    }

    /* what is left of a query without the Chinese words nobody knows: "法奥直升机", "实验室的 franka". Nothing is left when one of them is the short
       name of a maker of the library: 宇树 has no G1 here, and the G1 of another maker is no answer */
    function understood(raw) {
      var left = raw.filter(function (t) { return !HAN.test(t) || chinese.indexOf(t) >= 0; });
      function isShort(t) { return HAN.test(t) && t.length > 1 && chinese.some(function (n) { return n !== t && n.indexOf(t) === 0; }); }
      return left.length < raw.length && !raw.some(isShort) ? left : [];
    }
    /* a code of two or three signs: many makers have an arm of that name */
    function isCode(left) { return tight(left.join(' ')).length < 4 && !left.some(function (t) { return HAN.test(t); }); }

    /* the arms whose maker, model, kind or series the words name. null when there are only small words */
    function named(text, whole) {          /* whole: every word counts */
      var raw = terms(text), want = raw.map(tight).filter(function (t) { return t && !SMALL_ARM.has(t); }), asked = new Map(), hits = [], top = 0;
      if (!want.length) return null;
      var joined = tight(raw.join(' '));
      var type = want.length === 1 && want[0] === BOTH && ROBOT.test(fold(text, 100));
      makers.forEach(function (m) { var a = ask(m, want, joined); if (type) a.all = Math.min(a.all, 89); asked.set(m, a); });          /* 90 is a kind that is named, see score() */
      list.forEach(function (r, at) { var s = score(r, asked.get(r.maker)); if (s) { hits.push({ key: r.key, at: at, score: s }); top = Math.max(top, s); } });
      if (!hits.length && !whole) {          /* a Chinese word nobody knows does not count: then the others have to name a maker, or an arm from its first letter on. Beside a mere code near() says so */
        var left = understood(raw);
        return left.length && !isCode(left) && !near(text) ? (named(left.join(' '), true) || []).filter(function (h) { return h.score > 70; }) : [];
      }
      return top < 50 ? hits : hits.filter(function (h) { return h.score > 30; });          /* the name itself was found: loose matches only disturb */
    }
    function agrees(r, want) { return want.every(function (w) { return r[w[0]] === w[1]; }); }          /* every figure has to be right */
    function find(text, whole) {
      var hits = named(text, whole), said = figures(text), rest, all, also = new Map();
      if (said.want.length) {
        /* "cobot 5 kg" describes an arm: every arm the other words fit, and of these the ones with the figures. An arm with such a name
           ("Lexium Cobot 5 kg") comes with them and does not push them out */
        rest = named(said.rest, whole);
        all = (rest || list.map(function (r, at) { return { key: r.key, at: at, score: 90 }; })).filter(function (h) { return agrees(list[h.at], said.want); });
        if (all.length) {
          all.forEach(function (h) { h.score = Math.min(h.score, 90); also.set(h.at, h); });
          (hits || []).forEach(function (h) {
            if (h.score < 95) return;
            if (also.has(h.at)) also.get(h.at).score = h.score; else all.push(h);
          });
          hits = all;
        }
      }
      return hits && best(hits);
    }
    /* the words a misspelt one can be meant for: names of makers first. It takes a while, so the page has it made in idle time, a part at a time */
    var words = { letters: [new Set(), new Set(['robot', 'robots', 'robotics'])], chars: new Set(), all: [] }, tasks = null, done = 0;
    function learn(ms) {
      if (known) return true;
      var until = Date.now() + (ms == null ? Infinity : ms);
      function add(all, into) { split(all).forEach(function (p) { (HAN.test(p) ? [p] : p.match(/\p{L}+/gu) || []).forEach(function (w) { (HAN.test(w) ? words.chars : into).add(w); }); }); }
      tasks = tasks || [].concat(Array.from(makers.values(), function (m) { return [m.said, 0, m.names.concat(m.words)]; }), Array.from(kinds.values(), function (k) { return [k.said, 1]; }), list.map(function (r) { return [r.said, 1]; }));
      for (var from = done; done < tasks.length; done++) {
        if (done > from && (done - from) % 20 === 0 && Date.now() >= until) return false;          /* always a little, so that it comes to an end */
        var task = tasks[done];
        add(task[0], words.letters[task[1]]);
        (task[2] || []).forEach(function (n) { (HAN.test(n) ? words.chars : words.letters[0]).add(n); });
      }
      words.all = Array.from(words.letters[0]).concat(Array.from(words.letters[1]));
      known = words;
      tasks = null;
      return true;
    }
    /* the letters and the number are right and only stand in another order: "ure5" is UR5e, "ure10" UR10e */
    function reordered(t) {
      function number(s) { return s.replace(/\D/g, ''); }
      function letters(s) { return s.replace(/[\d.]/g, ''); }
      var right = '', i, j, r;
      if (!number(t) || letters(t).length < 2) return '';
      for (i = 0; (r = list[i]); i++) {
        for (j = 0; j < r.models.length; j++) {
          if (r.models[j].indexOf(t) === 0) return '';          /* it is the name of an arm, or its beginning */
          if (!right && number(r.models[j]) === number(t) && letters(r.models[j]) === letters(t)) right = r.said[j];
        }
      }
      return right;
    }
    /* names are mended, figures never: another number is another arm */
    function near(text) {
      learn();
      var changed = false, words = terms(text).map(tight).filter(Boolean).map(function (t) {
        var model = reordered(t);
        if (model) { changed = true; return model; }
        return t.replace(/[\u3400-\u9fff]+|\p{L}+/gu, function (w) {
          var han = HAN.test(w), right = '', there = (han ? Array.from(known.chars) : known.all).some(function (k) { return k.indexOf(w) === 0 || (han && w.indexOf(k) >= 0); });
          if (!there) right = han ? meantHan(w, known.chars, 2) : meant(w, known.letters[0]) || meant(w, known.letters[1]);
          if (right) changed = true;
          return right || w;
        });
      });
      var said = words.join(' '), found = changed && find(said, true), left = understood(terms(text));
      if (found && found.length) return said;
      return left.length && isCode(left) && (named(left.join(' '), true) || []).some(function (h) { return h.score >= 92; }) ? left.join(' ') : '';          /* an arm with this very name, by another maker */
    }
    return { find: function (text) { return find(text); }, near: near, learn: learn };
  }

  return { tools: tools, arms: arms };
})();
