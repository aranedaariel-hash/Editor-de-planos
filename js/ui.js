"use strict";
// ----------------------------------------------------------------------------
//  PlanoPro — interacciones de la interfaz (chrome).
//  Independiente del motor (app.js): solo toca cascarón, tema y navegación.
// ----------------------------------------------------------------------------
(function(){
  const app = document.getElementById('app');

  // ---- Tema claro / oscuro ----
  const THEME_KEY = 'plano_theme';
  const saved = localStorage.getItem(THEME_KEY);
  if(saved === 'light' || saved === 'dark') app.setAttribute('data-theme', saved);
  document.getElementById('btnTheme').addEventListener('click', ()=>{
    const next = app.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    app.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
  });

  // ---- Pestañas del panel derecho ----
  const tabs  = [...document.querySelectorAll('.panel-tab')];
  const panes = [...document.querySelectorAll('.tab-pane')];
  function showTab(name){
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    panes.forEach(p => p.classList.toggle('active', p.dataset.pane === name));
  }
  tabs.forEach(t => t.addEventListener('click', ()=> showTab(t.dataset.tab)));

  // ---- Etiqueta de herramienta activa en la barra de estado ----
  const statTool = document.getElementById('statTool');
  function refreshTool(){
    const b = document.querySelector('button.tool.active');
    if(b) statTool.textContent = b.dataset.label || b.textContent.trim() || 'Seleccionar';
  }
  document.addEventListener('click', e=>{
    if(e.target.closest('button.tool')) setTimeout(refreshTool, 0);
  });
  setTimeout(refreshTool, 0);

  // ---- Al seleccionar algo en el plano, saltar a Propiedades ----
  const props = document.getElementById('props');
  function activeToolName(){
    const b = document.querySelector('button.tool.active');
    return b ? b.dataset.tool : null;
  }
  document.getElementById('svg').addEventListener('mousedown', ()=>{
    if(activeToolName() !== 'select') return;
    setTimeout(()=>{
      const hasSelection = props.querySelector('.field, .qty');
      if(hasSelection) showTab('props');
    }, 0);
  });

  // ---- Biblioteca de artefactos: selector de familia + filtrado ----
  const FAMILIES = [
    ['san','Sanitarios'], ['coc','Cocina'], ['ele','Electricidad'],
    ['gas','Gas'], ['agc','Agua/Cloaca'], ['otros','Otros'],
  ];
  const famBox = document.getElementById('libFams');
  const symBox = document.getElementById('symbolTools');
  function buildLibraryFamilies(){
    if(!famBox || !symBox) return;
    const btns = [...symBox.querySelectorAll('.tool')];
    const present = new Set(btns.map(b => b.dataset.fam || 'otros'));
    const fams = FAMILIES.filter(([k]) => present.has(k));
    if(!fams.length) return;
    famBox.innerHTML = '';
    fams.forEach(([k,label], i)=>{
      const b = document.createElement('button');
      b.className = 'lib-fam' + (i===0 ? ' active' : '');
      b.dataset.fam = k; b.textContent = label;
      b.addEventListener('click', ()=> selectFamily(k));
      famBox.appendChild(b);
    });
    selectFamily(fams[0][0]);
  }
  function selectFamily(fam){
    [...famBox.querySelectorAll('.lib-fam')].forEach(b => b.classList.toggle('active', b.dataset.fam === fam));
    [...symBox.querySelectorAll('.tool')].forEach(b =>{
      b.style.display = (b.dataset.fam || 'otros') === fam ? '' : 'none';
    });
  }
  window.buildLibraryFamilies = buildLibraryFamilies;
  buildLibraryFamilies();

  // ---- Colapsar / expandir la biblioteca ----
  const LIB_KEY = 'plano_lib_collapsed';
  const library = document.getElementById('library');
  function setCollapsed(on){
    library.classList.toggle('collapsed', on);
    localStorage.setItem(LIB_KEY, on ? '1' : '0');
  }
  if(localStorage.getItem(LIB_KEY) === '1') library.classList.add('collapsed');
  document.getElementById('libCollapse').addEventListener('click', ()=> setCollapsed(true));
  document.getElementById('libReopen').addEventListener('click', ()=> setCollapsed(false));
})();
