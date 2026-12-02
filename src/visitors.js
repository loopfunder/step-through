// Slot-relative coordinates follow the same lesson across desktop and mobile layouts.
export function guideVisitors(main, toggle, count) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let shown = !media.matches, active, generation = 0, lastState, modulePromise;
  function paint() {
    for (const dot of main.querySelectorAll('.visitor-marker')) dot.remove();
    count.textContent = '';
    if (!shown || !lastState?.enabled) return;
    const n = lastState.count;
    if (Number.isSafeInteger(n) && n >= 0) count.textContent = n + (n === 1 ? ' person here' : ' people here');
    for (const v of (Array.isArray(lastState.visitors) ? lastState.visitors : []).slice(0,50)) {
      if (!v || v.key === lastState.selfKey || !/^a\d{3}$/.test(v.slot) || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      const card = main.querySelector('[data-slot="'+v.slot+'"]');
      if (!card) continue;
      const dot = document.createElement('span');
      dot.className = 'visitor-marker';
      dot.title = 'A visitor is here';
      dot.setAttribute('aria-label', dot.title);
      dot.setAttribute('role','img');
      dot.style.left = Math.min(96, Math.max(4, v.x * 100))+'%';
      dot.style.top = Math.min(96, Math.max(4, v.y * 100))+'%';
      card.append(dot);
    }
  }
  async function refresh() {
    const ticket = ++generation;
    active?.leave();
    active = null;
    lastState = null;
    paint();
    toggle.textContent = shown ? 'Hide visitors' : 'Show visitors';
    toggle.setAttribute('aria-pressed',String(shown));
    if (!shown || document.hidden) return;
    try {
      modulePromise ??= import('https://loopfunder.com/js/world-presence.js');
      const module = await modulePromise;
      if (ticket !== generation) return;
      active = module.createPresence?.() ?? module;
      // Bound failures per endpoint: a successful heartbeat must not hide a failing visitor read.
      const failures = new Map();
      const boundedFetch = async (url, init) => {
        try {
          const response = await fetch(url, {...init, credentials:'omit', signal:AbortSignal.timeout(7000)});
          if (!response.ok) throw Error('Visitors unavailable');
          const data = await response.json();
          if (typeof data?.enabled !== 'boolean') throw Error('Invalid visitor response');
          failures.delete(url);
          return Response.json(data);
        } catch (error) {
          const n = (failures.get(url) ?? 0) + 1;
          failures.set(url,n);
          if (n < 3) throw error;
          return Response.json({enabled:false});
        }
      };
      await active.join('step-through',{fetch:boundedFetch,onChange(state){
        if (ticket !== generation) return;
        lastState = state;
        paint();
      }});
    } catch { /* The guide works independently of visitor sharing. */ }
  }
  function move(event) {
    if (!active || document.hidden) return;
    const card = event.target.closest('[data-slot]');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const pointer = event.type === 'pointermove';
    active.move({slot:card.dataset.slot, x:pointer ? (event.clientX-rect.left)/rect.width : 0.5,
      y:pointer ? (event.clientY-rect.top)/rect.height : 0.5});
  }
  toggle.onclick = () => { shown = !shown; refresh(); };
  media.addEventListener('change', () => { shown = !media.matches; refresh(); });
  main.addEventListener('pointermove', move);
  main.addEventListener('focusin', move);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => { generation++; active?.leave(); active=null; });
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  refresh();
  return paint;
}
