(function () {
  'use strict';
  var play = document.getElementById('play'), title = document.getElementById('title');
  var pause = document.getElementById('pause'), sound = document.getElementById('sound');
  var record = document.getElementById('record'), hint = document.getElementById('hint');
  var canvas = document.querySelector('canvas'), c = canvas.getContext('2d', {alpha:false});
  var worlds = new Image(), cast = new Image(), loaded = 0, queued = false, failed = false;
  var poppy = new Image();
  var state = 'title', paused = false, last = 0, clock = 0, t = 0, speed, round, lives, score, streak, best = 0;
  var games = [], bosses = [], deck = [], finals = [], game, g, won, particles = [];
  var pi = Math.PI, tau = pi*2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  var ink = '#091c48', gold = '#ffdc31', mint = '#55ffbb', red = '#ff4561', white = '#fff';
  var audio, muted = false, padHeld = false, lastSource = '', lastPress = -1000;
  try { best = +localStorage.getItem('poppyArcadeBest') || 0; } catch(e) {}
  record.textContent = best;
  function ready() { if (++loaded === 3 && queued) start(); }
  function missing() { failed = true; hint.textContent = 'Art unavailable • Click to reload'; }
  worlds.onload = cast.onload = ready;
  worlds.onerror = cast.onerror = poppy.onerror = missing;
  poppy.onload = function(){
    // Rasterise the vector poses just once, even on software-only web views.
    var sheet=document.createElement('canvas');
    sheet.width=800;sheet.height=900;
    sheet.getContext('2d').drawImage(poppy,0,0);
    poppy=sheet;
    ready();
  };
  poppy.src = 'art/poppy.svg';
  worlds.src = 'art/worlds.jpg';
  cast.src = 'art/cast.png';

  function unlock() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!audio && AC) audio = new AC();
      if (audio && audio.state === 'suspended') audio.resume();
    } catch(e) { audio = null; }
  }
  function tone(hz, duration, delay, volume) {
    if (!audio || muted || audio.state !== 'running') return;
    var o = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + (delay || 0);
    o.type = 'triangle';
    o.frequency.value = hz;
    gain.gain.setValueAtTime(.001,at);
    gain.gain.linearRampToValueAtTime(volume||.115,at+.008);
    gain.gain.exponentialRampToValueAtTime(.001,at+duration);
    o.connect(gain);
    gain.connect(audio.destination);
    o.onended = function () { o.disconnect(); gain.disconnect(); };
    o.start(at);
    o.stop(at+duration);
  }
  function chord(notes) {
    for (var i=0; i<notes.length; i++) tone(notes[i],.23,i*.09);
  }
  // Short scene-specific phrases follow game time, so pausing can't queue a backlog.
  var tunes=[
    [262,330,392,523,494,392,330,294],
    [220,330,440,523,494,440,330,392],
    [294,440,587,659,587,440,392,330],
    [196,294,392,466,587,466,392,349]
  ];
  function music(){
    var beat=Math.floor(t/(game.boss ? .205:.2475));
    if(g.beat===beat)return;
    g.beat=beat;
    var tune=tunes[game.scene];
    tone(tune[beat%8],.18,0,.036);
    if(beat%2===0)tone(tune[0]/2,.21,0,.064);
  }

  // Poppy's four poses, arcade props, and the close-up used at dinner.
  var bounds = [[10,8,380,290],[453,0,300,299],[12,301,376,295],[415,302,368,283],
    [40,313,224,314],[302,336,313,277],[625,362,315,249],[965,346,262,264],
    [15,647,282,271],[304,639,321,286],[622,637,316,293],[950,639,291,282],
    [1,995,314,228],[322,968,293,263],[624,948,314,295],[2,601,396,298]];
  function sprite(id,x,y,size,angle,flip) {
    var dog=id<4 || id===15;
    var b=bounds[id], k=dog?1:1000/1254, w=size*b[2]/Math.max(b[2],b[3]), h=size*b[3]/Math.max(b[2],b[3]);
    if (angle || flip) {
      c.save(); c.translate(x,y); c.rotate(angle||0);
      if (flip) c.scale(-1,1);
      x=y=0;
    }
    c.drawImage(dog?poppy:cast,b[0]*k,b[1]*k,b[2]*k,b[3]*k,x-w/2,y-h/2,w,h);
    if (angle || flip) c.restore();
  }
  function box(x,y,w,h,color,r) {
    c.fillStyle=color;
    if (!r) { c.fillRect(x,y,w,h); return; }
    r=Math.min(w/2,h/2,r);
    c.beginPath(); c.moveTo(x+r,y);
    c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.fill();
  }
  function oval(x,y,w,h,color) {
    c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,h,0,0,tau); c.fill();
  }
  function ring(x,y,r,color,width) {
    c.beginPath(); c.arc(x,y,r,0,tau); c.lineWidth=width; c.strokeStyle=color; c.stroke();
  }
  function path(points,color,width) {
    c.beginPath(); c.moveTo(points[0],points[1]);
    for(var i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
    if(width) { c.strokeStyle=color; c.lineWidth=width; c.stroke(); }
    else { c.fillStyle=color; c.fill(); }
  }
  function label(str,x,y,size,color) {
    c.font=size+'px Lilita, Arial, sans-serif';
    c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round';
    c.lineWidth=Math.max(6,size*.15); c.strokeStyle=ink;
    c.strokeText(str,x,y+3); c.strokeText(str,x,y);
    c.fillStyle=color||white; c.fillText(str,x,y);
  }
  function clamp(n,a,b) {return Math.max(a,Math.min(b,n));}
  function random(n) {return Math.floor(Math.random()*n);}
  function burst(x,y) {
    for(var i=0;i<16;i++) {
      var a=tau*i/16, v=150+random(320);
      particles.push({x:x,y:y,u:cos(a)*v,v:sin(a)*v-125,life:.65,color:[mint,white,gold,red][i%4]});
    }
  }
  function meter(x,y,w,value,color) {
    box(x-5,y-5,w+10,32,ink,15);
    box(x,y,w,22,'#3a5181',11);
    if(value>0) box(x,y,w*Math.min(value,1),22,color,11);
  }
  function add(name,help,scene,duration,init,press,update,draw,boss) {
    (boss?bosses:games).push({name:name,help:help,scene:scene,duration:duration,
      init:init,press:press,update:update,draw:draw,boss:boss});
  }
  function pick(pool,bag) {
    if (!bag.length) {
      for (var i=0;i<pool.length;i++) bag.push(pool[i]);
    }
    // Prefer a change of scenery without repeating a game until the bag runs out.
    var ix=random(bag.length);
    for(var j=0;game && j<bag.length && bag[ix].scene===game.scene;j++) ix=(ix+1)%bag.length;
    return bag.splice(ix,1)[0];
  }
  function start() {
    if (failed) { location.reload(); return; }
    if (loaded<3) { queued=true; hint.textContent='Loading…'; return; }
    play.parentNode.className='';
    title.hidden=true; canvas.hidden=false;
    round=score=streak=0; lives=3; deck.length=finals.length=0;
    next();
  }
  function next() {
    round++;
    speed=1+Math.min(5,Math.floor((round-1)/5))*.08;
    game=round%5 ? pick(games,deck) : pick(bosses,finals);
    g={}; t=clock=0; particles.length=0; game.init();
    state='brief'; pause.hidden=false;
    play.setAttribute('aria-label',game.name+'. '+game.help);
    chord(game.boss?[220,330,440,660]:[440,660]);
  }
  function finish(ok) {
    if(state!=='live') return;
    won=ok; state='result'; clock=0;
    if(ok) {
      streak++;
      g.points=(game.boss?300:100)+Math.min(10,streak-1)*10;
      score+=g.points;
      if(game.boss && lives<3) lives++;
      if(score>best) {
        best=score; record.textContent=best;
        try {localStorage.setItem('poppyArcadeBest',best);} catch(e) {}
      }
      burst(450,340); burst(830,340); chord([523,659,784,1047]);
    } else {
      lives--; streak=0; chord([294,220,147]);
    }
  }
  function intermission() {
    state=lives?'clear':'over'; pause.hidden=true; clock=0;
    play.setAttribute('aria-label',lives?'Tour complete. Continue endless mode':'Game over. Play again');
    if(lives) chord([392,523,659,784,1047]);
  }
  function setPause(value) {
    if (state==='title'||state==='clear'||state==='over') return;
    paused=value; last=0; pause.hidden=value;
    if(value) render();
    play.focus();
  }
  function act(source) {
    var now=performance.now();
    // Webviews can report one Cross press as both a pad edge and a UI activation.
    if (source!==lastSource && now-lastPress<115) return;
    lastPress=now; lastSource=source;
    unlock();
    if(paused) setPause(false);
    else if(state==='title') start();
    else if(state==='live') game.press();
    else if(state==='clear' && clock>.35) next();
    else if(state==='over' && clock>.35) start();
  }
  var direct=false;
  play.addEventListener(window.PointerEvent?'pointerdown':'mousedown',function(e){
    if(e.button!==0 || e.isPrimary===false) return;
    direct=true; act('pointer');
  });
  play.addEventListener('click',function(e){
    if(!direct) act('click');
    direct=false;
  });
  play.addEventListener('pointercancel',function(){direct=false;});
  window.addEventListener('pointerup',function(e){if(e.target!==play)direct=false;});
  sound.onclick=function(){
    muted=!muted; unlock();
    document.getElementById('waves').setAttribute('d',muted?'M21 11L30 21M30 11L21 21':'M21 11Q26 16 21 21M25 6Q35 16 25 26');
    sound.setAttribute('aria-label',muted?'Unmute':'Mute');
    play.focus(); tone(660,.1);
  };
  pause.onclick=function(){setPause(true);};
  window.addEventListener('keydown',function(e){
    var k=e.keyCode;
    if(k===77 && !e.repeat) sound.click();
    if((k===80||k===27) && !e.repeat) setPause(!paused);
    if(k===82 && state==='over') {state='title'; play.parentNode.className='home'; canvas.hidden=true; title.hidden=false; hint.textContent='Click, tap or press Space';}
    if(k===13||k===32||k===38||k===87||e.key==='Enter'||e.key==='Accept'||e.code==='GamepadA') {
      if((e.target===sound||e.target===pause) && (k===13||k===32)) return;
      e.preventDefault(); if(!e.repeat) act('key');
    }
  });
  window.addEventListener('blur',function(){direct=false; setPause(true);});
  document.addEventListener('visibilitychange',function(){if(document.hidden) setPause(true);});
  var readPads=navigator.getGamepads||navigator.webkitGetGamepads;
  function poll() {
    if(!readPads || document.hidden) return;
    var down=false;
    try {
      var pads=readPads.call(navigator);
      for(var i=0;pads && i<pads.length;i++) {
        if(!pads[i]) continue;
        var b=pads[i].buttons[0];
        if(b && (b.pressed || b.value>.5 || b===1)) down=true;
      }
    } catch(e) {readPads=null;}
    if(down&&!padHeld && document.activeElement!==pause && document.activeElement!==sound) act('pad');
    padHeld=down;
  }

  // Garden platformer. The feet and the deer share a ground plane.
  function deerX(i) {return 260+(1.75+1.85*i-t)*470;}
  add('JUMP!', 'Jump over both deer',0,4.4,
    function(){g.air=0;},
    function(){if(!g.air){g.air=1; tone(480,.14);}},
    function(dt){
      g.air=Math.max(0,g.air-dt);
      g.height=1000*g.air*(1-g.air);
      for(var i=0;i<2;i++) if(abs(deerX(i)-260)<83 && g.height<117) return finish(false);
      if(t>4.06) finish(true);
    },
    function(){
      oval(260,575,76,12,'#213c4a66');
      sprite(0,260,520-(g.height||0)+5*sin(24*t),159,g.air?(0.5-g.air)*.74:0);
      for(var i=0;i<2;i++){
        var x=deerX(i);
        oval(x,575,49,9,'#213c4a66'); sprite(4,x,500+3*sin(9*t),165,0,true);
      }
    });

  add('DIVE!', 'Tap to swim up • Stay between the fish',2,5,
    function(){g.y=345;g.v=0;},
    function(){g.v=-330;tone(550,.07);},
    function(dt){
      g.v+=750*dt; g.y+=g.v*dt;
      if(g.y<125||g.y>610) return finish(false);
      for(var i=0;i<3;i++) if(abs(fishX(i)-280)<84 && abs(g.y-fishY(i))>109) return finish(false);
      if(t>4.8) finish(true);
    },
    function(){
      for(var i=0;i<3;i++){
        var x=fishX(i),y=fishY(i);
        for(var j=-2;j<=2;j++) if(j) sprite(9,x,y+Math.sign(j)*(166+112*(abs(j)-1)),127,.09*sin(t*5+i),true);
      }
      path([0,102,1280,102],red,6); path([0,637,1280,637],red,6);
      sprite(3,280,g.y,139,clamp(g.v/900,-.35,.35));
    });
  function fishX(i){return 280+(1.45+i*1.42-t)*465;}
  function fishY(i){return i===1?428:306;}

  function beeX(){return 640+487*sin(t*2.35-pi/2);}
  add('SNAP!', 'Photograph the bee inside the frame',0,4,
    function(){g.center=495+random(291);},
    function(){finish(abs(beeX()-g.center)<138);},function(){},
    function(){
      var x=g.center,y=350;
      sprite(5,beeX(),350+52*sin(t*4),172,sin(12*t)*.16,cos(t*2.35)<0);
      var col=abs(beeX()-x)<138?mint:white;
      for(var i=-1;i<=1;i+=2) for(var j=-1;j<=1;j+=2){
        var p=[x+i*90,y+j*143,x+i*161,y+j*143,x+i*161,y+j*72];
        path(p,ink,20); path(p,col,10);
      }
      label('+',x,y,40,col);
      box(501,549,278,54,ink,24); label('AUTO FOCUS',640,576,29,col);
    });

  // The bowl changes only on a bite. Reuse its small canvas across rounds.
  var bowl, remaining;
  function dinner(portions){
    if(!bowl){
      bowl=document.createElement('canvas');
      bowl.width=480;bowl.height=220;
    }
    if(remaining!==portions){
      var screen=c;
      c=bowl.getContext('2d');
      try {
        c.setTransform(1,0,0,1,-400,-350);
        c.clearRect(400,350,480,220);
        drawBowl(portions);
        remaining=portions;
      } finally { c=screen; }
    }
    c.drawImage(bowl,400,350);
  }
  function drawBowl(portions){
    oval(640,537,227,26,'#1a223c66');
    c.beginPath();
    c.moveTo(474,425);c.lineTo(806,425);c.lineTo(849,513);
    c.bezierCurveTo(874,563,406,563,431,513);c.closePath();
    c.fillStyle='#f34c39';c.fill();c.strokeStyle=ink;c.lineWidth=9;c.stroke();
    oval(640,426,177,53,ink);oval(640,426,169,45,'#fff4df');
    oval(640,426,151,35,'#c19872');
    // Scatter kibble in a spiral, then top it with fine shreds of chicken.
    for(var i=0;i<portions*4;i++){
      var r=Math.sqrt(i/44), a=i*2.4;
      var x=640+135*r*cos(a),y=423+26*r*sin(a)-portions*3*(1-r);
      oval(x,y,17,14,'#522814');
      oval(x,y-4,14,10,i%2?'#bc7137':'#945029');
    }
    c.lineCap='round';
    for(i=0;i<portions*2;i++){
      x=640+104*Math.sqrt(i/22)*sin(i*2.4);
      y=412+cos(i*2.4)*15-portions*2;
      path([x-16,y+8,x,y,x+17,y+(i%3-1)*10],i%2?'#ffda96':'#fff1cb',6);
    }
    oval(640,522,15,10,white);
    for(i=-1;i<=1;i++) oval(640+i*17,500+7*abs(i),6,7,white);
  }
  add('CHOMP!', 'Tap fast! Kibble with grated chicken',0,4,
    function(){g.bites=0;g.bite=-1;},
    function(){
      tone(350+g.bites*44,.105);
      g.bite=t; if(++g.bites===11) finish(true);
    },function(){},
    function(){
      var dip=sin(pi*Math.min(1,(t-g.bite)/.21));
      if(g.bites===11)dip=0;
      sprite(15,640,268+55*dip,388,.06*sin(t*6));
      dinner(11-g.bites);
      meter(390,604,500,g.bites/11,gold);
      label(g.bites+' / 11',640,576,36);
    });

  // Count out the answer with one press per object.
  add('COUNT!', 'Tap once per star • Then wait',3,4.7,
    function(){g.count=3+random(5);g.answer=0;},
    function(){g.answer++;tone(350+g.answer*63,.09);if(g.answer>g.count)finish(false);},
    function(){if(t>=4.6)finish(g.count===g.answer);},
    function(){
      for(var i=0;i<9;i++){
        var a=t*.32+i*tau/9;
        sprite(i<g.count?8:11,640+399*cos(a),365+192*sin(a),111,.15*sin(4*a));
      }
      label(g.answer,640,371,131,gold);
    });

  add('LAUNCH!', 'Wait for green • Then tap once',1,4.7,
    function(){g.go=1.2+Math.random()*2;},
    function(){finish(t>=g.go);},
    function(){if(t>g.go+1.02)finish(false);},
    function(){
      box(415,152,450,158,ink,66);
      for(var i=0;i<3;i++){
        var on=i===2?t>=g.go:t<g.go;
        oval(499+i*141,231,61,61,on?(i===2?mint:red):'#273966');
        if(on) oval(485+i*141,210,24,12,'#ffffff88');
      }
      label(t>=g.go?'GO!':'WAIT',640,363,72,t>=g.go?mint:gold);
      sprite(12,640,520+sin(t*45)*3,310);
    });

  // Switch the rail the moment a gap opens.
  add('FLIP!', 'Switch rails to dodge the rocks',3,5.6,
    function(){g.lane=0;g.y=502;g.pattern=[0,1,random(2),0,1];},
    function(){g.lane=1-g.lane; tone(g.lane?740:490,.11);},
    function(dt){
      g.y+=clamp((g.lane?212:502)-g.y,-2100*dt,2100*dt);
      for(var i=0;i<5;i++) if(abs(rockX(i)-249)<85 && abs(g.y-(g.pattern[i]?212:502))<88) return finish(false);
      if(t>5.34) finish(true);
    },
    function(){
      for(var j=0;j<2;j++){
        var y=j?145:569;
        box(0,y,1280,11,'#ad63ff'); box(0,y+3,1280,4,white);
      }
      for(var i=0;i<5;i++) sprite(11,rockX(i),g.pattern[i]?212:502,122,t+i);
      sprite(2,249,g.y,150,g.lane?-.24:.24);
    });
  function rockX(i){return 249+(1.42+i*.91-t)*520;}

  function orbit(){return g.phase+2.15*t;}
  add('SLING!', 'Launch straight out toward the star',3,5,
    function(){g.phase=pi;g.goal=random(2)*pi+(random(2)?-.36:.36);},
    function(){if(!g.fire){g.fire=t+.001; g.angle=orbit();tone(880,.2);}},
    function(){if(g.fire && t-g.fire>.31)finish(cos(g.angle-g.goal)>.945);},
    function(){
      var a=g.fire?g.angle:orbit(), r=132+(g.fire?(t-g.fire)*940:0);
      ring(640,365,132,'#ffffff88',4);
      sprite(11,640,365,154,t*.23);
      sprite(8,640+429*cos(g.goal),365+429*sin(g.goal),173,.1*sin(t*8));
      c.save(); c.translate(640,365);c.rotate(a);
      for(var i=200;i<435;i+=33) oval(i,0,6,6,white);
      path([260,-21,282,0,260,21],mint,9);
      c.restore();
      sprite(2,640+r*cos(a),365+r*sin(a),113,a+pi/2);
    });

  function blockX(){return 640+387*sin((t-g.since)*2.35-pi/2);}
  add('STACK!', 'Drop three blocks onto the tower',1,6.5,
    function(){g.stack=[640];g.since=0;},
    function(){
      var x=blockX(),n=g.stack.length;
      if(abs(x-g.stack[n-1])>127) return finish(false);
      g.stack.push(x);g.since=t;burst(x,544-78*n);tone(360+n*130,.13);
      if(n===3)finish(true);
    },function(){},
    function(){
      var n=g.stack.length;
      for(var i=0;i<=n;i++){
        var x=i===n?blockX():g.stack[i], y=i===n?205:555-78*i;
        if(i===n && n===4)break;
        if(i===n) box(x-112,y,224,521-78*(n-1)-y,'#ffffff33');
        box(x-121,y-39,242,82,ink,16);
        box(x-114,y-32,228,68,[white,gold,red,mint][i],11);
        box(x-104,y-24,208,8,'#ffffff99',4);
        if(i)label(i,x,y+6,40);
      }
    });

  function reelY(){return 365+134*sin(t*1.34-.65);}
  add('REEL IN!', 'Tap to lift • Keep the pearl in green',2,6,
    function(){g.y=450;g.v=0;g.fill=0;},
    function(){g.v=-365;tone(600,.07);},
    function(dt){
      g.v+=850*dt;g.y=clamp(g.y+g.v*dt,152,570);
      if(abs(reelY()-g.y)<92)g.fill+=dt;
      if(g.fill>=2.55)finish(true);
    },
    function(){
      var y=reelY();
      box(477,115,326,500,'#031c4777',64);
      box(487,y-92,306,184,'#49ffad99',42);
      box(493,y-92,294,7,mint); box(493,y+85,294,7,mint);
      path([640,80,640,g.y],white,4);
      sprite(10,640,g.y,138);
      meter(410,627,460,g.fill/2.55,mint);
    });

  function pulseY(i){return 538+(t-1.45-i*.99)*360;}
  add('ON BEAT!', 'Tap each ball inside the ring',1,5.1,
    function(){g.hits=0;},
    function(){
      if(abs(pulseY(g.hits)-538)>93)return finish(false);
      burst(640,538);tone([440,554,659,880][g.hits],.23);
      if(++g.hits===4)finish(true);
    },
    function(){if(pulseY(g.hits)>636)finish(false);},
    function(){
      box(538,0,204,720,'#091042aa');
      for(var i=0;i<2;i++)box(538+198*i,0,6,720,'#ff83eb');
      ring(640,538,88,ink,21);ring(640,538,88,mint,11);
      for(i=g.hits;i<4;i++)sprite(7,640,pulseY(i),110,t*5);
      label(g.hits+' / 4',902,370,60,gold);
      sprite(1,330,430+13*sin(t*tau),278);
    });

  // One-button memory game. The highlight cycles twice after the reveal.
  function slot(){return Math.floor((t-1.65)/.64)%4;}
  add('REMEMBER!', 'Tap when the frame returns to the bone',2,6.8,
    function(){g.prize=random(4);},
    function(){if(t>=1.65)finish(slot()===g.prize);},function(){},
    function(){
      var reveal=t<1.65;
      for(var i=0;i<4;i++){
        var x=226+276*i;
        box(x-120,222,240,275,!reveal&&slot()===i?gold:ink,36);
        box(x-109,233,218,253,'#16407c',29);
        if(reveal||state==='result')sprite(i===g.prize?6:9,x,362,187);
        else label('?',x,368,125);
      }
      label(reveal?'LOOK!':'CHOOSE!',640,568,56,gold);
    });

  // Rotating prize cube. Project the visible vertical faces, including their contents.
  function angleAt(i){return i*pi/2+t*1.94;}
  add('PRIZE BOX!', 'Tap when the star faces you',3,5,
    function(){g.prize=1+random(3);},
    function(){finish(cos(angleAt(g.prize))>.77);},function(){},
    function(){
      var size=143,center=362+14*sin(t*3);
      for(var i=0;i<4;i++){
        var a=angleAt(i),dx=sin(a),dz=cos(a);
        if(dz<.19)continue;
        var kl=760/(760-size*(dz+dx)),kr=760/(760-size*(dz-dx));
        var xl=640+size*(dx-dz)*kl,xr=640+size*(dx+dz)*kr;
        var face=[xl,center-size*kl,xr,center-size*kr,xr,center+size*kr,xl,center+size*kl,xl,center-size*kl];
        path(face,['#ec5379','#3d74ee','#9440de','#138ba7'][i]); path(face,white,7);
        c.save();c.translate((xl+xr)/2,center);c.scale((xr-xl)/365,1);
        sprite(i===g.prize?8:11,0,0,208);c.restore();
      }
      path([608,600,640,564,672,600],gold);
    });

  add('FETCH!', 'Switch sides to catch three bones',0,5.35,
    function(){g.side=0;g.items=[1,random(2),0];g.hits=0;},
    function(){g.side=1-g.side;tone(580,.09);},
    function(){
      var i=g.hits;
      if(t>=1.7+1.51*i){
        if(g.side!==g.items[i])return finish(false);
        burst(380+520*g.side,460);tone(750,.15);
        if(++g.hits===3)finish(true);
      }
    },
    function(){
      for(var i=0;i<2;i++)oval(380+i*520,569,143,26,'#0c264888');
      sprite(1,380+g.side*520,465,230);
      for(i=g.hits;i<3;i++)sprite(6,380+520*g.items[i],427+(t-1.7-1.51*i)*342,142,t*3);
    });

  // Perspective road. Depth is camera distance, with the player's axle at z = 1.
  function roadX(lane,z){return 640+(lane?179:-179)/z;}
  function roadY(z){return 397+169/z;}
  function road(){
    path([590,397,690,397,1410,720,-130,720],'#171948');
    for(var i=-1;i<=1;i++){
      var x=365*i;
      path([640,397,640+x*2,735],i?'#ff4ba8':'#344791',i?13:4);
      for(var j=0;j<19;j++){
        var z=.51+(j+1-(t*5)%1)*.71;
        var w=(i?31:8)/z;
        box(640+x/z-w,roadY(z),2*w,9/(z*z),i?mint:white);
        if(i){
          var px=640+i*425/z;
          box(px,roadY(z)-162/z,11/z,162/z,'#32deff');
          box(px-15/z,roadY(z)-165/z,42/z,19/z,white,4);
        }
      }
    }
  }
  function hazardZ(i){return 1+(1.85+i*1.18-t)*2.6;}
  add('NIGHT DRIVE!', 'Change lanes to dodge five barriers',1,7.2,
    function(){g.side=0;g.hits=0;g.items=[0,1,random(2),0,1];},
    function(){g.side=1-g.side;tone(300+200*g.side,.1);},
    function(){
      if(hazardZ(g.hits)<=1){
        if(g.side===g.items[g.hits])return finish(false);
        tone(660,.1);
        if(++g.hits===5) finish(true);
      }
    },
    function(){
      road();
      for(var i=4;i>=g.hits;i--){
        var z=hazardZ(i),x=roadX(g.items[i],z),y=roadY(z);
        c.save();c.translate(x,y);c.scale(1/z,1/z);
        box(-148,-122,296,127,ink,12);box(-141,-115,282,111,red,9);
        for(var j=-128;j<100;j+=66)path([j,-20,j+34,-98],white,25);
        c.restore();
      }
      sprite(12,roadX(g.side,1),520+sin(t*36)*2,240);
      label(g.hits+' / 5',640,265,48);
    },true);

  function tunnel(){
    for(var j=0;j<12;j++){
      var r=540/(1+j-(t*2.1)%1);
      if(r<0||r>950)continue;
      var p=[];
      for(var i=0;i<=8;i++){
        var a=i*pi/4+t*.33+1/r*50;
        p.push(640+r*sin(a),373+r*cos(a)*.72);
      }
      path(p,(j+Math.floor(t*2.1))%2?'#9b5cff':'#56bfee',r*.009);
    }
  }
  function gateAngle(i){return g.gates[i]*pi/2;}
  function gateZ(i){return 1+(2.25+1.86*i-t)*1.45;}
  add('WARP GATES!', 'Tap to rotate clockwise into each ring',3,8.6,
    function(){g.pos=0;g.hits=0;g.gates=[1,3,0,2];if(random(2))g.gates=[2,3,1,2];},
    function(){g.pos=(g.pos+1)%4;tone(400+g.pos*130,.09);},
    function(){
      if(gateZ(g.hits)<=1){
        if(g.pos!==g.gates[g.hits])return finish(false);
        burst(640,360);tone(990,.14);
        if(++g.hits===4)finish(true);
      }
    },
    function(){
      tunnel();
      for(var i=0;i<4;i++){
        var a=i*pi/2;
        ring(640+252*sin(a),373-188*cos(a),80,'#ffffff88',5);
      }
      for(i=3;i>=g.hits;i--){
        var z=gateZ(i),angle=gateAngle(i),x=640+252*sin(angle)/z,y=373-188*cos(angle)/z;
        ring(x,y,91/z,ink,28/z);ring(x,y,91/z,i===g.hits?gold:white,14/z);
      }
      var b=g.pos*pi/2;
      sprite(2,640+252*sin(b),373-188*cos(b),151,b*.12);
      if(g.hits<4){
        var goal=gateAngle(g.hits);
        ring(640+252*sin(goal),373-188*cos(goal),87,mint,8);
      }
      label(g.hits+' / 4',640,375,39);
    },true);

  // Side-on boss: bounce higher with each tap and break all the bubbles.
  function bubbleX(i){return 250+(1.8+i*1.36-t)*382;}
  add('PEARL RUSH!', 'Tap to swim up • Collect all five pearls',2,8,
    function(){g.y=390;g.v=0;g.hits=0;g.pearls=[295,476,280,450,324];},
    function(){g.v=-392;tone(470,.09);},
    function(dt){
      g.v+=880*dt;g.y=clamp(g.y+g.v*dt,142,565);
      var x=bubbleX(g.hits),y=g.pearls[g.hits];
      if(x<146)return finish(false);
      if((x-250)*(x-250)+(y-g.y)*(y-g.y)<137*137){
        burst(x,y);tone(690+60*g.hits,.16);
        if(++g.hits===5)finish(true);
      }
    },
    function(){
      for(var i=g.hits;i<5;i++){
        var x=bubbleX(i),y=g.pearls[i];
        ring(x,y,89,mint,6);sprite(10,x,y,150);
      }
      sprite(3,250,g.y,156,clamp(g.v/800,-.33,.33));
      label(g.hits+' / 5',640,598,44);
    },true);

  function power(){return (1-cos(2.42*t))/2;}
  add('PUP PUTT!', 'Tap in green to sink the ball',0,5.6,
    function(){g.target=.47+random(30)/100;},
    function(){
      if(g.shot!=null)return;
      g.shot=t;g.force=power();tone(520,.16);
    },
    function(){
      if(t-g.shot>=.98)finish(abs(g.force-g.target)<=.125);
    },
    function(){
      var goal=395+840*g.target, flying=g.shot!=null, u=flying?Math.min(1,(t-g.shot)/.98):0;
      var made=abs(g.force-g.target)<=.125;
      var x=flying?395+840*(made?g.target:g.force)*u:395;
      oval(goal,547,61,15,ink);box(goal-5,270,10,271,white);
      path([goal,271,goal+115,305,goal,343],red);
      sprite(1,199,451,234);
      c.save();c.translate(246,419);c.rotate(flying?-.48:power()*1.3);
      path([0,0,49,112,91,112],ink,18);
      path([0,0,49,112,91,112],white,9);
      c.restore();
      sprite(7,x,511-897*u*(1-u)+(made?38*u:0),made?74*(1-u*u):74,u*12);
      meter(350,605,580,0);
      box(350+580*(g.target-.125),605,145,22,mint,10);
      box(340+580*(flying?g.force:power()),593,20,45,gold,8);
    });

  var reels=[8,6,7,13];
  function middle(){return Math.floor(t/.52)%4;}
  add('JACKPOT!', 'Stop the middle reel on a match',1,4.3,
    function(){g.match=1+random(3);},
    function(){finish(middle()===g.match);},function(){},
    function(){
      box(196,190,888,356,ink,56);box(206,200,868,336,gold,48);
      for(var i=0;i<3;i++){
        var x=365+275*i;
        box(x-128,224,256,288,ink,36);
        box(x-115,237,230,262,i===1?'#abf7ff':'#fff6d9',26);
        sprite(reels[i===1?middle():g.match],x,370,197);
      }
      for(i=0;i<19;i++)oval(244+44*i,210,7,7,(Math.floor(t*8)+i)%2?white:red);
      path([595,161,685,161,640,222],ink);
      path([610,168,670,168,640,208],red);
    });

  // Orbiting platforms on a helix. Project first, then draw back to front.
  function islandAngle(i){return 2.32*t-3.85-i*4.12;}
  function island(i){
    var a=islandAngle(i), z=3-cos(a), k=2/z;
    var x=640+525*sin(a)*k, y=340+(173-(i-g.hits)*62)*k;
    oval(x,y+46*k,138*k,49*k,ink);
    box(x-138*k,y,276*k,47*k,'#8060e9');
    oval(x,y,138*k,49*k,ink);oval(x,y,130*k,42*k,i===g.hits?mint:'#9898ea');
    if(i===g.hits)sprite(8,x,y-80*k,138*k,t*.6);
  }
  add('SKY VAULT!', 'Tap as each star crosses the front ring',3,9,
    function(){g.hits=0;},
    function(){
      if(cos(islandAngle(g.hits))<.83)return finish(false);
      burst(640,430);tone(520+g.hits*120,.24);
      g.hop=t;if(++g.hits===4)finish(true);
    },
    function(){if(islandAngle(g.hits)>.62)finish(false);},
    function(){
      for(var i=3;i>=g.hits;i--)if(cos(islandAngle(i))<=0)island(i);
      box(539,185,202,535,'#281369');box(562,185,46,535,'#5634be');
      box(615,185,14,535,'#806eff');
      oval(640,185,101,32,'#b895ff');
      for(i=0;i<5;i++)oval(640,230+((i*120+t*60)%600),102,15,'#775aff');
      for(i=3;i>=g.hits;i--)if(cos(islandAngle(i))>0)island(i);
      ring(640,433,122,gold,9);
      var jump=t-g.hop<.55?sin((t-g.hop)*pi/.55)*175:0;
      sprite(0,640,578-jump,135,-jump*.002);
      label(g.hits+' / 4',640,258,43);
    },true);

  function advance(dt) {
    clock+=dt;
    if(state==='brief' && clock>(game.boss?1.85:1.3)) {
      state='live';clock=0;tone(880,.09);
    } else if(state==='live'){
      // Small integration steps keep collisions reliable across refresh rates.
      var left=dt*speed;
      while(left>0 && state==='live'){
        var step=Math.min(left,1/120);
        t+=step;game.update(step);left-=step;
        if(t>=game.duration)finish(false);
      }
      if(state==='live')music();
    } else if(state==='result' && clock>1.12) {
      if(!lives || round===20) intermission();
      else next();
    }
    for(var i=particles.length-1;i>=0;i--){
      var p=particles[i];
      p.x+=dt*p.u;p.y+=dt*p.v;p.v+=dt*735;p.life-=dt;
      if(p.life<=0)particles.splice(i,1);
    }
  }
  function render(){
    var scene=game.scene;
    c.drawImage(worlds,scene%2?842:5,scene>1?476:4,825,459,0,0,1280,720);
    if(scene===2||scene===3){
      for(var i=0;i<23;i++){
        var x=(i*577+21)%1280,y=720-((i*217+t*65)%720);
        if(scene===2)ring(x,y,4+i%8,'#ffffff55',2);
        else oval(x,y,2,2,white);
      }
    }
    game.draw();
    for(i=0;i<particles.length;i++){
      var p=particles[i],s=p.life*17;
      box(p.x,p.y,s,s*1.5,p.color);
    }
    var end=state==='clear'||state==='over';
    if(!end){
      box(28,28,245,64,ink,32);
      for(i=0;i<3;i++){
        c.globalAlpha=i<lives?1:.27;
        sprite(13,64+46*i,60,43);
      }
      c.globalAlpha=1;
      label(score,218,62,32,gold);
      if(state!=='brief'){
        label(game.name,640,51,54,gold);
        label(game.help,640,103,32);
      }
      box(32,649,1216,50,ink,25);
      label('ROUND '+round,145,675,30);
      var ratio=Math.max(0,1-t/game.duration);
      meter(248,663,820,ratio,ratio<.23?red:mint);
      label(game.boss?'BOSS':speed.toFixed(2)+'x',1150,675,30,gold);
    }
    if(paused||end){
      box(0,0,1280,720,'#041336bf');
      sprite(paused?1:lives?14:0,640,208,222);
      label(paused?'PAUSED':lives?'TOUR COMPLETE!':'GAME OVER',640,383,91,gold);
      label('ROUND '+round+'     •     SCORE '+score+'     •     BEST '+best,640,465,38);
      label(paused?'RESUME':lives?'PLAY ENDLESS':'PLAY AGAIN',640,568,56,mint);
    } else if(state==='brief'){
      box(0,0,1280,720,'#07153877');
      c.save();
      c.translate(640,346);c.rotate(-.045);
      var zoom=Math.min(1, .76+clock*2);
      c.scale(zoom,zoom);
      box(-710,-107,1420,226,ink);
      box(-710,-107,1420,8,gold);box(-710,111,1420,8,gold);
      label((game.boss?'BOSS  •  ':'')+'ROUND '+round,0,-135,43);
      label(game.name,0,-27,92,gold);
      label(game.help,0,61,48);
      c.restore();
      var countdown=Math.floor(3*clock/(game.boss?1.85:1.3));
      for(i=0;i<3;i++){
        oval(577+i*63,544,24,24,ink);
        oval(577+i*63,544,17,17,i<=countdown?gold:'#4a6296');
      }
    } else if(state==='result'){
      label(won?(game.boss?'BOSS CLEAR!':'NICE!'):lives?'OOPS!':'OUT OF LIVES!',640,328,104,won?gold:red);
      label(won?'+'+g.points+'   •   '+streak+' STREAK':game.help,640,426,46);
    }
  }
  function loop(now) {
    poll();
    if(state!=='title' && !paused && !document.hidden){
      var dt=last?clamp((now-last)/1000,0,.075):0;
      if((state!=='over' && state!=='clear') || clock<.4 || last===0) {
        advance(dt); render();
      }
    }
    last=now;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
