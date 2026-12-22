'use strict';
// Tour guiado: abre com ?startTour ou pelo menu. Edite os textos em STEPS.
(() => {
  const STEPS = [
    ['#menu', 'Menu', 'Crie, abra e salve projetos por aqui.'],
    ['.panel.left', 'Propriedades', 'Ajuste o layout ou o objeto selecionado.'],
    ['.workspace', 'Área de trabalho', 'Monte a cena do seu jogo neste espaço.'],
    ['#eventsTab', 'Folha de eventos', 'Defina a lógica com condições e ações.'],
    ['.panel.right', 'Projeto e camadas', 'Navegue pelos itens do projeto.'],
    ['#play', 'Executar', 'Teste o jogo em uma janela de prévia.']
  ];
  const css = document.createElement('style');
  css.textContent = `
.tour-block{position:fixed;inset:0;z-index:9998}
.tour-spot{position:fixed;border:2px solid #2fcc63;box-shadow:0 0 0 9999px #0009;pointer-events:none;box-sizing:border-box}
.tour-card{position:fixed;width:min(280px,calc(100vw - 24px));box-sizing:border-box;padding:14px;background:#2b2b2b;color:#eee;border:1px solid #555;box-shadow:0 8px 24px #0008;font-size:13px}
.tour-card h2{margin:0 0 6px;font-size:15px}.tour-card p{margin:0 0 12px;line-height:1.45}
.tour-card nav{display:flex;gap:6px;align-items:center;justify-content:flex-end}.tour-card small{margin-right:auto}
.tour-card button{padding:5px 10px;background:#474747;color:#fff;border:1px solid #666;cursor:pointer}`;
  document.head.append(css);
  let box, i, list;
  const visible = s => document.querySelector(s)?.getClientRects().length;
  function place() {
    const [sel, title, text] = list[i];
    const r = document.querySelector(sel).getBoundingClientRect();
    const spot = box.querySelector('.tour-spot'), card = box.querySelector('.tour-card');
    Object.assign(spot.style, {left: r.left+'px', top: r.top+'px', width: r.width+'px', height: r.height+'px'});
    card.querySelector('h2').textContent = title;
    card.querySelector('p').textContent = text;
    card.querySelector('small').textContent = `${i+1} de ${list.length}`;
    card.querySelector('[data-t=prev]').disabled = !i;
    card.querySelector('[data-t=next]').textContent = i === list.length-1 ? 'Concluir' : 'Próximo';
    const w = card.offsetWidth, h = card.offsetHeight;
    const clamp = (v, max) => Math.max(12, Math.min(v, max-12));
    let x = r.left, y = r.bottom + 12;
    if (y + h > innerHeight) {
      y = r.top;
      x = r.right + w + 24 < innerWidth ? r.right + 12 : r.left - w - 12;
    }
    card.style.left = clamp(x, innerWidth-w) + 'px';
    card.style.top = clamp(y, innerHeight-h) + 'px';
  }
  function close() {
    box?.remove(); box = null;
    removeEventListener('resize', place);
    removeEventListener('keydown', keys, true);
  }
  function go(n) {
    if (n >= list.length) return close();
    i = Math.max(0, n); place();
  }
  function keys(e) {
    e.stopPropagation(); // bloqueia atalhos do editor durante o tour
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') go(i+1);
    if (e.key === 'ArrowLeft') go(i-1);
  }
  function start() {
    close();
    list = STEPS.filter(s => visible(s[0]));
    box = document.createElement('div');
    box.innerHTML = '<div class="tour-block"></div><div style="position:relative;z-index:9999"><div class="tour-spot"></div><div class="tour-card" role="dialog" aria-label="Tour guiado"><h2></h2><p></p><nav><small></small><button data-t="skip">Sair</button><button data-t="prev">Voltar</button><button data-t="next">Próximo</button></nav></div></div>';
    box.onclick = e => {
      e.stopPropagation();
      const t = e.target.dataset.t;
      if (t === 'skip') close();
      if (t === 'prev') go(i-1);
      if (t === 'next') go(i+1);
    };
    document.body.append(box);
    addEventListener('resize', place);
    addEventListener('keydown', keys, true);
    go(0);
    box.querySelector('[data-t=next]').focus();
  }
  const item = document.createElement('button');
  item.textContent = 'Tour guiado';
  item.onclick = () => { document.querySelector('#mainMenu').classList.remove('open'); start(); };
  document.querySelector('#mainMenu').append(item);
  if (new URLSearchParams(location.search).has('startTour')) start();
})();
