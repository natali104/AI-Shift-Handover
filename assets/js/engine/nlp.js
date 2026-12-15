/**
 * nlp.js — rule-based entity extraction (simulates the LLM/NLP layer).
 *
 * Understands English and Bulgarian keywords so the demo can accept mixed-language
 * staff messages. In production this layer is an LLM with structured output; the
 * rule set here keeps the demo deterministic, offline and testable.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CareLink = Object.assign(root.CareLink || {}, factory());
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const FLAG_PATTERNS = {
    allergy:    /allerg|алерг|\bnuts?\b|ядки|gluten|глутен|lactose|лактоза/,
    complaint:  /complain|unhappy|оплак|недовол|not working|не работи|noise|noisy|шум|leak|теч|broken|счупен|dirty|мръсн/,
    repeat:     /\bagain\b|пак |отново|second time|втори път|трети път|още веднъж/,
    commitment: /promised|обещах|обещахме|will call|ще (му|й|ѝ|им|ви)? ?се обад|ще бъде готов|ще изпратим|ще донесем/,
    vip:        /\bvip\b|globalist|лоялен|loyalty member/,
    occasion:   /anniversary|birthday|honeymoon|годишнин|рожден|медения|сватб/,
    public:     /review|отзив|tripadvisor|google|booking\.com|социални мрежи/,
    done:       /fixed|resolved|inspected|done|delivered|оправ|поправ|приключ|сменихме|изпълнено/,
    positive:   /thank|beautiful|great|благодар|прекрасн|доволн/,
    request:    /\bplease\b|could someone|bring|extra|моля|донес|искам|допълнителн|такси/,
    group:      /\bbeo\b|conference|banquet|group|групa|група|конференц|зала/,
    tomorrow:   /tomorrow|утре/,
  };

  const DEPT_PATTERNS = [
    ['ENG', /a\/c|air conditioning|hvac|shower|leak|mixer|compressor|repair|technician|engineering|lift|elevator|климатик|душ|теч|смесител|компресор|ремонт|техник|асансьор/],
    ['FB',  /breakfast|room service|\bird\b|kitchen|restaurant|menu|dinner|cake|dessert|allerg|f&b|закуск|кухн|ресторант|меню|вечеря|торта|десерт|алерг/],
    ['HSK', /housekeeping|\bhsk\b|pillow|towel|linen|minibar|inspected|камериер|почист|кърп|възглав|чаршаф|проверена/],
    ['SEC', /security|сигурност|охран/],
    ['GR',  /\bvip\b|globalist|anniversary|birthday|годишнин|рожден|повод/],
  ];

  /** Extracts room, deadline (minutes), department, type and risk flags from free text. */
  function parse(text) {
    const t = text.toLowerCase();
    const r = {};
    const room = t.match(/(?:room|rm\.?|in|стая|стаята|от)\s*(\d{3,4})\b/) || t.match(/\b(\d{3,4})\b(?![:.]\d)/);
    if (room) r.room = room[1];

    const hm = t.match(/(?:until|by|before|до|преди)\s*(\d{1,2})[:.](\d{2})/)
            || t.match(/(?:at|в|за)\s*(\d{1,2})[:.](\d{2})/)
            || t.match(/\b(\d{1,2})[:.](\d{2})\b/);
    if (hm) {
      r.deadline = +hm[1] * 60 + +hm[2];
    } else {
      const ampm = t.match(/(?:by|at|before|до|в)\s*(\d{1,2})\s*(pm|am)/);
      if (ampm) {
        let h = +ampm[1];
        if (ampm[2] === 'pm' && h < 12) h += 12;
        r.deadline = h * 60;
      }
    }

    r.flags = {};
    for (const [name, re] of Object.entries(FLAG_PATTERNS)) r.flags[name] = re.test(t);

    r.dept = 'FO';
    for (const [dept, re] of DEPT_PATTERNS) { if (re.test(t)) { r.dept = dept; break; } }

    const f = r.flags;
    r.type = f.allergy ? 'safety' : f.complaint ? 'complaint' : f.group ? 'group'
           : f.commitment ? 'commitment' : f.request ? 'request' : 'info';
    return r;
  }

  return { parse };
});
