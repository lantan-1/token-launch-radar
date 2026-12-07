// Token Launch Radar dashboard: a static page over window.RADAR (written by main.ts as
// ../data.js). No fetch, no imports, no network: every filter, sort and detail view below
// runs on the data the program shipped with the page.
(function () {
  'use strict';
  var R = window.RADAR;
  var main = document.getElementById('board');
  if (!R || !main) { if (main) main.textContent = 'No radar data: run main.ts first.'; return; }

  var money = function (n) {
    if (n === null || n === undefined) return '—';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  };
  var esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var pct = function (n) {
    if (n === null || n === undefined) return '<span class="sub">n/a</span>';
    return '<span class="' + (n >= 0 ? 'pos' : 'neg') + '">' + (n >= 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  };
  var age = function (d) { return d === null ? 'unknown' : d >= 365 ? (d / 365).toFixed(1) + ' yrs' : d + ' days'; };

  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '',
    chain: params.get('chain') || '',
    category: params.get('category') || '',
    tier: params.get('tier') || '',
    wl: params.get('wl') === '1',
    sort: params.get('sort') || 'implied',
    detail: params.get('detail') || '',
  };

  var chains = {}, cats = {};
  R.rows.forEach(function (r) {
    r.chains.forEach(function (c) { chains[c] = 1; });
    if (r.category) cats[r.category] = 1;
  });
  var chainList = Object.keys(chains).sort();
  var catList = Object.keys(cats).sort();

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return R.rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.tier && r.tier !== state.tier) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) {
      if (state.sort === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (state.sort === 'growth') return (b.change_7d || -999) - (a.change_7d || -999);
      if (state.sort === 'age') return (b.age_days || -1) - (a.age_days || -1);
      if (state.sort === 'multiple') return b.peer_multiple - a.peer_multiple;
      return b.implied_value_usd - a.implied_value_usd || a.rank - b.rank;
    });
  }

  function detailHtml(r) {
    if (!r) return '';
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var calc = [
      ['TVL (snapshot)', money(r.tvl_usd)],
      ['Peer multiple — ' + esc(r.peer_basis), 'x' + r.peer_multiple.toFixed(3)],
      ['Growth multiplier (7d ' + (r.change_7d === null ? 'unreported' : r.change_7d.toFixed(1) + '%') + ')', 'x' + r.growth_multiplier.toFixed(3)],
      ['Maturity multiplier (' + age(r.age_days) + ' listed)', 'x' + r.maturity_multiplier.toFixed(3)],
      ['Breadth multiplier (' + r.chains.length + (r.chains.length === 1 ? ' chain' : ' chains') + ')', 'x' + r.breadth_multiplier.toFixed(3)],
      ['Implied launch value', money(r.implied_value_usd)],
    ].map(function (kv) { return '<tr><td>' + kv[0] + '</td><td class="num"><b>' + kv[1] + '</b></td></tr>'; }).join('');
    return '<section class="detail" id="detail"><h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<div class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'Uncategorised') + ' · records no token in the snapshot · listed ' +
      esc(r.listed_at || 'date unknown') + (r.watchlist ? ' · <b>on the house watchlist</b>' : ' · early radar row, below the $50M watchlist floor') + '</div>' +
      '<div class="kv">' +
      '<div class="stat"><b>' + money(r.implied_value_usd) + '</b><span>Implied value</span></div>' +
      '<div class="stat"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="stat"><b>' + age(r.age_days) + '</b><span>Age, no token</span></div>' +
      '<div class="stat"><b>' + esc(r.tier) + '</b><span>Tier</span></div>' +
      '<div class="stat"><b>' + r.chains.length + '</b><span>Chains</span></div></div>' +
      '<p style="margin:12px 0 0">' + r.chains.map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + '</p>' +
      '<h3>How the number is built</h3><table class="calc"><tbody>' + calc + '</tbody></table>' +
      '<p class="sub">Implied value = TVL x peer multiple x growth x maturity x breadth. The peer multiple is the median market-cap/TVL of tokened protocols in the same category in this same snapshot, so the number is a comparables claim, not a forecast and not a promise that a token is issued.</p>' +
      '<h3>Farm plan — do this, in this order</h3><ol class="farm">' + steps + '</ol></section>';
  }

  function render() {
    var rows = filtered();
    var sel = null;
    R.rows.forEach(function (r) { if (r.slug === state.detail) sel = r; });
    if (!sel && rows.length) sel = rows[0];
    var top = rows.slice(0, 3);
    var totalImplied = rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    var h = '';
    h += '<header class="top"><div><h1>Token Launch <span class="radar">Radar</span></h1>' +
      '<p class="tagline">Pre-token protocols ranked by what a launch would be worth if their record stayed as it is — calibrated on the protocols that already trade, with a costed farm plan for every row. It ranks value; it does not predict that a token is issued.</p></div>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + R.board_size + '</b><span>Protocols ranked</span></div>' +
      '<div class="stat"><b>' + R.watchlist_size + '/' + R.watchlist_size + '</b><span>Watchlist covered</span></div>' +
      '<div class="stat"><b>' + money(totalImplied) + '</b><span>Shown implied total</span></div>' +
      '<div class="stat"><b>x' + R.global_multiple.toFixed(3) + '</b><span>Global peer median</span></div></div></header>';

    h += '<div class="method"><h2>How to read this board — model ' + esc(R.model_version) + '</h2>' +
      '<p>Data: the sealed DefiLlama snapshot of ' + esc(R.as_of) + ' (' + esc(R.source) + '), ' + R.board_size + ' pre-token protocols: all ' +
      R.watchlist_size + ' on the house watchlist (TVL at or above ' + money(R.floor_usd) + ', records no token, not a wrapped or staked product of one that trades) plus ' +
      R.early_size + ' early rows below that floor, by TVL.</p>' +
      '<p>Implied value = <code>TVL x peer multiple x growth x maturity x breadth</code>. The peer multiple is the <b>median market-cap / TVL of the tokened protocols in the same category in this snapshot</b> (categories with under 5 tokened peers use the global median x' + R.global_multiple.toFixed(3) + '), clipped to [x0.03, x2.50]. Growth moves with the 7-day TVL change, maturity with how long a protocol has run with no token, breadth with its chain count. Every row shows its own multiples in its detail view — rebuild any number by hand.</p>' +
      '<p>Top of the board right now: ' + top.map(function (r) { return '<b>' + esc(r.name) + '</b> (' + money(r.implied_value_usd) + ')'; }).join(', ') + '. Click any row for its detail view and farm plan.</p></div>';

    h += '<form class="controls" id="controls">' +
      '<label>Search<input type="search" id="f-q" placeholder="name, slug, category" value="' + esc(state.q) + '"></label>' +
      '<label>Chain<select id="f-chain"><option value="">All chains</option>' + chainList.map(function (c) { return '<option' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>Category<select id="f-cat"><option value="">All categories</option>' + catList.map(function (c) { return '<option' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>Tier<select id="f-tier"><option value="">All tiers</option>' + ['Established', 'Developing', 'Early'].map(function (t) { return '<option' + (state.tier === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label>Sort by<select id="f-sort">' +
      [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['multiple', 'Peer multiple']].map(function (o) { return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" id="f-wl"' + (state.wl ? ' checked' : '') + '> Watchlist only</label>' +
      '<div class="count">Showing <b>' + rows.length + '</b> of ' + R.board_size + ' protocols</div></form>';

    h += detailHtml(sel);

    if (!rows.length) {
      h += '<div class="empty">No protocol matches those filters. Loosen one filter and the board comes back.</div>';
    } else {
      h += '<table><thead><tr><th>#</th><th>Protocol</th><th>Chains</th><th class="num"><button data-sort="tvl">TVL</button></th>' +
        '<th class="num"><button data-sort="growth">7d</button></th><th class="num hideS"><button data-sort="age">Age</button></th>' +
        '<th class="num hideS"><button data-sort="multiple">Peer x</button></th><th class="num"><button data-sort="implied">Implied value</button></th></tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr data-slug="' + esc(r.slug) + '"' + (sel && r.slug === sel.slug ? ' class="sel"' : '') + '>' +
          '<td class="rank">' + r.rank + '</td>' +
          '<td><span class="name">' + esc(r.name) + '</span> ' + (r.watchlist ? '<span class="chip wl">Watchlist</span>' : '') +
          '<span class="chip tier-' + r.tier[0] + '">' + esc(r.tier) + '</span><br><span class="sub">' + esc(r.category || 'Uncategorised') + '</span></td>' +
          '<td>' + r.chains.slice(0, 3).map(function (c) { return '<span class="chip">' + esc(c) + '</span>'; }).join('') + (r.chains.length > 3 ? '<span class="sub">+' + (r.chains.length - 3) + '</span>' : '') + '</td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + pct(r.change_7d) + '</td>' +
          '<td class="num hideS">' + age(r.age_days) + '</td><td class="num hideS">x' + r.peer_multiple.toFixed(2) + '</td>' +
          '<td class="num val">' + money(r.implied_value_usd) + '</td></tr>';
      });
      h += '</tbody></table>';
    }

    h += '<section class="live"><h2>Already trading — the calibration set, kept off the board</h2>' +
      '<p>These protocols record a token in the same snapshot, so the market has already priced them. The board never ranks them; their median market-cap/TVL per category is what prices the pre-token rows above.</p>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' +
      R.live.map(function (r) {
        return '<tr><td><span class="name">' + esc(r.name) + '</span></td><td>' + esc(r.category || '—') + '</td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + money(r.mcap_usd) + '</td>' +
          '<td class="num">' + (r.multiple === null ? '—' : 'x' + r.multiple.toFixed(2)) + '</td></tr>';
      }).join('') + '</tbody></table></section>';

    h += '<footer>Token Launch Radar · model ' + esc(R.model_version) + ' · snapshot ' + esc(R.as_of) + ' · ' + esc(R.source) +
      '. A protocol here <i>records no token</i> in DefiLlama\'s record — that is not proof it has none. Implied values are this board\'s own comparables claim, not a forecast, not financial advice, and never a reason to pay a third party to "release" an airdrop.</footer>';

    main.innerHTML = h;
    main.setAttribute('aria-busy', 'false');
    wire();
  }

  function wire() {
    var form = document.getElementById('controls');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
    var bind = function (id, key, isCheck) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', function () { state[key] = isCheck ? el.checked : el.value; render(); });
      if (el.type === 'search') el.addEventListener('input', function () { state[key] = el.value; render(); restoreFocus(id); });
    };
    bind('f-q', 'q'); bind('f-chain', 'chain'); bind('f-cat', 'category'); bind('f-tier', 'tier'); bind('f-sort', 'sort'); bind('f-wl', 'wl', true);
    Array.prototype.forEach.call(main.querySelectorAll('tbody tr[data-slug]'), function (tr) {
      tr.addEventListener('click', function () {
        state.detail = tr.getAttribute('data-slug');
        render();
        var d = document.getElementById('detail');
        if (d) d.scrollIntoView({ block: 'start' });
      });
    });
    Array.prototype.forEach.call(main.querySelectorAll('th button[data-sort]'), function (b) {
      b.addEventListener('click', function () { state.sort = b.getAttribute('data-sort'); render(); });
    });
  }
  function restoreFocus(id) {
    var el = document.getElementById(id);
    if (el) { el.focus(); var v = el.value; el.value = ''; el.value = v; }
  }

  render();
})();
