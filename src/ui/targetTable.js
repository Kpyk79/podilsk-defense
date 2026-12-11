// Small table of enemy targets in the air; tap a row to follow that target.
export function createTargetTable({ game, hud, follow, fpv = null }) {
  const box = document.createElement('div');
  box.className = 'targets-tbl panel';
  box.innerHTML = '<button class="row head tgl"><b>Цілі в повітрі: <span data-n>0</span></b><span data-arrow>▾</span></button><div class="list"></div>';
  hud.root.appendChild(box);
  const list = box.querySelector('.list');
  let open = !matchMedia('(max-width: 760px)').matches;
  box.querySelector('.tgl').addEventListener('click', () => { open = !open; render(); });
  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-id]');
    const d = row && game.drones.find((x) => x.id === +row.dataset.id);
    if (d && !(d.transit && fpv?.start(d))) follow.start({ type: 'drone', ref: d }); // a transit drone: fly it yourself
  });

  const status = (d) => (d.state === 'falling' ? 'падає' : d.state === 'dive' ? 'атака' : d.transit ? 'транзит' : 'до цілі');
  function render() {
    const drones = game.drones;
    box.querySelector('[data-n]').textContent = drones.length;
    box.querySelector('[data-arrow]').textContent = open ? '▾' : '▸';
    box.hidden = drones.length === 0;
    list.hidden = !open;
    if (!open || !drones.length) return;
    const sel = follow.active?.ref;
    // most dangerous first: attackers closest to impact, transit last
    const rows = [...drones].sort((a, b) => (a.eta ?? 1e9) - (b.eta ?? 1e9)).slice(0, 14);
    list.innerHTML = `<table><tr><th>#</th><th>Тип</th><th>Вис.</th><th>До цілі</th><th>Стан</th></tr>${rows.map((d) => `
      <tr data-id="${d.id}" class="${d === sel ? 'sel' : ''} ${d.spec.cls}">
        <td>${d.id}</td><td>${d.spec.short}</td><td>${Math.round(d.pos.y)} м</td>
        <td>${d.transit ? '—' : d.distToTarget != null ? `${(d.distToTarget / 1000).toFixed(1)} км` : ''}</td><td>${status(d)}</td></tr>`).join('')}</table>
      ${drones.length > rows.length ? `<div class="muted">ще ${drones.length - rows.length}…</div>` : ''}`;
  }
  setInterval(render, 400);
  render();
}
