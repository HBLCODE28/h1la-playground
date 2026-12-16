(() => {
  'use strict';
  const projects = Array.isArray(window.PROJECTS) ? window.PROJECTS : [];
  const stage = document.getElementById('playground');
  const layer = document.getElementById('blobs-layer');
  const list = document.getElementById('projects-list');
  const overlay = document.getElementById('project-overlay');
  const bg = document.getElementById('overlay-blob');
  const inner = document.getElementById('overlay-inner');
  const closeButton = document.getElementById('overlay-close');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const shapes = [];
  const colors = ['#D88180', '#CAD182', '#F7B1B0', '#FEEAC7', '#C9A17C'];
  const radii = [
    '52% 48% 39% 61% / 53% 35% 65% 47%',
    '39% 61% 54% 46% / 61% 43% 57% 39%',
    '58% 42% 62% 38% / 44% 55% 45% 56%',
    '46% 54% 36% 64% / 63% 42% 58% 37%',
    '61% 39% 47% 53% / 52% 62% 38% 48%'
  ];
  let active = null, lastFocus = null, closing = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isSafeUrl = value => {
    try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol); }
    catch { return false; }
  };
  const escapeAttr = value => String(value).replace(/[&"'<>]/g, c => ({'&':'&amp;','"':'&quot;',"'":'&#39;','<':'&lt;','>':'&gt;'}[c]));

  // Tabler Icons names are sourced from project.icon or fixed UI controls.
  // Only lowercase, hyphenated names are accepted before class creation.
  function makeIcon(name) {
    const icon = document.createElement('i');
    const safeName = /^[a-z0-9-]+$/.test(name) ? name : 'sparkles';
    icon.className = `ti ti-${safeName}`;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function addAboutCatAnimation() {
    const blob = document.querySelector('.about-blob');
    if (!blob || blob.querySelector('.about-cat-animation')) return;
    blob.querySelector('.about-cat-icon')?.classList.add('about-cat-source');
    const animation = document.createElement('span');
    animation.className = 'about-cat-animation';
    animation.setAttribute('aria-hidden', 'true');
    // Keep the cat's face and body still; animate only the separate tail layer.
    [
      ['assets/images/cat-body.png', 'about-cat-body'],
      ['assets/images/cat-tail.png', 'about-cat-tail']
    ].forEach(([src, className]) => {
      const image = document.createElement('img');
      image.className = className;
      image.src = `${src}?v=20261107-tail`;
      image.alt = '';
      animation.append(image);
    });
    blob.append(animation);
  }

  function blobTextColor(color) {
    const hex = String(color).match(/^#([\da-f]{6})$/i)?.[1];
    if (!hex) return '#33291f';
    const channels = hex.match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    const darkLuminance = .023;
    const darkContrast = (Math.max(luminance, darkLuminance) + .05) / (Math.min(luminance, darkLuminance) + .05);
    const lightContrast = 1.05 / (luminance + .05);
    return lightContrast > darkContrast ? '#fff' : '#33291f';
  }

  function updateBlobTextColors() {
    shapes.forEach(({el}) => {
      const backgroundColor = getComputedStyle(el).backgroundColor;
      const values = backgroundColor.match(/\d+(?:\.\d+)?/g)?.slice(0, 3).map(Number);
      const channels = backgroundColor.startsWith('color(') ? values : values?.map(value => value / 255);
      if (!channels || channels.length !== 3) return;
      const linear = channels.map(value => {
        return value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
      });
      const luminance = linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
      el.style.setProperty('--blob-ink', 1.05 / (luminance + .05) > (luminance + .05) / .05 ? '#fff' : '#000');
    });
  }

  const customCursor = document.getElementById('custom-cursor');
  const customCursorIcon = customCursor?.querySelector('.cursor-action-icon');
  const fineHoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let customCursorEnabled = false;
  let cursorFrame;
  let cursorTargetX = 0;
  let cursorTargetY = 0;
  let cursorX = 0;
  let cursorY = 0;
  let cursorHasPosition = false;
  let collisionAudioContext;
  let collisionResumePromise;
  let pendingCollisionForces=[];
  let nextCollisionSoundAt=0;

  const cursorIcons = {
    link: 'hand-click',
    button: 'hand-click',
    grab: 'grip-vertical',
    grabbing: 'arrows-move'
  };

  function setCursorMode(target) {
    if (!customCursor || !customCursorIcon) return;
    const element = target instanceof Element ? target : null;
    const blob = element?.closest('.project-blob');
    const mode = blob ? (blob.dataset.dragging === 'true' ? 'grabbing' : 'grab') :
      element?.closest('a[href]') ? 'link' :
      element?.closest('button') ? 'button' : 'default';
    customCursor.dataset.mode = mode;
    customCursor.dataset.interactive = String(mode !== 'default');
    if (mode !== 'default') customCursorIcon.className = `cursor-action-icon ti ti-${cursorIcons[mode]}`;
  }

  function paintCursor() {
    cursorFrame = undefined;
    cursorX += (cursorTargetX - cursorX) * .24;
    cursorY += (cursorTargetY - cursorY) * .24;
    customCursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) translate(-50%, -50%)`;
    if (Math.abs(cursorTargetX - cursorX) > .15 || Math.abs(cursorTargetY - cursorY) > .15) {
      cursorFrame = requestAnimationFrame(paintCursor);
    } else {
      cursorX = cursorTargetX;
      cursorY = cursorTargetY;
      customCursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) translate(-50%, -50%)`;
    }
  }

  function updateCursorAvailability() {
    customCursorEnabled = Boolean(customCursor && fineHoverPointer.matches && !reduceMotion.matches);
    document.body.classList.toggle('has-custom-cursor', customCursorEnabled);
    if (!customCursorEnabled) {
      customCursor?.setAttribute('data-visible', 'false');
      customCursor?.removeAttribute('data-pressed');
      cancelAnimationFrame(cursorFrame);
      cursorFrame = undefined;
      cursorHasPosition = false;
    }
  }

  if (customCursor) {
    updateCursorAvailability();
    fineHoverPointer.addEventListener('change', updateCursorAvailability);
    reduceMotion.addEventListener('change', updateCursorAvailability);

    document.addEventListener('pointermove', event => {
      if (!customCursorEnabled || event.pointerType !== 'mouse') return;
      cursorTargetX = event.clientX;
      cursorTargetY = event.clientY;
      if (!cursorHasPosition) {
        cursorX = cursorTargetX;
        cursorY = cursorTargetY;
        cursorHasPosition = true;
      }
      customCursor.setAttribute('data-visible', 'true');
      setCursorMode(event.target);
      if (!cursorFrame) cursorFrame = requestAnimationFrame(paintCursor);
    }, {passive: true});
    document.addEventListener('pointerdown', event => {
      if (customCursorEnabled && event.pointerType === 'mouse' && event.button === 0) customCursor.dataset.pressed = 'true';
    }, true);
    document.addEventListener('pointerup', event => {
      if (event.pointerType === 'mouse') customCursor.removeAttribute('data-pressed');
    }, true);
    document.addEventListener('pointercancel', () => customCursor.removeAttribute('data-pressed'), true);
    document.addEventListener('mouseout', event => {
      if (!event.relatedTarget) customCursor.setAttribute('data-visible', 'false');
    });
    window.addEventListener('blur', () => customCursor.setAttribute('data-visible', 'false'));
  }

  addAboutCatAnimation();


  function setupStage() {
    const w = stage.clientWidth;
    const cols = Math.max(1, Math.floor(w / (w < 550 ? 200 : 260)));
    const rows = Math.ceil(projects.length / cols);
    const rowHeight = w < 550 ? 205 : 250;
    const height = Math.max(w < 550 ? 380 : 580, rows * rowHeight + (w < 550 ? 95 : 150));
    stage.style.height = `${height}px`;
    return {w, h: height, cols, rowHeight};
  }

  function positionShapes() {
    const {w, h, cols, rowHeight} = setupStage();
    shapes.forEach((s, i) => {
      const row = Math.floor(i / cols), col = i % cols;
      const itemsThisRow = Math.min(cols, projects.length - row * cols);
      const cellWidth = w / itemsThisRow;
      const stagger = (i % 3 - 1) * Math.min(35, w * .04);
      s.size = w < 550 ? Math.min(180, Math.max(108, cellWidth * .66)) : Math.min(220, Math.max(145, cellWidth * .72));
      s.x = clamp((col + .5) * cellWidth - s.size / 2 + stagger, 12, w - s.size - 12);
      s.y = clamp((w < 550 ? 55 : 78) + row * rowHeight + (i % 2) * 24, 12, h - s.size - 12);
      s.baseX = s.x; s.baseY = s.y;
      s.el.style.setProperty('--size', `${s.size}px`);
      s.el.style.setProperty('--x', `${s.x}px`);
      s.el.style.setProperty('--y', `${s.y}px`);
    });
  }

  function addShape(project, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'project-blob';
    button.setAttribute('aria-label', `פתיחת הפרויקט ${project.title}`);
    const blobColor = project.color || colors[index % colors.length];
    button.style.setProperty('--blob-color', blobColor);
    button.style.setProperty('--blob-ink', blobTextColor(blobColor));
    button.style.setProperty('--radius', radii[index % radii.length]);
    button.style.setProperty('--rotate', `${(index % 5 - 2) * 5}deg`);
    const symbol = document.createElement('span');symbol.className = 'blob-symbol';symbol.setAttribute('aria-hidden','true');symbol.append(makeIcon(project.icon || 'sparkles'));
    const title = document.createElement('span');title.className = 'blob-title';title.textContent = project.title || 'פרויקט';
    const subtitle = document.createElement('span');subtitle.className = 'blob-subtitle';subtitle.textContent = project.subtitle || '';
    const open = document.createElement('span');open.className = 'blob-open';open.append(document.createTextNode('לגלות'), makeIcon('arrow-up-right'));
    button.append(symbol,title,subtitle,open); layer.append(button);
    const state = {el:button,project,x:0,y:0,baseX:0,baseY:0,size:0,vx:0,vy:0,dragging:false,hold:false,collisions:new Map()};
    shapes.push(state);
    let drag = null, dragFrame = 0;
    const paintDrag = () => {
      dragFrame = 0;
      if (!drag || !drag.moved) return;
      state.vx = (drag.nextX - state.x) * .4;state.vy = (drag.nextY - state.y) * .4;
      state.x = drag.nextX;state.y = drag.nextY;
      updateShape(state);
      if (!reduceMotion.matches) repelNearbyShapes(state);
    };
    button.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || active) return;
      drag = {id:e.pointerId,startX:e.clientX,startY:e.clientY,x:state.x,y:state.y,nextX:state.x,nextY:state.y,moved:false,t:performance.now()};
      button.setPointerCapture(e.pointerId);state.hold=true;state.collisions.clear();prepareCollisionSound();
    });
    button.addEventListener('pointermove',e=>{
      if (!drag || e.pointerId !== drag.id) return;
      const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
      if(Math.hypot(dx,dy)>7)drag.moved=true;
      if(!drag.moved)return;
      e.preventDefault();
      state.dragging=true;button.dataset.dragging='true';
      const rect=stage.getBoundingClientRect();
      const nx=clamp(drag.x+dx,0,rect.width-state.size),ny=clamp(drag.y+dy,0,rect.height-state.size);
      drag.nextX=nx;drag.nextY=ny;
      if(!dragFrame)dragFrame=requestAnimationFrame(paintDrag);
    });
    const finish = e => {
      if(!drag || e.pointerId!==drag.id)return;
      if(dragFrame){cancelAnimationFrame(dragFrame);paintDrag();}
      const moved=drag.moved;
      drag=null;state.dragging=false;state.hold=false;state.collisions.clear();delete button.dataset.dragging;
      if(!moved && e.type==='pointerup'){button.dataset.justClicked='true';openProject(project,button);}
    };
    button.addEventListener('pointerup',finish);
    button.addEventListener('pointercancel',finish);
    button.addEventListener('lostpointercapture',finish);
    button.addEventListener('click',()=>{if(button.dataset.justClicked){delete button.dataset.justClicked;return;}openProject(project,button);});
    const item=document.createElement('button');item.type='button';item.append(document.createTextNode(project.title || 'פרויקט'), makeIcon('arrow-up-right'));item.addEventListener('click',()=>openProject(project,button));list.append(item);
  }
  function updateShape(s){s.el.style.setProperty('--x',`${s.x}px`);s.el.style.setProperty('--y',`${s.y}px`);}

  function prepareCollisionSound(){
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return null;
    try{
      collisionAudioContext??=new AudioContextClass();
      if(collisionAudioContext.state!=='running'&&!collisionResumePromise){
        collisionResumePromise=collisionAudioContext.resume()
          .catch(()=>null)
          .then(()=>{
            collisionResumePromise=null;
            if(collisionAudioContext?.state==='running'&&pendingCollisionForces.length){
              const queuedForces=pendingCollisionForces;
              pendingCollisionForces=[];
              queuedForces.forEach(force=>playCollisionTone(collisionAudioContext,force));
            }
          });
      }
      return collisionAudioContext;
    }catch{return null;}
  }

  function playCollisionTone(context,force){
    try{
      const oscillator=context.createOscillator(),gain=context.createGain();
      const volume=.055+Math.min(force,42)/42*.045;
      const startAt=Math.max(context.currentTime,nextCollisionSoundAt);
      nextCollisionSoundAt=startAt+.06;
      oscillator.type='triangle';
      oscillator.frequency.setValueAtTime(300+Math.min(force,42)*3,startAt);
      gain.gain.setValueAtTime(.0001,startAt);
      gain.gain.exponentialRampToValueAtTime(volume,startAt+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,startAt+.16);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(startAt);oscillator.stop(startAt+.17);
    }catch{}
  }

  function playCollisionSound(force){
    const context=prepareCollisionSound();
    if(!context)return;
    if(context.state!=='running'){
      pendingCollisionForces.push(force);
      return;
    }
    playCollisionTone(context,force);
  }

  function repelNearbyShapes(dragged){
    const w=stage.clientWidth,h=stage.clientHeight;
    const collisionNow=performance.now();
    const dragCenterX=dragged.x+dragged.size/2,dragCenterY=dragged.y+dragged.size/2;
    shapes.forEach(other=>{
      if(other===dragged||other.hold)return;
      const dx=(other.x+other.size/2)-dragCenterX,dy=(other.y+other.size/2)-dragCenterY;
      const distance=Math.hypot(dx,dy);
      const minDistance=(dragged.size+other.size)*.43;
      if(distance>=minDistance){dragged.collisions.delete(other);return;}
      const dirX=distance?dx/distance:1,dirY=distance?dy/distance:0;
      const push=Math.min(minDistance-distance,42)*.78;
      const previousCollision=dragged.collisions.get(other);
      if(previousCollision==null||collisionNow-previousCollision>=90){
        dragged.collisions.set(other,collisionNow);
        playCollisionSound(push);
      }
      other.x=clamp(other.x+dirX*push,0,w-other.size);
      other.y=clamp(other.y+dirY*push,0,h-other.size);
      other.vx+=dirX*push*.18;other.vy+=dirY*push*.18;
      updateShape(other);
    });
  }

  function physics(){
    if(!reduceMotion.matches && !active){
      const w=stage.clientWidth,h=stage.clientHeight,t=performance.now()/1000;
      shapes.forEach((s,i)=>{
        if(s.hold)return;
        const dx=(s.baseX+Math.sin(t*.45+i*1.9)*17)-s.x;
        const dy=(s.baseY+Math.cos(t*.5+i*2.2)*15)-s.y;
        s.vx=(s.vx+dx*.003)*.95;s.vy=(s.vy+dy*.003)*.95;
        s.x=clamp(s.x+s.vx,0,w-s.size);s.y=clamp(s.y+s.vy,0,h-s.size);
        updateShape(s);
      });
    }
    requestAnimationFrame(physics);
  }

  function makeLink(label, url, iconName = 'arrow-up-right'){
    if(!isSafeUrl(url))return;
    const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    a.append(document.createTextNode(label), makeIcon(iconName));
    document.getElementById('overlay-links').append(a);
  }
  function openProject(project, trigger){
    if(active||closing)return;
    active={project,trigger};lastFocus=document.activeElement;
    const overlayTitle=document.getElementById('overlay-title');
    overlayTitle.textContent=project.title||'';
    overlayTitle.classList.toggle('overlay-title-compact',project.id==='dpsac');
    document.getElementById('overlay-description').textContent=project.description||'';
    const tags=document.getElementById('overlay-tags');tags.replaceChildren();
    (project.technologies||[]).forEach(tag=>{const span=document.createElement('span');span.textContent=tag;tags.append(span);});
    document.getElementById('overlay-links').replaceChildren();
    makeLink('לצפייה באתר',project.website,'external-link');makeLink('פתיחת המחקר',project.research,'book-2');makeLink('GitHub',project.github,'brand-github');
    const overlayColor = project.color || colors[0];
    overlay.style.setProperty('--overlay-color', overlayColor);
    overlay.style.setProperty('--overlay-ink', blobTextColor(overlayColor));
    overlay.classList.add('is-visible');overlay.setAttribute('aria-hidden','false');document.body.classList.add('is-overlay-open');
    const rect=trigger.getBoundingClientRect();
    const start={left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`,borderRadius:getComputedStyle(trigger).borderRadius};
    const end={left:'0px',top:'0px',width:`${inner.clientWidth}px`,height:`${inner.clientHeight}px`,borderRadius:'0px'};
    bg.style.opacity='1';
    if(reduceMotion.matches){Object.assign(bg.style,end);inner.style.opacity='1';}
    else{
      bg.animate([start,end],{duration:730,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
      inner.animate([{opacity:0,transform:'translateY(23px)'},{opacity:1,transform:'translateY(0)'}],{duration:380,delay:380,easing:'ease-out',fill:'forwards'});
    }
    setTimeout(()=>{inner.style.opacity='1';closeButton.focus({preventScroll:true});},reduceMotion.matches?0:710);
  }
  function closeProject(){
    if(!active||closing)return;closing=true;
    const trigger=active.trigger;
    const done=()=>{
      overlay.classList.remove('is-visible');overlay.setAttribute('aria-hidden','true');document.body.classList.remove('is-overlay-open');
      bg.getAnimations().forEach(a=>a.cancel());inner.getAnimations().forEach(a=>a.cancel());
      bg.removeAttribute('style');inner.style.opacity='0';
      active=null;closing=false;
      if(lastFocus&&lastFocus.isConnected)lastFocus.focus();else trigger.focus();
    };
    if(reduceMotion.matches){done();return;}
    const rect=trigger.getBoundingClientRect();
    const to={left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`,borderRadius:getComputedStyle(trigger).borderRadius};
    bg.getAnimations().forEach(a=>a.cancel());inner.getAnimations().forEach(a=>a.cancel());
    bg.animate([{left:'0px',top:'0px',width:'100%',height:'100%',borderRadius:'0px'},to],{duration:490,easing:'cubic-bezier(.65,0,.75,.25)',fill:'forwards'}).onfinish=done;
    inner.animate([{opacity:1},{opacity:0}],{duration:140,fill:'forwards'});
  }
  closeButton.addEventListener('click',closeProject);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeProject();if(e.key==='Tab'&&active){const targets=[closeButton,...inner.querySelectorAll('a[href]')];const first=targets[0],last=targets[targets.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
  document.getElementById('year').textContent=new Date().getFullYear();
  if(!projects.length){layer.innerHTML='<p class="empty-message">עוד מעט יהיו כאן פרויקטים...</p>';}
  else{projects.forEach(addShape);}
  positionShapes();
  window.addEventListener('resize',()=>{if(!active)positionShapes();});
  requestAnimationFrame(physics);

  const themeToggle = document.getElementById('theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const applyTheme = theme => {
    const isDark = theme === 'dark';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    themeMeta?.setAttribute('content', isDark ? '#121212' : '#faf9f5');
    if (!themeToggle) return;
    const label = isDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.querySelector('.sr-only').textContent = label;
    themeToggle.querySelector('.ti').className = `ti ti-${isDark ? 'sun' : 'moon'}`;
    updateBlobTextColors();
  };

  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  themeToggle?.addEventListener('click', () => {
    const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('hila-theme', nextTheme); } catch {}
    applyTheme(nextTheme);
  });

})();
// Hero Typing Animation

function startTypingAnimation() {
    const textElement = document.getElementById("typing-text");
    const cursor = document.querySelector(".typing-cursor");

    if (!textElement || !cursor) return;

    const text = "Hila.";
    const typingSpeed = 180;
    const startDelay = 500;

    let index = 0;

    // Accessibility: skip animation if reduced motion is enabled
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        textElement.innerHTML = 'Hila<span class="typed-dot">.</span>';
        cursor.classList.add("finished");
        return;
    }

    function typeNextCharacter() {
        if (index < text.length) {
            const char = text[index];

            if (char === ".") {
                const dot = document.createElement("span");
                dot.className = "typed-dot";
                dot.textContent = ".";
                textElement.appendChild(dot);
            } else {
                textElement.appendChild(document.createTextNode(char));
            }

            index++;

            setTimeout(typeNextCharacter, typingSpeed);
        } else {
            // Hide cursor after typing finishes
            setTimeout(() => {
                cursor.classList.add("finished");
            }, 1000);
        }
    }

    setTimeout(typeNextCharacter, startDelay);
}

startTypingAnimation();
